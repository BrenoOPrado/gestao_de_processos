import './load-env';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config';
import { HttpError } from './errors';
import { authRoutes, organizationRoutes } from './routes/auth.routes';
import { processesRoutes } from './routes/processes.routes';
import { teamRoutes } from './routes/team.routes';
import { feedbackRoutes } from './routes/feedback.routes';
import { notificationsRoutes } from './routes/notifications.routes';
import { managementReviewRoutes } from './routes/management-review.routes';
import { initDatabase, persistWorkingDatabase, closeDatabase } from './db';
import { authenticateRequest } from './security/auth-guard';
import { bootstrapSecurity } from './security/bootstrap';
import { ensureReviewerAccount } from './security/reviewer-seed';
import { initSecuritySecrets } from './security/secrets';
import { registerPublicPages } from './public-pages';
import { purgeExpiredOffboardings } from './services/offboarding.service';

const PURGE_INTERVAL_MS = 60 * 60 * 1000;

export function buildServer() {
  const app = Fastify({
    logger: {
      transport:
        process.env.NODE_ENV === 'production'
          ? undefined
          : { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } },
    },
  });

  app.register(cors, {
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((o) => o.trim()),
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) {
      reply.code(error.status).send({ error: error.message });
      return;
    }
    app.log.error(error);
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    reply.code(status).send({ error: error.message ?? 'Erro interno do servidor.' });
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'ascendra-api',
    persistence: 'postgres',
    time: new Date().toISOString(),
  }));

  registerPublicPages(app);

  app.register(async (api) => {
    api.addHook('preHandler', authenticateRequest);
    await authRoutes(api);
    await organizationRoutes(api);
    await processesRoutes(api);
    await teamRoutes(api);
    await feedbackRoutes(api);
    await notificationsRoutes(api);
    await managementReviewRoutes(api);
  }, { prefix: '/api' });

  app.addHook('onResponse', async () => {
    try {
      await persistWorkingDatabase();
    } catch (error) {
      app.log.error(error);
    }
  });

  app.addHook('onClose', async () => {
    await closeDatabase();
  });

  return app;
}

async function start() {
  initSecuritySecrets();
  const storage = await initDatabase();
  await bootstrapSecurity();
  await ensureReviewerAccount();
  await persistWorkingDatabase();
  const app = buildServer();
  const purgeTimer = setInterval(() => {
    if (purgeExpiredOffboardings() > 0) void persistWorkingDatabase();
  }, PURGE_INTERVAL_MS);
  purgeTimer.unref();
  app.log.info(`Persistência PostgreSQL em ${storage.target}`);
  const shutdown = async () => {
    try {
      await persistWorkingDatabase();
      await app.close();
    } catch (error) {
      app.log.error(error);
    } finally {
      process.exit(0);
    }
  };
  process.once('SIGINT', () => {
    void shutdown();
  });
  process.once('SIGTERM', () => {
    void shutdown();
  });
  try {
    await app.listen({ port: config.port, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

if (require.main === module) {
  void start();
}
