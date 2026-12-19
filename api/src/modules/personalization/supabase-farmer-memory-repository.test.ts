import { describe, expect, it, vi } from 'vitest';

import { FarmerMemoryUnavailableError, SupabaseFarmerMemoryRepository } from './supabase-farmer-memory-repository';

function queryClient(result: { data: unknown; error: unknown }) {
  const calls: unknown[][] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'in', 'order', 'limit', 'upsert', 'update', 'delete']) {
    builder[method] = (...args: unknown[]) => { calls.push([method, ...args]); return builder; };
  }
  builder.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return { client: { from: vi.fn(() => builder) }, calls };
}

const savedRecord = {
  id: 'b5a8732e-64b4-4e32-9e48-04028cae20f2', category: 'farm_product', content: 'Sells fresh pepper',
  status: 'confirmed', source_case_id: null, created_at: '2026-12-18T10:00:00.000Z', confirmed_at: '2026-12-18T10:05:00.000Z',
};

describe('SupabaseFarmerMemoryRepository', () => {
  it('lists only the caller’s visible pending and confirmed records and validates their shape', async () => {
    const mock = queryClient({ data: [savedRecord, { ...savedRecord, id: 'bad' }], error: null });
    const repository = new SupabaseFarmerMemoryRepository(mock.client as never);
    const result = await repository.list('farmer-a');
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ category: 'farm_product', status: 'confirmed', sourceCaseId: null });
    expect(mock.calls).toContainEqual(['eq', 'user_id', 'farmer-a']);
    expect(mock.calls).toContainEqual(['in', 'status', ['pending', 'confirmed']]);
  });

  it('loads only confirmed, most recent notes with an explicit owner field for a second ownership check', async () => {
    const mock = queryClient({ data: [{ user_id: 'farmer-a', category: 'communication_preference', content: 'Short steps', status: 'confirmed' }], error: null });
    const result = await new SupabaseFarmerMemoryRepository(mock.client as never).loadConfirmed('farmer-a');
    expect(result).toEqual([{ userId: 'farmer-a', category: 'communication_preference', content: 'Short steps', status: 'confirmed' }]);
    expect(mock.calls).toContainEqual(['eq', 'status', 'confirmed']);
    expect(mock.calls).toContainEqual(['limit', 12]);
  });

  it('stores duplicate-safe pending suggestions with case provenance', async () => {
    const mock = queryClient({ data: null, error: null });
    const repository = new SupabaseFarmerMemoryRepository(mock.client as never);
    await repository.propose('farmer-a', 'c3a7bb82-663a-4de3-8198-0223b624752e', [{
      category: 'farm_product', content: 'Sells fresh pepper', supportingQuote: 'I sell fresh pepper',
    }]);
    const upsertCall = mock.calls.find(([method]) => method === 'upsert');
    expect(upsertCall?.[2]).toEqual({ onConflict: 'user_id,content_sha256', ignoreDuplicates: true });
    expect(upsertCall?.[1]).toMatchObject([{
      user_id: 'farmer-a', category: 'farm_product', content: 'Sells fresh pepper',
      source_case_id: 'c3a7bb82-663a-4de3-8198-0223b624752e', status: 'pending',
    }]);
    await repository.propose('farmer-a', 'c3a7bb82-663a-4de3-8198-0223b624752e', []);
    expect(mock.calls.filter(([method]) => method === 'upsert')).toHaveLength(1);
  });

  it('reviews only pending memory belonging to the authenticated farmer and supports deletion', async () => {
    const mock = queryClient({ data: [{ id: savedRecord.id }], error: null });
    const repository = new SupabaseFarmerMemoryRepository(mock.client as never);
    await expect(repository.resolve('farmer-a', savedRecord.id, 'confirmed')).resolves.toBe(true);
    expect(mock.calls).toContainEqual(['eq', 'user_id', 'farmer-a']);
    expect(mock.calls).toContainEqual(['eq', 'status', 'pending']);
    expect(mock.calls).toContainEqual(['update', expect.objectContaining({ status: 'confirmed', confirmed_at: expect.any(String) })]);
    await expect(repository.delete('farmer-a', savedRecord.id)).resolves.toBe(true);
    expect(mock.calls).toContainEqual(['delete']);
  });

  it('hides database diagnostics and fails closed', async () => {
    const mock = queryClient({ data: null, error: { message: 'private SQL error' } });
    const repository = new SupabaseFarmerMemoryRepository(mock.client as never);
    await expect(repository.list('farmer-a')).rejects.toMatchObject({
      constructor: FarmerMemoryUnavailableError, message: 'Farmer memory is temporarily unavailable.',
    });
  });
});
