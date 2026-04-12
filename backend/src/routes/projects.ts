import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { BadRequestError } from '../errors.js';
import { requireAuth, getUser } from '../middleware/auth.js';
import * as projectsService from '../services/projects.js';

const CreateBody = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
});

const UpdateBody = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
});

const PageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

function zodErr(err: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of err.errors) fields[issue.path.join('.') || '_'] = issue.message;
  return fields;
}

export async function projectsRoutes(app: FastifyInstance): Promise<void> {
  // All project routes require authentication
  app.addHook('preHandler', requireAuth);

  app.get('/projects', async (request) => {
    const q = PageQuery.safeParse(request.query);
    if (!q.success) throw new BadRequestError('validation failed', zodErr(q.error));
    const user = getUser(request);
    return projectsService.listProjects(user.id, q.data.page, q.data.limit);
  });

  app.post('/projects', async (request, reply) => {
    const body = CreateBody.safeParse(request.body);
    if (!body.success) throw new BadRequestError('validation failed', zodErr(body.error));
    const user = getUser(request);
    const project = await projectsService.createProject(user.id, body.data);
    return reply.status(201).send(project);
  });

  app.get('/projects/:id', async (request) => {
    const { id } = request.params as { id: string };
    const q = PageQuery.safeParse(request.query);
    if (!q.success) throw new BadRequestError('validation failed', zodErr(q.error));
    const user = getUser(request);
    return projectsService.getProject(user.id, id, q.data.page, q.data.limit);
  });

  app.patch('/projects/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = UpdateBody.safeParse(request.body);
    if (!body.success) throw new BadRequestError('validation failed', zodErr(body.error));
    const user = getUser(request);
    return projectsService.updateProject(user.id, id, body.data);
  });

  app.delete('/projects/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = getUser(request);
    await projectsService.deleteProject(user.id, id);
    return reply.status(204).send();
  });

  app.get('/projects/:id/stats', async (request) => {
    const { id } = request.params as { id: string };
    const user = getUser(request);
    return projectsService.getStats(user.id, id);
  });
}
