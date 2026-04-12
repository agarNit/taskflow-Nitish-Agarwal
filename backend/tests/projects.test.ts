import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getTestApp, registerUser, resetDb } from './helpers.js';

describe('projects', () => {
  let app: FastifyInstance;

  beforeAll(async () => { app = await getTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetDb(); });

  function bearer(token: string) {
    return { authorization: `Bearer ${token}` };
  }

  it('creates a project and retrieves it in the list', async () => {
    const { token } = await registerUser(app, { email: 'a@p.com' });

    const create = await app.inject({
      method: 'POST', url: '/projects',
      headers: bearer(token),
      payload: { name: 'My Project', description: 'test' },
    });
    expect(create.statusCode).toBe(201);
    const project = JSON.parse(create.body);
    expect(project.id).toBeTruthy();

    const list = await app.inject({ method: 'GET', url: '/projects', headers: bearer(token) });
    expect(JSON.parse(list.body).data).toHaveLength(1);
    expect(JSON.parse(list.body).total).toBe(1);
  });

  it('GET /projects/:id embeds paginated tasks', async () => {
    const { token } = await registerUser(app, { email: 'b@p.com' });
    const p = JSON.parse((await app.inject({
      method: 'POST', url: '/projects', headers: bearer(token), payload: { name: 'P' },
    })).body);

    await app.inject({
      method: 'POST', url: `/projects/${p.id}/tasks`,
      headers: bearer(token), payload: { title: 'T1' },
    });

    const get = await app.inject({ method: 'GET', url: `/projects/${p.id}`, headers: bearer(token) });
    expect(get.statusCode).toBe(200);
    const body = JSON.parse(get.body);
    expect(body.tasks.data).toHaveLength(1);
    expect(body.tasks.total).toBe(1);
    expect(body.tasks.page).toBe(1);
  });

  it('PATCH /projects/:id → 403 for non-owner', async () => {
    const owner = await registerUser(app, { email: 'owner@p.com' });
    const other = await registerUser(app, { email: 'other@p.com' });
    const p = JSON.parse((await app.inject({
      method: 'POST', url: '/projects', headers: bearer(owner.token), payload: { name: 'P' },
    })).body);

    const res = await app.inject({
      method: 'PATCH', url: `/projects/${p.id}`,
      headers: bearer(other.token), payload: { name: 'hacked' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('DELETE /projects/:id cascades tasks', async () => {
    const { token } = await registerUser(app, { email: 'c@p.com' });
    const p = JSON.parse((await app.inject({
      method: 'POST', url: '/projects', headers: bearer(token), payload: { name: 'P' },
    })).body);
    await app.inject({
      method: 'POST', url: `/projects/${p.id}/tasks`,
      headers: bearer(token), payload: { title: 'T' },
    });

    const del = await app.inject({ method: 'DELETE', url: `/projects/${p.id}`, headers: bearer(token) });
    expect(del.statusCode).toBe(204);

    const get = await app.inject({ method: 'GET', url: `/projects/${p.id}`, headers: bearer(token) });
    expect(get.statusCode).toBe(404);
  });

  it('lists projects where user is only a task assignee', async () => {
    const owner = await registerUser(app, { email: 'own@p.com' });
    const member = await registerUser(app, { email: 'mem@p.com' });
    const p = JSON.parse((await app.inject({
      method: 'POST', url: '/projects', headers: bearer(owner.token), payload: { name: 'Shared' },
    })).body);

    await app.inject({
      method: 'POST', url: `/projects/${p.id}/tasks`,
      headers: bearer(owner.token),
      payload: { title: 'assigned to member', assignee_id: member.user.id },
    });

    const list = await app.inject({ method: 'GET', url: '/projects', headers: bearer(member.token) });
    expect(JSON.parse(list.body).data).toHaveLength(1);
  });

  it('GET /projects/:id/stats returns correct counts', async () => {
    const { token } = await registerUser(app, { email: 'd@p.com' });
    const p = JSON.parse((await app.inject({
      method: 'POST', url: '/projects', headers: bearer(token), payload: { name: 'S' },
    })).body);

    for (const status of ['todo', 'in_progress', 'done']) {
      await app.inject({
        method: 'POST', url: `/projects/${p.id}/tasks`,
        headers: bearer(token), payload: { title: status, status },
      });
    }

    const res = await app.inject({ method: 'GET', url: `/projects/${p.id}/stats`, headers: bearer(token) });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.byStatus.todo).toBe(1);
    expect(body.byStatus.in_progress).toBe(1);
    expect(body.byStatus.done).toBe(1);
    expect(body.byStatus.total).toBe(3);
  });
});
