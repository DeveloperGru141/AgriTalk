import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { KnowledgeRepository } from './retriever';

interface SearchRpcRow {
  chunk: unknown;
  source: unknown;
}

type KnowledgeRpcClient = Pick<SupabaseClient, 'rpc'>;

export class SupabaseKnowledgeRepository implements KnowledgeRepository {
  constructor(private readonly client: KnowledgeRpcClient) {}

  async search(input: { query: string; crops: string[]; region?: string; limit: number }) {
    const responses = await Promise.all(input.crops.map(async (crop) => {
      const { data, error } = await this.client.rpc('search_knowledge_chunks', {
        search_text: input.query,
        crop_filter: crop,
        region_filter: input.region ?? null,
        result_limit: input.limit,
      });
      if (error) throw new KnowledgeRepositoryUnavailableError();
      if (!Array.isArray(data)) throw new KnowledgeRepositoryUnavailableError();
      return data.map((row) => parseSearchRow(row));
    }));

    const unique = new Map<string, SearchRpcRow>();
    for (const rows of responses) {
      for (const row of rows) {
        const chunkId = isRecord(row.chunk) && typeof row.chunk.id === 'string' ? row.chunk.id : undefined;
        if (chunkId) unique.set(chunkId, row);
      }
    }
    return [...unique.values()];
  }
}

export class KnowledgeRepositoryUnavailableError extends Error {
  constructor() {
    super('Reviewed agricultural evidence is temporarily unavailable.');
    this.name = 'KnowledgeRepositoryUnavailableError';
  }
}

export function createAuthenticatedKnowledgeRepository(
  supabaseUrl: string,
  anonKey: string,
  accessToken: string,
): SupabaseKnowledgeRepository {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { authorization: `Bearer ${accessToken}` } },
  });
  return new SupabaseKnowledgeRepository(client);
}

function parseSearchRow(value: unknown): SearchRpcRow {
  if (!isRecord(value) || !('chunk' in value) || !('source' in value)) {
    throw new KnowledgeRepositoryUnavailableError();
  }
  return { chunk: value.chunk, source: value.source };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
