import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { IngestionBundle } from './knowledge-ingestion';

type IngestionRpcClient = Pick<SupabaseClient, 'rpc'>;

/** Use only from a trusted ingestion job configured with the Supabase service-role key. */
export class SupabaseKnowledgeIngestionRepository {
  constructor(private readonly client: IngestionRpcClient) {}

  async ingest(bundle: IngestionBundle): Promise<{ inserted: boolean; chunkCount: number }> {
    if (bundle.source.reviewStatus !== 'approved' || !['open', 'permission_granted'].includes(bundle.source.reuseStatus)) {
      throw new Error('Knowledge source must be approved and cleared for reuse.');
    }
    const { data, error } = await this.client.rpc('ingest_reviewed_knowledge_source', {
      p_source: bundle.source,
      p_document_sha256: bundle.documentSha256,
      p_chunks: bundle.chunks,
    });
    if (error || !isRecord(data) || typeof data.inserted !== 'boolean' || typeof data.chunkCount !== 'number') {
      throw new KnowledgeIngestionUnavailableError();
    }
    return { inserted: data.inserted, chunkCount: data.chunkCount };
  }
}

export class KnowledgeIngestionUnavailableError extends Error {
  constructor() {
    super('Reviewed knowledge could not be ingested.');
    this.name = 'KnowledgeIngestionUnavailableError';
  }
}

export function createServiceRoleKnowledgeIngestionRepository(
  supabaseUrl: string,
  serviceRoleKey: string,
): SupabaseKnowledgeIngestionRepository {
  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  return new SupabaseKnowledgeIngestionRepository(client);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
