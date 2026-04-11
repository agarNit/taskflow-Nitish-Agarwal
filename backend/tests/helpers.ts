/**
 * Test helpers.
 *
 * Requires a running Postgres. Set TEST_DATABASE_URL (defaults to the compose DB).
 * Run: docker compose up postgres -d && pnpm test
 */
import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../src/config.js';
import { initPool, query } from '../src/db.js';
import { runMigrations } from '../src/migrator.js';
import { buildApp } from '../src/app.js';
// Silent logger for migration calls in tests
const silentLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  debug: () => {},
  fatal: () => {},
  trace: () => {},
  child: () => silentLogger,
} as unknown as import('fastify').FastifyBaseLogger;

let initialized = false;

export async function getTestApp(): Promise<FastifyInstance> {
  // Set test env vars if not already set
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? 'postgres://taskflow:taskflow@localhost:5432/taskflow';
  process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret-must-be-at-least-32-chars-xx';
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'error';
  process.env.SEED_ON_BOOT = 'false';

  if (!initialized) {
    initPool(process.env.DATABASE_URL);
    await runMigrations(process.env.DATABASE_URL, silentLogger);
    initialized = true;
  }

  const config = loadConfig();
  return buildApp(config);
}

export async function resetDb(): Promise<void> {
  await query('TRUNCATE tasks, projects, users RESTART IDENTITY CASCADE');
}

export async function registerUser(
  app: FastifyInstance,
  data: { email: string; password?: string; name?: string } = { email: 'user@test.com' },
): Promise<{ token: string; user: { id: string; email: string; name: string } }> {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: {
      email: data.email,
      password: data.password ?? 'password123',
      name: data.name ?? 'Test User',
    },
  });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.body}`);
  return JSON.parse(res.body);
}
