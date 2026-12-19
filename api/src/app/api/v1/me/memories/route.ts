import { requireServerValue } from '../../../../../lib/env';
import { createSupabaseRequestAuthenticator } from '../../../../../modules/auth/supabase-authenticator';
import { createAuthenticatedFarmerMemoryRepository } from '../../../../../modules/personalization/supabase-farmer-memory-repository';
import { createFarmerMemoryHandlers } from '../../../../../modules/personalization/farmer-memory-handlers';

function handlers() {
  const url = requireServerValue('SUPABASE_URL');
  const anonKey = requireServerValue('SUPABASE_ANON_KEY');
  const authenticator = createSupabaseRequestAuthenticator(url, anonKey);
  return createFarmerMemoryHandlers(authenticator, (token) => createAuthenticatedFarmerMemoryRepository(url, anonKey, token));
}

function unavailable(): Response {
  return Response.json({ error: { code: 'farmer_memory_service_unavailable' } }, {
    status: 503, headers: { 'cache-control': 'no-store' },
  });
}

export async function GET(request: Request): Promise<Response> {
  try { return await handlers().list(request); } catch { return unavailable(); }
}

export async function PATCH(request: Request): Promise<Response> {
  try { return await handlers().review(request); } catch { return unavailable(); }
}

export async function DELETE(request: Request): Promise<Response> {
  try { return await handlers().remove(request); } catch { return unavailable(); }
}
