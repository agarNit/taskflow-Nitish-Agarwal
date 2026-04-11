import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { BadRequestError } from '../errors.js';
import * as authService from '../services/auth.js';

const RegisterBody = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
  name: z.string().min(1).max(200),
});

const LoginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/auth/register', async (request, reply) => {
    const body = RegisterBody.safeParse(request.body);
    if (!body.success) throw new BadRequestError('validation failed', flattenZodError(body.error));
    const result = await authService.register(app, body.data);
    return reply.status(201).send(result);
  });

  app.post('/auth/login', async (request, reply) => {
    const body = LoginBody.safeParse(request.body);
    if (!body.success) throw new BadRequestError('validation failed', flattenZodError(body.error));
    const result = await authService.login(app, body.data);
    return reply.status(200).send(result);
  });
}

function flattenZodError(err: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of err.errors) {
    const key = issue.path.join('.') || '_';
    fields[key] = issue.message;
  }
  return fields;
}
