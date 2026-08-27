import {
  INVITE_TTL_MS,
  MIN_PASSWORD_LENGTH,
  EMPTY_USER_PERMISSIONS,
  OrganizationInvite,
  OrganizationInvitePreview,
  OrganizationInviteView,
  User,
  UserRole,
  WEEKLY_WORK_HOURS,
  resolveInviteStatus,
} from '@ascendra/shared';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { config } from '../config';
import * as db from '../db';
import { badRequest, notFound } from '../errors';
import { hashPassword } from '../security/passwords';
import { issueToken } from '../security/tokens';
import { sendInviteEmail } from '../mail';

export interface AuthResult {
  user: User;
  token: string;
}

const INVITE_UNUSABLE =
  'Este convite já foi usado ou expirou. Peça ao gestor que envie novamente.';

function newId(prefix: string): string {
  return `${prefix}-${randomBytes(8).toString('hex')}`;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function tokensMatch(raw: string, tokenHash: string): boolean {
  const actual = Buffer.from(hashToken(raw), 'hex');
  const expected = Buffer.from(tokenHash, 'hex');
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function buildAcceptUrl(inviteId: string, rawToken: string): string {
  const params = new URLSearchParams({ invite: inviteId, token: rawToken });
  return `${config.publicAppUrl}/register?${params.toString()}`;
}

function toView(invite: OrganizationInvite, acceptUrl?: string): OrganizationInviteView {
  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
    invitedBy: invite.invitedBy,
    status: resolveInviteStatus(invite),
    acceptUrl,
  };
}

function toPreview(invite: OrganizationInvite): OrganizationInvitePreview {
  const organization = db.findOrganizationById(invite.organizationId);
  return {
    id: invite.id,
    organizationName: organization?.name ?? 'Organização',
    email: invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt,
    status: resolveInviteStatus(invite),
  };
}

function requireUsableInvite(invite: OrganizationInvite, rawToken: string): void {
  if (!tokensMatch(rawToken, invite.tokenHash)) {
    throw notFound('Convite não encontrado.');
  }
  const status = resolveInviteStatus(invite);
  if (status !== 'pending') {
    throw badRequest(INVITE_UNUSABLE);
  }
}

function issueInvite(
  organizationId: string,
  email: string,
  role: UserRole,
  invitedBy: string,
): { invite: OrganizationInvite; rawToken: string } {
  const rawToken = randomBytes(32).toString('hex');
  const now = new Date();
  const invite: OrganizationInvite = {
    id: newId('inv'),
    organizationId,
    email,
    role,
    invitedBy,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(now.getTime() + INVITE_TTL_MS).toISOString(),
    createdAt: now.toISOString(),
  };
  return { invite, rawToken };
}

function revokePendingInvites(organizationId: string, email: string): void {
  const now = new Date().toISOString();
  db.listInvitesByOrganization(organizationId)
    .filter((invite) => invite.email === email && resolveInviteStatus(invite) === 'pending')
    .forEach((invite) => {
      db.replaceInvite({ ...invite, revokedAt: now });
    });
}

function logInviteDelivery(email: string, expiresAt: string): void {
  console.info(`[ascendra] Convite enviado para ${email} (expira em ${expiresAt}).`);
}

async function deliverInvite(invite: OrganizationInvite, acceptUrl: string): Promise<void> {
  const organization = db.findOrganizationById(invite.organizationId);
  const inviter = db.findUserById(invite.invitedBy);
  await sendInviteEmail({
    to: invite.email,
    organizationName: organization?.name ?? 'sua organização',
    inviterName: inviter?.name ?? 'Um gestor',
    role: invite.role,
    acceptUrl,
    expiresAt: invite.expiresAt,
  });
  logInviteDelivery(invite.email, invite.expiresAt);
}

export function listInvites(organizationId: string): OrganizationInviteView[] {
  return db
    .listInvitesByOrganization(organizationId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((invite) => toView(invite));
}

export async function createInvite(input: {
  organizationId: string;
  invitedBy: string;
  email: string;
  role?: UserRole;
}): Promise<OrganizationInviteView> {
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    throw badRequest('Informe um e-mail válido.');
  }

  const role: UserRole = input.role === 'manager' ? 'manager' : 'employee';
  const existingUser = db.findUserByEmail(email);
  if (existingUser) {
    if (existingUser.organizationId === input.organizationId) {
      throw badRequest('Este e-mail já faz parte da organização.');
    }
    throw badRequest('Este e-mail já está cadastrado.');
  }

  const { invite, rawToken } = issueInvite(input.organizationId, email, role, input.invitedBy);
  const acceptUrl = buildAcceptUrl(invite.id, rawToken);
  await deliverInvite(invite, acceptUrl);
  revokePendingInvites(input.organizationId, email);
  db.insertInvite(invite);
  return toView(invite, acceptUrl);
}

export async function resendInvite(input: {
  organizationId: string;
  invitedBy: string;
  inviteId: string;
}): Promise<OrganizationInviteView> {
  const previous = db.findInviteById(input.inviteId);
  if (!previous || previous.organizationId !== input.organizationId) {
    throw notFound('Convite não encontrado.');
  }
  if (previous.usedAt) {
    throw badRequest('Este convite já foi utilizado. Envie um novo se a pessoa precisar entrar de novo.');
  }

  const existingUser = db.findUserByEmail(previous.email);
  if (existingUser) {
    throw badRequest('Este e-mail já está cadastrado.');
  }

  const { invite, rawToken } = issueInvite(
    input.organizationId,
    previous.email,
    previous.role,
    input.invitedBy,
  );
  const acceptUrl = buildAcceptUrl(invite.id, rawToken);
  await deliverInvite(invite, acceptUrl);
  revokePendingInvites(input.organizationId, previous.email);
  db.insertInvite(invite);
  return toView(invite, acceptUrl);
}

export function previewInvite(inviteId: string, rawToken: string): OrganizationInvitePreview {
  const invite = db.findInviteById(inviteId);
  if (!invite || !rawToken || !tokensMatch(rawToken, invite.tokenHash)) {
    throw notFound('Convite não encontrado.');
  }
  return toPreview(invite);
}

export async function acceptInvite(input: {
  inviteId: string;
  token: string;
  name: string;
  password: string;
}): Promise<AuthResult> {
  const invite = db.findInviteById(input.inviteId);
  if (!invite) {
    throw notFound('Convite não encontrado.');
  }
  requireUsableInvite(invite, input.token);

  const name = input.name.trim();
  if (name.length < 2) {
    throw badRequest('Informe o nome completo.');
  }
  if (!input.password || input.password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`A senha deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  if (db.findUserByEmail(invite.email)) {
    throw badRequest('Este e-mail já está cadastrado.');
  }

  const now = new Date().toISOString();
  const user = db.insertUser({
    id: newId('user'),
    email: invite.email,
    password: await hashPassword(input.password),
    name,
    role: invite.role,
    organizationId: invite.organizationId,
    jobTitle: invite.role === 'manager' ? 'Gestor' : 'Colaborador',
    permissions: invite.role === 'manager' ? undefined : { ...EMPTY_USER_PERMISSIONS },
    maxCapacityHours: WEEKLY_WORK_HOURS,
    currentLoadHours: 0,
    createdAt: now,
    updatedAt: now,
  });

  db.replaceInvite({ ...invite, usedAt: now });

  const publicUser = db.toPublicUser(user);
  return {
    user: publicUser,
    token: issueToken({
      userId: publicUser.id,
      role: publicUser.role,
      organizationId: publicUser.organizationId,
    }),
  };
}

export async function createOrganizationAccount(input: {
  organizationName: string;
  name: string;
  email: string;
  password: string;
  jobTitle?: string;
}): Promise<AuthResult> {
  const organizationName = input.organizationName.trim();
  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  if (organizationName.length < 2) {
    throw badRequest('Informe o nome da organização.');
  }
  if (name.length < 2) {
    throw badRequest('Informe o nome completo.');
  }
  if (!isValidEmail(email)) {
    throw badRequest('Informe um e-mail válido.');
  }
  if (!input.password || input.password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`A senha deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  if (db.findUserByEmail(email)) {
    throw badRequest('Este e-mail já está cadastrado.');
  }

  const now = new Date().toISOString();
  const organization = db.insertOrganization({
    id: newId('org'),
    name: organizationName,
    createdAt: now,
  });

  const user = db.insertUser({
    id: newId('user'),
    email,
    password: await hashPassword(input.password),
    name,
    role: 'manager',
    organizationId: organization.id,
    jobTitle: input.jobTitle?.trim() || 'Gestor',
    maxCapacityHours: WEEKLY_WORK_HOURS,
    currentLoadHours: 0,
    createdAt: now,
    updatedAt: now,
  });

  const publicUser = db.toPublicUser(user);
  return {
    user: publicUser,
    token: issueToken({
      userId: publicUser.id,
      role: publicUser.role,
      organizationId: publicUser.organizationId,
    }),
  };
}
