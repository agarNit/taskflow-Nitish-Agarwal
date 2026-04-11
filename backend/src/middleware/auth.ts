import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../errors.js';

// Attach this as a preHandler to any route that requires authentication.
// On success, `request.user` contains { sub, email } from the JWT payload.
export async function requireAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    throw new UnauthorizedError('invalid or missing token');
  }
}

// Convenience helper: get the authenticated user from request.
// Call only after requireAuth has run.
export function getUser(request: FastifyRequest): { id: string; email: string } {
  const payload = request.user as { sub: string; email: string };
  return { id: payload.sub, email: payload.email };
}
