import pg from 'pg';

// Single pool for the process lifetime. Initialized once in main.ts.
let pool: pg.Pool;

export function initPool(connectionString: string): pg.Pool {
  pool = new pg.Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000 });
  return pool;
}

export function getPool(): pg.Pool {
  return pool;
}

// Thin wrapper so services don't import pool directly.
// Returns typed rows via the generic parameter.
export function query<T extends pg.QueryResultRow>(
  text: string,
  values?: unknown[],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, values);
}
