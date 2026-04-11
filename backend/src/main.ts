import { loadConfig } from './config.js';
import { initPool } from './db.js';
import { runMigrations } from './migrator.js';
import { runSeed } from './seed.js';
import { buildApp } from './app.js';

async function main() {
  const config = loadConfig();
  initPool(config.DATABASE_URL);

  const app = await buildApp(config);

  try {
    await runMigrations(config.DATABASE_URL, app.log);
    if (config.SEED_ON_BOOT) await runSeed(app.log);
  } catch (err) {
    app.log.error({ err }, 'startup failed during migrations/seed');
    process.exit(1);
  }

  await app.listen({ host: '0.0.0.0', port: config.PORT });

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'shutting down');
    const timer = setTimeout(() => process.exit(1), 10_000);
    await app.close();
    clearTimeout(timer);
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  // biome-ignore lint/suspicious/noConsole: logger not initialized
  console.error('fatal:', err);
  process.exit(1);
});
