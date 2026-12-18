import { describe, expect, it, vi } from 'vitest';

import { KnowledgeRepositoryUnavailableError, SupabaseKnowledgeRepository } from './supabase-knowledge-repository';

describe('SupabaseKnowledgeRepository', () => {
  it('filters each requested crop through the reviewed-source RPC and deduplicates chunks', async () => {
    const row = { chunk: { id: 'chunk-1' }, source: { id: 'source-1' } };
    const rpc = vi.fn(async () => ({ data: [row], error: null }));
    const repository = new SupabaseKnowledgeRepository({ rpc } as never);

    const result = await repository.search({
      query: 'yellow leaf symptoms', crops: ['cassava', 'maize'], region: 'Oyo', limit: 5,
    });

    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenNthCalledWith(1, 'search_knowledge_chunks', {
      search_text: 'yellow leaf symptoms', crop_filter: 'cassava', region_filter: 'Oyo', result_limit: 5,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, 'search_knowledge_chunks', {
      search_text: 'yellow leaf symptoms', crop_filter: 'maize', region_filter: 'Oyo', result_limit: 5,
    });
    expect(result).toEqual([row]);
  });

  it('fails closed when the database RPC fails or returns an invalid result', async () => {
    const error = new SupabaseKnowledgeRepository({
      rpc: vi.fn(async () => ({ data: null, error: { message: 'private database details' } })),
    } as never);
    await expect(error.search({ query: 'maize leaves', crops: ['maize'], limit: 5 }))
      .rejects.toBeInstanceOf(KnowledgeRepositoryUnavailableError);
    await expect(error.search({ query: 'maize leaves', crops: ['maize'], limit: 5 }))
      .rejects.toMatchObject({ message: 'Reviewed agricultural evidence is temporarily unavailable.' });

    const invalid = new SupabaseKnowledgeRepository({
      rpc: vi.fn(async () => ({ data: [{ chunk: {} }], error: null })),
    } as never);
    await expect(invalid.search({ query: 'maize leaves', crops: ['maize'], limit: 5 }))
      .rejects.toBeInstanceOf(KnowledgeRepositoryUnavailableError);
  });
});
