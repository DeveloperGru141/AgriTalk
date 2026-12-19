import { createClient } from '@supabase/supabase-js';

import type {
  AuthenticatedFarmer,
  RequestAuthenticator,
} from './authenticated-farmer';

export type AccessTokenVerifier = (
  accessToken: string,
) => Promise<AuthenticatedFarmer | null>;

/** Validates the bearer token with Supabase Auth; it never trusts request claims. */
export class SupabaseRequestAuthenticator implements RequestAuthenticator {
  constructor(private readonly verifyAccessToken: AccessTokenVerifier) {}

  async authenticate(request: Request): Promise<AuthenticatedFarmer | null> {
    const authorization = request.headers.get('authorization');
    const match = authorization?.match(/^Bearer\s+([^\s]+)$/i);
    if (!match) return null;
    return this.verifyAccessToken(match[1]!);
  }
}

export function createSupabaseRequestAuthenticator(
  supabaseUrl: string,
  publishableOrAnonKey: string,
  fetchImplementation: typeof fetch = fetch,
): SupabaseRequestAuthenticator {
  const client = createClient(supabaseUrl, publishableOrAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: { fetch: fetchImplementation },
  });

  return new SupabaseRequestAuthenticator(async (accessToken) => {
    const { data, error } = await client.auth.getUser(accessToken);
    if (error || !data.user) return null;
    return { id: data.user.id };
  });
}
