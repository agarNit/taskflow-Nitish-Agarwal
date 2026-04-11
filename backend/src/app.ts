import fastifyJwt from '@fastify/jwt';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config.js';
import { AppError } from './errors.js';
import { authRoutes } from './routes/auth.js';
import { projectsRoutes } from './routes/projects.js';
import { tasksRoutes } from './routes/tasks.js';
import { query } from './db.js';

export async function buildApp(config: Config): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      ...(config.NODE_ENV === 'development' && {
        transport: { target: 'pino-pretty', options: { colorize: true } },
      }),
    },
  });

  // JWT plugin — all signing/verifying goes through app.jwt
  await app.register(fastifyJwt, {
    secret: config.JWT_SECRET,
    sign: { expiresIn: config.JWT_EXPIRES_IN },
  });

  // Centralized error handler — maps AppError → JSON, otherwise 500
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      const body: Record<string, unknown> = { error: error.message };
      if (error.fields) body.fields = error.fields;
      return reply.status(error.statusCode).send(body);
    }
    // Fastify's own 401 (e.g. malformed JWT before our middleware runs)
    if ((error as { statusCode?: number }).statusCode === 401) {
      return reply.status(401).send({ error: 'unauthorized' });
    }
    request.log.error({ err: error }, 'unhandled error');
    return reply.status(500).send({ error: 'internal server error' });
  });

  // Health / readiness
  app.get('/health', async () => ({ status: 'ok' }));
  app.get('/ready', async () => {
    await query('SELECT 1');
    return { status: 'ready' };
  });

  await app.register(authRoutes);
  await app.register(projectsRoutes);
  await app.register(tasksRoutes);

  return app;
}
