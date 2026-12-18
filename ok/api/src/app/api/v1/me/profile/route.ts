import { requireServerValue } from '../../../../../lib/env';
import { createSupabaseRequestAuthenticator } from '../../../../../modules/auth/supabase-authenticator';
import { createAuthenticatedProfileRepository } from '../../../../../modules/profiles/supabase-profile-repository';
import { createProfileHandlers } from '../../../../../modules/profiles/profile-handlers';
import { ProfileService } from '../../../../../modules/profiles/profile-service';

export async function GET(request: Request): Promise<Response> {
  try {
    const supabaseUrl = requireServerValue('SUPABASE_URL');
    const supabaseAnonKey = requireServerValue('SUPABASE_ANON_KEY');
    const accessToken = request.headers.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!accessToken) {
      return Response.json({ error: { code: 'unauthenticated' } }, { status: 401, headers: { 'cache-control': 'no-store' } });
    }
    const authenticator = createSupabaseRequestAuthenticator(supabaseUrl, supabaseAnonKey);
    const repository = createAuthenticatedProfileRepository(supabaseUrl, supabaseAnonKey, accessToken);
    return createProfileHandlers(authenticator, new ProfileService(repository)).get(request);
  } catch {
    return Response.json(
      { error: { code: 'profile_service_unavailable' } },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
}
