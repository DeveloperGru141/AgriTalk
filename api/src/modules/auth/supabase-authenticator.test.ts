import { describe, expect, it, vi } from 'vitest';

import { createSupabaseRequestAuthenticator, SupabaseRequestAuthenticator } from './supabase-authenticator';

const farmerId = 'b5a8732e-64b4-4e32-9e48-04028cae20f2';

describe('SupabaseRequestAuthenticator', () => {
  it('ignores missing and malformed bearer headers without validating claims from the request', async () => {
    const verify = vi.fn(async () => ({ id: farmerId }));
    const authenticator = new SupabaseRequestAuthenticator(verify);

    await expect(authenticator.authenticate(new Request('https://api.test'))).resolves.toBeNull();
    await expect(authenticator.authenticate(new Request('https://api.test', {
      headers: { authorization: 'Basic token' },
    }))).resolves.toBeNull();
    expect(verify).not.toHaveBeenCalled();
  });

  it('passes the bearer token to Supabase and returns only the verified user ID', async () => {
    const fetcher = vi.fn(async () => Response.json({
      id: farmerId,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'farmer@example.invalid',
      app_metadata: {},
      user_metadata: { farmerId: 'attacker-controlled-value' },
      created_at: '2026-01-01T00:00:00.000Z',
    }));
    const authenticator = createSupabaseRequestAuthenticator(
      'https://example.supabase.co',
      'public-anon-key',
      fetcher,
    );
    const request = new Request('https://api.test', {
      headers: { authorization: 'bEaReR access-token-value' },
    });

    await expect(authenticator.authenticate(request)).resolves.toEqual({ id: farmerId });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('returns null when Supabase rejects the access token', async () => {
    const fetcher = vi.fn(async () => Response.json(
      { message: 'invalid token' },
      { status: 401 },
    ));
    const authenticator = createSupabaseRequestAuthenticator(
      'https://example.supabase.co',
      'public-anon-key',
      fetcher,
    );

    await expect(authenticator.authenticate(new Request('https://api.test', {
      headers: { authorization: 'Bearer expired-token' },
    }))).resolves.toBeNull();
  });
});
