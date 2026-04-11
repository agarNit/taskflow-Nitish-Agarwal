import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import { ConflictError, UnauthorizedError } from '../errors.js';
import { query } from '../db.js';

interface User {
  id: string;
  email: string;
  name: string;
  created_at: Date;
}

interface UserRow extends User {
  password_hash: string;
}

function toPublic(u: UserRow): User {
  const { password_hash: _omit, ...pub } = u;
  return pub;
}

export async function register(
  app: FastifyInstance,
  input: { email: string; password: string; name: string },
) {
  const existing = await query<UserRow>('SELECT id FROM users WHERE lower(email) = lower($1)', [
    input.email,
  ]);
  if (existing.rows.length > 0) throw new ConflictError('email already registered');

  const password_hash = await bcrypt.hash(input.password, 12);
  const { rows } = await query<UserRow>(
    'INSERT INTO users (id, email, password_hash, name) VALUES ($1, $2, $3, $4) RETURNING *',
    [randomUUID(), input.email.toLowerCase(), password_hash, input.name],
  );
  const user = rows[0]!;
  const token = app.jwt.sign({ sub: user.id, email: user.email });
  return { token, user: toPublic(user) };
}

export async function login(
  app: FastifyInstance,
  input: { email: string; password: string },
) {
  const { rows } = await query<UserRow>('SELECT * FROM users WHERE lower(email) = lower($1)', [
    input.email,
  ]);
  const user = rows[0];
  if (!user) throw new UnauthorizedError('invalid credentials');

  const match = await bcrypt.compare(input.password, user.password_hash);
  if (!match) throw new UnauthorizedError('invalid credentials');

  const token = app.jwt.sign({ sub: user.id, email: user.email });
  return { token, user: toPublic(user) };
}
