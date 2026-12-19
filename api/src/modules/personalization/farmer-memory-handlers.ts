import { z } from 'zod';

import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import type { FarmerMemoryRepository } from './farmer-memory';

const reviewSchema = z.object({
  memoryId: z.uuid(),
  decision: z.enum(['confirmed', 'rejected']),
}).strict();

export function createFarmerMemoryHandlers(
  authenticator: RequestAuthenticator,
  repositoryForToken: (token: string) => FarmerMemoryRepository,
) {
  return {
    async list(request: Request): Promise<Response> {
      const auth = await authenticate(authenticator, request);
      if ('response' in auth) return auth.response;
      try {
        const memories = await repositoryForToken(auth.token).list(auth.farmerId);
        return Response.json({ memories }, { headers: { 'cache-control': 'no-store' } });
      } catch {
        return errorResponse(503, 'farmer_memory_unavailable');
      }
    },

    async review(request: Request): Promise<Response> {
      const auth = await authenticate(authenticator, request);
      if ('response' in auth) return auth.response;
      let body: unknown;
      try { body = await request.json(); } catch { return errorResponse(400, 'invalid_json'); }
      const parsed = reviewSchema.safeParse(body);
      if (!parsed.success) return errorResponse(400, 'invalid_memory_review');
      try {
        const updated = await repositoryForToken(auth.token).resolve(auth.farmerId, parsed.data.memoryId, parsed.data.decision);
        return updated
          ? Response.json({ status: parsed.data.decision }, { headers: { 'cache-control': 'no-store' } })
          : errorResponse(404, 'farmer_memory_not_found');
      } catch {
        return errorResponse(503, 'farmer_memory_unavailable');
      }
    },

    async remove(request: Request): Promise<Response> {
      const auth = await authenticate(authenticator, request);
      if ('response' in auth) return auth.response;
      const id = new URL(request.url).searchParams.get('id');
      if (!z.uuid().safeParse(id).success) return errorResponse(400, 'invalid_memory_id');
      try {
        const deleted = await repositoryForToken(auth.token).delete(auth.farmerId, id!);
        return deleted ? new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
          : errorResponse(404, 'farmer_memory_not_found');
      } catch {
        return errorResponse(503, 'farmer_memory_unavailable');
      }
    },
  };
}

async function authenticate(
  authenticator: RequestAuthenticator,
  request: Request,
): Promise<{ farmerId: string; token: string } | { response: Response }> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  if (!token) return { response: errorResponse(401, 'unauthenticated') };
  try {
    const farmer = await authenticator.authenticate(request);
    return farmer ? { farmerId: farmer.id, token } : { response: errorResponse(401, 'unauthenticated') };
  } catch {
    return { response: errorResponse(503, 'authentication_unavailable') };
  }
}

function errorResponse(status: number, code: string): Response {
  return Response.json({ error: { code } }, { status, headers: { 'cache-control': 'no-store' } });
}
