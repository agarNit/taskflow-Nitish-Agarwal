import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { BadRequestError } from '../errors.js';
import { requireAuth, getUser } from '../middleware/auth.js';
import * as tasksService from '../services/tasks.js';

const StatusEnum = z.enum(['todo', 'in_progress', 'done']);
const PriorityEnum = z.enum(['low', 'medium', 'high']);

const CreateBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  status: StatusEnum.optional(),
  priority: PriorityEnum.optional(),
  assignee_id: z.string().uuid().nullable().optional(),
  due_date: z.string().datetime({ offset: true }).nullable().optional(),
});

const UpdateBody = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  status: StatusEnum.optional(),
  priority: PriorityEnum.optional(),
  assignee_id: z.string().uuid().nullable().optional(),
  due_date: z.string().datetime({ offset: true }).nullable().optional(),
});

const ListQuery = z.object({
  status: StatusEnum.optional(),
  assignee: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

function zodErr(err: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of err.errors) fields[issue.path.join('.') || '_'] = issue.message;
  return fields;
}

export async function tasksRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAuth);

  app.get('/projects/:id/tasks', async (request) => {
    const { id } = request.params as { id: string };
    const q = ListQuery.safeParse(request.query);
    if (!q.success) throw new BadRequestError('validation failed', zodErr(q.error));
    const user = getUser(request);
    return tasksService.listTasks(user.id, id, q.data, q.data.page, q.data.limit);
  });

  app.post('/projects/:id/tasks', async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = CreateBody.safeParse(request.body);
    if (!body.success) throw new BadRequestError('validation failed', zodErr(body.error));
    const user = getUser(request);
    const task = await tasksService.createTask(user.id, id, body.data);
    return reply.status(201).send(task);
  });

  app.patch('/tasks/:id', async (request) => {
    const { id } = request.params as { id: string };
    const body = UpdateBody.safeParse(request.body);
    if (!body.success) throw new BadRequestError('validation failed', zodErr(body.error));
    const user = getUser(request);
    return tasksService.updateTask(user.id, id, body.data);
  });

  app.delete('/tasks/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = getUser(request);
    await tasksService.deleteTask(user.id, id);
    return reply.status(204).send();
  });
}
