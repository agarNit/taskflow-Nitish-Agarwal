import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyBaseLogger } from 'fastify';
import migrate from 'node-pg-migrate';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function runMigrations(databaseUrl: string, logger: FastifyBaseLogger): Promise<void> {
  const dir = path.resolve(__dirname, '../migrations');
  logger.info('running database migrations');
  // node-pg-migrate is a CJS package; handle both default export shapes
  const run = (migrate as unknown as { default?: typeof migrate }).default ?? migrate;
  await run({
    databaseUrl,
    dir,
    migrationsTable: 'pgmigrations',
    direction: 'up',
    count: Infinity,
    file: undefined as unknown as string,
  });
  logger.info('migrations complete');
}
