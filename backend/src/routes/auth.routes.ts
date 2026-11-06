import { FastifyInstance } from 'fastify';
import { UserRole } from '@ascendra/shared';
import * as auth from '../services/auth.service';
import * as invites from '../services/invites.service';
import * as organizations from '../services/organizations.service';
import { getActor, requireManager, requireSelfOrManager } from '../security/auth-guard';

export async function authRoutes(app: FastifyInstance) {
  app.post<{ Body: { email?: string; password?: string } }>(
    '/auth/login',
    { config: { public: true } },
    async (request) => {
      const { email, password } = request.body ?? {};
      return auth.authenticate(email ?? '', password ?? '');
    },
  );

  app.post<{
    Body: {
      organizationName?: string;
      name?: string;
      email?: string;
      password?: string;
      confirmPassword?: string;
      jobTitle?: string;
      brandColors?: { primary?: string; secondary?: string; accent?: string };
    };
  }>('/auth/register/organization', { config: { public: true } }, async (request, reply) => {
    const body = request.body ?? {};
    const created = await invites.createOrganizationAccount({
      organizationName: body.organizationName ?? '',
      name: body.name ?? '',
      email: body.email ?? '',
      password: body.password ?? '',
      confirmPassword: body.confirmPassword ?? body.password ?? '',
      jobTitle: body.jobTitle,
      brandColors: body.brandColors,
    });
    reply.code(201);
    return created;
  });

  app.get<{ Params: { id: string }; Querystring: { token?: string } }>(
    '/invites/:id/preview',
    { config: { public: true } },
    async (request) => invites.previewInvite(request.params.id, request.query.token ?? ''),
  );

  app.post<{
    Body: { inviteId?: string; token?: string; name?: string; password?: string; confirmPassword?: string };
  }>('/auth/register/invite', { config: { public: true } }, async (request, reply) => {
    const body = request.body ?? {};
    const accepted = await invites.acceptInvite({
      inviteId: body.inviteId ?? '',
      token: body.token ?? '',
      name: body.name ?? '',
      password: body.password ?? '',
      confirmPassword: body.confirmPassword ?? body.password ?? '',
    });
    reply.code(201);
    return accepted;
  });

  app.post<{ Body: { email?: string } }>(
    '/auth/password/forgot',
    { config: { public: true } },
    async (request) => auth.requestPasswordReset(request.body?.email ?? ''),
  );

  app.post<{ Body: { email?: string; code?: string; password?: string; confirmPassword?: string } }>(
    '/auth/password/reset',
    { config: { public: true } },
    async (request) => {
      const body = request.body ?? {};
      return auth.resetPassword({
        email: body.email ?? '',
        code: body.code ?? '',
        password: body.password ?? '',
        confirmPassword: body.confirmPassword ?? '',
      });
    },
  );

  app.patch<{ Body: { currentPassword?: string; password?: string; confirmPassword?: string } }>(
    '/auth/me/password',
    async (request) => {
      const body = request.body ?? {};
      return auth.changePassword(getActor(request), {
        currentPassword: body.currentPassword ?? '',
        password: body.password ?? '',
        confirmPassword: body.confirmPassword ?? '',
      });
    },
  );

  app.get('/auth/me', async (request) => {
    return auth.getSession(getActor(request));
  });

  app.get('/auth/me/deletion', async (request) => {
    return auth.previewAccountDeletion(getActor(request));
  });

  app.delete('/auth/me', async (request) => {
    return auth.deleteAccount(getActor(request));
  });

  app.patch<{ Body: { themePreference?: string; fontSizePreference?: string; languagePreference?: string } }>(
    '/auth/me',
    async (request) => {
      const body = request.body ?? {};
      return auth.updateAppearance(getActor(request), {
        themePreference: typeof body.themePreference === 'string' ? body.themePreference : undefined,
        fontSizePreference: typeof body.fontSizePreference === 'string' ? body.fontSizePreference : undefined,
        languagePreference: typeof body.languagePreference === 'string' ? body.languagePreference : undefined,
      });
    },
  );

  app.get<{ Params: { id: string } }>('/auth/users/:id', async (request) => {
    requireSelfOrManager(request, request.params.id);
    return { user: auth.getUser(request.params.id) };
  });
}

export async function organizationRoutes(app: FastifyInstance) {
  app.get('/organization', async (request) => {
    const actor = getActor(request);
    return organizations.getOrganization(actor.organizationId);
  });

  app.patch<{ Body: { effortUnitLabel?: string; effortMetricKind?: 'time' | 'other'; brandColors?: { primary?: string; secondary?: string; accent?: string } | null } }>(
    '/organization',
    async (request) => {
      const actor = getActor(request);
      const user = auth.getUser(actor.userId);
      const body = request.body ?? {};
      return organizations.updateOrganization(user, {
        effortUnitLabel: body.effortUnitLabel,
        effortMetricKind: body.effortMetricKind,
        brandColors: body.brandColors,
      });
    },
  );

  app.get('/organizations/invites', async (request) => {
    const actor = requireManager(request);
    return invites.listInvites(actor.organizationId);
  });

  app.post<{
    Body: {
      email?: string;
      role?: UserRole;
      jobTitle?: string;
      weeklyCapacityHours?: number;
      capacityPeriod?: string;
    };
  }>(
    '/organizations/invites',
    async (request, reply) => {
      const actor = requireManager(request);
      const created = await invites.createInvite({
        organizationId: actor.organizationId,
        invitedBy: actor.userId,
        email: request.body?.email ?? '',
        role: request.body?.role,
        jobTitle: request.body?.jobTitle,
        weeklyCapacityHours: request.body?.weeklyCapacityHours,
        capacityPeriod: request.body?.capacityPeriod,
      });
      reply.code(201);
      return created;
    },
  );

  app.post<{ Params: { id: string } }>('/organizations/invites/:id/resend', async (request) => {
    const actor = requireManager(request);
    return await invites.resendInvite({
      organizationId: actor.organizationId,
      invitedBy: actor.userId,
      inviteId: request.params.id,
    });
  });
}

