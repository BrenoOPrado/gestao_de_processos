import {
  INVITE_TTL_MS,
  EMPTY_USER_PERMISSIONS,
  DEFAULT_EFFORT_UNIT_LABEL,
  OrganizationInvite,
  OrganizationInvitePreview,
  OrganizationInviteView,
  OrganizationBrandColors,
  UserRole,
  WEEKLY_WORK_HOURS,
  resolveInviteStatus,
  validateBrandColors,
  validateJobTitle,
  validateWeeklyCapacity,
  validateCapacityPeriod,
  normalizeCapacityPeriod,
  type CapacityPeriod,
} from '@ascendra/shared';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { config } from '../config';
import * as db from '../db';
import { badRequest, notFound } from '../errors';
import { assertPasswordPair, hashPassword } from '../security/passwords';
import { sendInviteEmail } from '../mail';
import { toAuthResult, AuthResult } from './auth.service';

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
  const expoDevHost = /:(8081|19000|19006)\b/.test(config.publicAppUrl);
  const path = expoDevHost ? '/register' : '/invite';
  return `${config.publicAppUrl}${path}?${params.toString()}`;
}

function toView(invite: OrganizationInvite, acceptUrl?: string): OrganizationInviteView {
  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
    invitedBy: invite.invitedBy,
    jobTitle: invite.jobTitle,
    weeklyCapacityHours: invite.weeklyCapacityHours,
    capacityPeriod: normalizeCapacityPeriod(invite.capacityPeriod),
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
  profile: { jobTitle: string; weeklyCapacityHours: number; capacityPeriod: CapacityPeriod },
): { invite: OrganizationInvite; rawToken: string } {
  const rawToken = randomBytes(32).toString('hex');
  const now = new Date();
  const invite: OrganizationInvite = {
    id: newId('inv'),
    organizationId,
    email,
    role,
    invitedBy,
    jobTitle: profile.jobTitle,
    weeklyCapacityHours: profile.weeklyCapacityHours,
    capacityPeriod: profile.capacityPeriod,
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

function resolveInviteProfile(input: {
  jobTitle?: string;
  weeklyCapacityHours?: unknown;
  capacityPeriod?: unknown;
}): {
  jobTitle: string;
  weeklyCapacityHours: number;
  capacityPeriod: CapacityPeriod;
} {
  try {
    return {
      jobTitle: validateJobTitle(input.jobTitle ?? ''),
      weeklyCapacityHours: validateWeeklyCapacity(input.weeklyCapacityHours),
      capacityPeriod: input.capacityPeriod
        ? validateCapacityPeriod(input.capacityPeriod)
        : 'week',
    };
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : 'Informe cargo e capacidade.');
  }
}

export async function createInvite(input: {
  organizationId: string;
  invitedBy: string;
  email: string;
  role?: UserRole;
  jobTitle?: string;
  weeklyCapacityHours?: unknown;
  capacityPeriod?: unknown;
}): Promise<OrganizationInviteView> {
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    throw badRequest('Informe um e-mail válido.');
  }

  const role: UserRole = input.role === 'manager' ? 'manager' : 'employee';
  const profile = resolveInviteProfile(input);
  const existingUser = db.findUserByEmail(email);
  if (existingUser) {
    if (existingUser.organizationId === input.organizationId) {
      throw badRequest('Este e-mail já faz parte da organização.');
    }
    throw badRequest('Este e-mail já está cadastrado.');
  }

  const { invite, rawToken } = issueInvite(input.organizationId, email, role, input.invitedBy, profile);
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

  const profile =
    previous.jobTitle && previous.weeklyCapacityHours != null
      ? resolveInviteProfile({
          jobTitle: previous.jobTitle,
          weeklyCapacityHours: previous.weeklyCapacityHours,
          capacityPeriod: previous.capacityPeriod,
        })
      : {
          jobTitle: previous.jobTitle?.trim() || (previous.role === 'manager' ? 'Gestor' : 'Colaborador'),
          weeklyCapacityHours: previous.weeklyCapacityHours ?? WEEKLY_WORK_HOURS,
          capacityPeriod: normalizeCapacityPeriod(previous.capacityPeriod),
        };
  const { invite, rawToken } = issueInvite(
    input.organizationId,
    previous.email,
    previous.role,
    input.invitedBy,
    profile,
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
  confirmPassword?: string;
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
  assertPasswordPair(input.password, input.confirmPassword ?? input.password);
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
    jobTitle:
      invite.jobTitle?.trim() || (invite.role === 'manager' ? 'Gestor' : 'Colaborador'),
    permissions: invite.role === 'manager' ? undefined : { ...EMPTY_USER_PERMISSIONS },
    maxCapacityHours: invite.weeklyCapacityHours ?? WEEKLY_WORK_HOURS,
    capacityPeriod: normalizeCapacityPeriod(invite.capacityPeriod),
    currentLoadHours: 0,
    createdAt: now,
    updatedAt: now,
  });

  db.replaceInvite({ ...invite, usedAt: now });

  return toAuthResult(db.toPublicUser(user));
}

export async function createOrganizationAccount(input: {
  organizationName: string;
  name: string;
  email: string;
  password: string;
  confirmPassword?: string;
  jobTitle?: string;
  brandColors?: { primary?: string; secondary?: string; accent?: string };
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
  assertPasswordPair(input.password, input.confirmPassword ?? input.password);
  if (db.findUserByEmail(email)) {
    throw badRequest('Este e-mail já está cadastrado.');
  }

  let brandColors: OrganizationBrandColors | undefined;
  if (input.brandColors?.primary || input.brandColors?.secondary || input.brandColors?.accent) {
    try {
      brandColors = validateBrandColors(input.brandColors);
    } catch (error) {
      throw badRequest(error instanceof Error ? error.message : 'Cores inválidas.');
    }
  }

  const now = new Date().toISOString();
  const userId = newId('user');
  const organizationId = newId('org');
  db.insertOrganization({
    id: organizationId,
    name: organizationName,
    createdAt: now,
    createdBy: userId,
    effortUnitLabel: DEFAULT_EFFORT_UNIT_LABEL,
    effortMetricKind: 'time',
    brandColors,
  });

  const user = db.insertUser({
    id: userId,
    email,
    password: await hashPassword(input.password),
    name,
    role: 'manager',
    organizationId,
    jobTitle: input.jobTitle?.trim() || 'Gestor',
    themePreference: brandColors ? 'organization' : 'light',
    maxCapacityHours: WEEKLY_WORK_HOURS,
    capacityPeriod: 'week',
    currentLoadHours: 0,
    createdAt: now,
    updatedAt: now,
  });

  return toAuthResult(db.toPublicUser(user));
}
