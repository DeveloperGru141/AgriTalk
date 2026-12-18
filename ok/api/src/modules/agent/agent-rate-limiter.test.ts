import { describe, expect, it, vi } from 'vitest';

import { AgentRateLimitUnavailableError, SupabaseAgentRequestRateLimiter } from './agent-rate-limiter';

describe('SupabaseAgentRequestRateLimiter', () => {
  it('returns the atomic quota decision from the database', async () => {
    const rpc = vi.fn(async () => ({ data: true, error: null }));
    const limiter = new SupabaseAgentRequestRateLimiter({ rpc } as never);
    await expect(limiter.consume()).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith('consume_agent_request');
  });

  it('fails closed when the quota service errors or returns malformed data', async () => {
    const failed = new SupabaseAgentRequestRateLimiter({
      rpc: vi.fn(async () => ({ data: null, error: { message: 'private diagnostic' } })),
    } as never);
    await expect(failed.consume()).rejects.toBeInstanceOf(AgentRateLimitUnavailableError);

    const malformed = new SupabaseAgentRequestRateLimiter({
      rpc: vi.fn(async () => ({ data: 'true', error: null })),
    } as never);
    await expect(malformed.consume()).rejects.toBeInstanceOf(AgentRateLimitUnavailableError);
  });
});
