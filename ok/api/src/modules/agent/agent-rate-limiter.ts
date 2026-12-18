import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface AgentRequestRateLimiter {
  consume(): Promise<boolean>;
}

type RateLimitRpcClient = Pick<SupabaseClient, 'rpc'>;

export class SupabaseAgentRequestRateLimiter implements AgentRequestRateLimiter {
  constructor(private readonly client: RateLimitRpcClient) {}

  async consume(): Promise<boolean> {
    const { data, error } = await this.client.rpc('consume_agent_request');
    if (error || typeof data !== 'boolean') throw new AgentRateLimitUnavailableError();
    return data;
  }
}

export class AgentRateLimitUnavailableError extends Error {
  constructor() {
    super('Agent request quota is temporarily unavailable.');
    this.name = 'AgentRateLimitUnavailableError';
  }
}

export function createAuthenticatedAgentRateLimiter(
  supabaseUrl: string,
  anonKey: string,
  accessToken: string,
): SupabaseAgentRequestRateLimiter {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { authorization: `Bearer ${accessToken}` } },
  });
  return new SupabaseAgentRequestRateLimiter(client);
}
