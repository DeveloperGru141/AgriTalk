import { ZodError } from 'zod';

import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import { ProfileService } from './profile-service';

export function createProfileHandlers(
  authenticator: RequestAuthenticator,
  service: ProfileService,
) {
  return {
    async get(request: Request): Promise<Response> {
      const authentication = await authenticate(authenticator, request);
      if ('response' in authentication) return authentication.response;
      const farmer = authentication.farmer;

      try {
        const profile = await service.getProfile(farmer.id);
        if (!profile) return errorResponse(404, 'profile_not_found');
        return Response.json({ profile }, { headers: { 'cache-control': 'no-store' } });
      } catch {
        return errorResponse(500, 'profile_read_failed');
      }
    },

    async saveOnboarding(request: Request): Promise<Response> {
      const authentication = await authenticate(authenticator, request);
      if ('response' in authentication) return authentication.response;
      const farmer = authentication.farmer;

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse(400, 'invalid_json');
      }

      try {
        const profile = await service.saveOnboarding(farmer.id, body);
        return Response.json(
          { profile },
          { status: 201, headers: { 'cache-control': 'no-store' } },
        );
      } catch (error) {
        if (error instanceof ZodError) return errorResponse(400, 'invalid_profile');
        return errorResponse(500, 'profile_write_failed');
      }
    },
  };
}

async function authenticate(
  authenticator: RequestAuthenticator,
  request: Request,
): Promise<{ farmer: { id: string } } | { response: Response }> {
  try {
    const farmer = await authenticator.authenticate(request);
    return farmer
      ? { farmer }
      : { response: errorResponse(401, 'unauthenticated') };
  } catch {
    return { response: errorResponse(503, 'authentication_unavailable') };
  }
}

function errorResponse(status: number, code: string): Response {
  return Response.json({ error: { code } }, { status, headers: { 'cache-control': 'no-store' } });
}
