import bcrypt from 'bcryptjs';
import type { FastifyBaseLogger } from 'fastify';
import { query } from './db.js';

const SEED_USER_ID = '11111111-1111-1111-1111-111111111111';
const SEED_PROJECT_ID = '22222222-2222-2222-2222-222222222222';

export async function runSeed(logger: FastifyBaseLogger): Promise<void> {
  const { rows } = await query('SELECT id FROM users WHERE id = $1', [SEED_USER_ID]);
  if (rows.length > 0) {
    logger.info('seed already applied, skipping');
    return;
  }

  logger.info('seeding database');
  const hash = await bcrypt.hash('password123', 12);

  await query(
    'INSERT INTO users (id, email, password_hash, name) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
    [SEED_USER_ID, 'test@example.com', hash, 'Test User'],
  );

  await query(
    'INSERT INTO projects (id, name, description, owner_id) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
    [SEED_PROJECT_ID, 'Demo Project', 'Seeded project for local dev', SEED_USER_ID],
  );

  const tasks = [
    ['33333333-3333-3333-3333-333333333331', 'Write docs', 'todo', 'low'],
    ['33333333-3333-3333-3333-333333333332', 'Implement auth', 'in_progress', 'high'],
    ['33333333-3333-3333-3333-333333333333', 'Set up Docker', 'done', 'medium'],
  ] as const;

  for (const [id, title, status, priority] of tasks) {
    await query(
      `INSERT INTO tasks (id, project_id, title, status, priority, created_by_id, assignee_id, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $6, now()) ON CONFLICT DO NOTHING`,
      [id, SEED_PROJECT_ID, title, status, priority, SEED_USER_ID],
    );
  }

  logger.info('seed complete — login with test@example.com / password123');
}
