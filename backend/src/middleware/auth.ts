import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../errors.js';

// Single handler for auth. Can be added before any API that requires auth.
export async function requireAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    throw new UnauthorizedError('invalid or missing token');
  }
}

// Gets the authenticated user post authentication
export function getUser(request: FastifyRequest): { id: string; email: string } {
  const payload = request.user as { sub: string; email: string };
  return { id: payload.sub, email: payload.email };
}
