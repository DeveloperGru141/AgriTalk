import { describe, expect, it, vi } from 'vitest';

import { ProfileRepositoryUnavailableError, SupabaseProfileRepository } from './supabase-profile-repository';

describe('SupabaseProfileRepository', () => {
  it('uses identity-scoped RPCs without accepting a caller-selected identity', async () => {
    const profile = {
      preferredLanguage: 'pidgin', crops: ['cassava', 'maize'], state: 'Oyo', lga: 'Ibadan',
      updatedAt: '2026-12-18T10:00:00.000Z',
    };
    const rpc = vi.fn(async () => ({ data: profile, error: null }));
    const repository = new SupabaseProfileRepository({ rpc } as never);

    await expect(repository.findByFarmerId('ignored-id')).resolves.toMatchObject(profile);
    await expect(repository.upsertOnboarding('ignored-id', {
      preferredLanguage: 'pidgin', crops: ['cassava', 'maize'], state: 'Oyo', lga: 'Ibadan',
    })).resolves.toMatchObject(profile);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_farmer_profile');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_farmer_onboarding', {
      p_preferred_language: 'pidgin', p_selected_crops: ['cassava', 'maize'],
      p_farm_state: 'Oyo', p_farm_lga: 'Ibadan',
    });
  });

  it('returns null for a missing profile and fails closed for database or shape errors', async () => {
    const missing = new SupabaseProfileRepository({
      rpc: vi.fn(async () => ({ data: null, error: null })),
    } as never);
    await expect(missing.findByFarmerId('ignored-id')).resolves.toBeNull();

    const broken = new SupabaseProfileRepository({
      rpc: vi.fn(async () => ({ data: null, error: { message: 'private SQL failure' } })),
    } as never);
    await expect(broken.upsertOnboarding('ignored-id', { preferredLanguage: 'english', crops: [] }))
      .rejects.toBeInstanceOf(ProfileRepositoryUnavailableError);

    const malformed = new SupabaseProfileRepository({
      rpc: vi.fn(async () => ({ data: { preferredLanguage: 'unknown' }, error: null })),
    } as never);
    await expect(malformed.findByFarmerId('ignored-id'))
      .rejects.toBeInstanceOf(ProfileRepositoryUnavailableError);
  });

  it('keeps older out-of-scope crop records readable without exposing them to the agent', async () => {
    const legacy = new SupabaseProfileRepository({
      rpc: vi.fn(async () => ({
        data: {
          preferredLanguage: 'english',
          crops: ['tomato', 'cassava'],
          state: 'Oyo',
          lga: 'Ibadan',
          updatedAt: '2026-12-18T10:00:00.000Z',
        },
        error: null,
      })),
    } as never);
    await expect(legacy.findByFarmerId('ignored-id')).resolves.toMatchObject({ crops: ['cassava'] });
  });
});
