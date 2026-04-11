import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    testTimeout: 30_000,
    // Tests run sequentially — each file gets a fresh app instance
    // but shares the same Postgres. beforeEach truncates tables.
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
  },
});
