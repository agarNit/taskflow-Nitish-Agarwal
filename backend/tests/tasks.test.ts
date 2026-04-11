import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getTestApp, registerUser, resetDb } from './helpers.js';

describe('tasks', () => {
  let app: FastifyInstance;

  beforeAll(async () => { app = await getTestApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(async () => { await resetDb(); });

  function bearer(token: string) {
    return { authorization: `Bearer ${token}` };
  }

  async function makeProject(token: string) {
    const res = await app.inject({
      method: 'POST', url: '/projects', headers: bearer(token), payload: { name: 'P' },
    });
    return JSON.parse(res.body);
  }

  async function makeTask(token: string, projectId: string, payload = {}) {
    const res = await app.inject({
      method: 'POST', url: `/projects/${projectId}/tasks`,
      headers: bearer(token), payload: { title: 'task', ...payload },
    });
    return JSON.parse(res.body);
  }

  it('creates a task → 201', async () => {
    const { token } = await registerUser(app, { email: 'a@t.com' });
    const p = await makeProject(token);
    const task = await makeTask(token, p.id, { status: 'in_progress', priority: 'high' });
    expect(task.id).toBeTruthy();
    expect(task.status).toBe('in_progress');
    expect(task.priority).toBe('high');
  });

  it('filters tasks by status', async () => {
    const { token } = await registerUser(app, { email: 'b@t.com' });
    const p = await makeProject(token);
    await makeTask(token, p.id, { title: 'todo task', status: 'todo' });
    await makeTask(token, p.id, { title: 'done task', status: 'done' });

    const res = await app.inject({
      method: 'GET', url: `/projects/${p.id}/tasks?status=todo`, headers: bearer(token),
    });
    const body = JSON.parse(res.body);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].status).toBe('todo');
  });

  it('filters tasks by assignee', async () => {
    const owner = await registerUser(app, { email: 'own@t.com' });
    const member = await registerUser(app, { email: 'mem@t.com' });
    const p = await makeProject(owner.token);
    await makeTask(owner.token, p.id, { title: 'assigned', assignee_id: member.user.id });
    await makeTask(owner.token, p.id, { title: 'unassigned' });

    const res = await app.inject({
      method: 'GET', url: `/projects/${p.id}/tasks?assignee=${member.user.id}`,
      headers: bearer(owner.token),
    });
    expect(JSON.parse(res.body).data).toHaveLength(1);
  });

  it('PATCH /tasks/:id updates status', async () => {
    const { token } = await registerUser(app, { email: 'c@t.com' });
    const p = await makeProject(token);
    const t = await makeTask(token, p.id);

    const res = await app.inject({
      method: 'PATCH', url: `/tasks/${t.id}`,
      headers: bearer(token), payload: { status: 'done' },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).status).toBe('done');
  });

  it('DELETE /tasks/:id → 403 for non-owner non-creator', async () => {
    const owner = await registerUser(app, { email: 'o2@t.com' });
    const stranger = await registerUser(app, { email: 'str@t.com' });
    const p = await makeProject(owner.token);
    // assign to stranger so they get project access, but they are NOT the creator
    const t = await makeTask(owner.token, p.id, { assignee_id: stranger.user.id });

    const res = await app.inject({
      method: 'DELETE', url: `/tasks/${t.id}`, headers: bearer(stranger.token),
    });
    expect(res.statusCode).toBe(403);
  });

  it('DELETE /tasks/:id → 204 for task creator', async () => {
    const { token } = await registerUser(app, { email: 'd@t.com' });
    const p = await makeProject(token);
    const t = await makeTask(token, p.id);

    const res = await app.inject({ method: 'DELETE', url: `/tasks/${t.id}`, headers: bearer(token) });
    expect(res.statusCode).toBe(204);
  });

  it('non-member cannot list project tasks → 403', async () => {
    const a = await registerUser(app, { email: 'e@t.com' });
    const b = await registerUser(app, { email: 'f@t.com' });
    const p = await makeProject(a.token);

    const res = await app.inject({
      method: 'GET', url: `/projects/${p.id}/tasks`, headers: bearer(b.token),
    });
    expect(res.statusCode).toBe(403);
  });
});
