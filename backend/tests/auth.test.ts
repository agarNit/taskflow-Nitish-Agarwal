import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getTestApp, resetDb } from './helpers.js';

describe('auth', () => {
  let app: FastifyInstance;

  beforeAll(async () => { app = await getTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetDb(); });

  it('POST /auth/register → 201 with token', async () => {
    const res = await app.inject({
      method: 'POST', url: '/auth/register',
      payload: { email: 'a@test.com', password: 'password123', name: 'Alice' },
    });
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.token).toBeTypeOf('string');
    expect(body.user.email).toBe('a@test.com');
    expect(body.user.password_hash).toBeUndefined();
  });

  it('POST /auth/register → 409 on duplicate email', async () => {
    const payload = { email: 'dup@test.com', password: 'password123', name: 'D' };
    await app.inject({ method: 'POST', url: '/auth/register', payload });
    const res = await app.inject({ method: 'POST', url: '/auth/register', payload });
    expect(res.statusCode).toBe(409);
  });

  it('POST /auth/register → 400 on invalid payload', async () => {
    const res = await app.inject({
      method: 'POST', url: '/auth/register',
      payload: { email: 'not-an-email', password: '123', name: '' },
    });
    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body);
    expect(body.error).toBe('validation failed');
    expect(body.fields).toBeTruthy();
  });

  it('POST /auth/login → 200 with token', async () => {
    await app.inject({
      method: 'POST', url: '/auth/register',
      payload: { email: 'login@test.com', password: 'password123', name: 'L' },
    });
    const res = await app.inject({
      method: 'POST', url: '/auth/login',
      payload: { email: 'login@test.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).token).toBeTypeOf('string');
  });

  it('POST /auth/login → 401 on wrong password', async () => {
    await app.inject({
      method: 'POST', url: '/auth/register',
      payload: { email: 'wrong@test.com', password: 'password123', name: 'W' },
    });
    const res = await app.inject({
      method: 'POST', url: '/auth/login',
      payload: { email: 'wrong@test.com', password: 'badpass' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('protected route → 401 without token', async () => {
    const res = await app.inject({ method: 'GET', url: '/projects' });
    expect(res.statusCode).toBe(401);
  });
});
