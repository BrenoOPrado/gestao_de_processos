import { User, Organization } from '@/types';
import { api } from '@/services/api';
import { persistAuthToken } from '@/services/session-token';

export interface CreateOrganizationInput {
  organizationName: string;
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  jobTitle?: string;
  brandColors?: { primary: string; secondary: string; accent: string };
}

export interface AcceptInviteInput {
  inviteId: string;
  token: string;
  name: string;
  password: string;
  confirmPassword: string;
}

export interface AuthSession {
  profile: User;
  organization?: Organization;
}

function sessionFromProfile(profile: User, organization?: Organization): AuthSession {
  return { profile, organization };
}

export async function createOrganizationAccount(input: CreateOrganizationInput): Promise<AuthSession> {
  const { user, token, organization } = await api.auth.createOrganization(input);
  await persistAuthToken(token);
  return sessionFromProfile(user, organization);
}

export async function acceptInvite(input: AcceptInviteInput): Promise<AuthSession> {
  const { user, token, organization } = await api.auth.acceptInvite(input);
  await persistAuthToken(token);
  return sessionFromProfile(user, organization);
}

export async function loginUser(email: string, password: string): Promise<AuthSession> {
  const { user, token, organization } = await api.auth.login(email, password);
  await persistAuthToken(token);
  return sessionFromProfile(user, organization);
}

export async function logoutUser(): Promise<void> {
  await persistAuthToken(null);
}

export async function deleteCurrentAccount(): Promise<{ deletedOrganization: boolean }> {
  const result = await api.auth.deleteAccount();
  await persistAuthToken(null);
  return result;
}
