import { describe, expect, it, vi } from 'vitest';

import { prepareKnowledgeIngestion } from './knowledge-ingestion';
import { KnowledgeIngestionUnavailableError, SupabaseKnowledgeIngestionRepository } from './supabase-knowledge-ingestion-repository';

const bundle = prepareKnowledgeIngestion({
  source: {
    id: '68d3d7d0-d1ed-437d-bc00-6de7b1e04dd8', title: 'Cassava production guide', publisher: 'IITA',
    canonicalUrl: 'https://example.org/cassava', retrievedAt: '2026-12-18T10:00:00.000Z', crops: ['cassava'],
    conditions: ['production'], regions: ['Nigeria'], reuseStatus: 'open', reviewStatus: 'approved',
    licenseName: 'CC BY 4.0', reuseEvidence: 'https://creativecommons.org/licenses/by/4.0/',
    reviewedBy: 'agronomy-reviewer', reviewedAt: '2026-12-18T10:00:00.000Z',
  },
  sections: [{ title: 'Planting', page: 1, text: 'Use healthy planting material from a trusted source and inspect cuttings before planting.' }],
}, () => '6fc4f3eb-2a46-4821-9cd2-c6d34bc80949');

describe('SupabaseKnowledgeIngestionRepository', () => {
  it('writes the reviewed source and provenance chunks in one protected RPC', async () => {
    const rpc = vi.fn(async () => ({ data: { inserted: true, chunkCount: 1 }, error: null }));
    const repository = new SupabaseKnowledgeIngestionRepository({ rpc } as never);
    await expect(repository.ingest(bundle)).resolves.toEqual({ inserted: true, chunkCount: 1 });
    expect(rpc).toHaveBeenCalledWith('ingest_reviewed_knowledge_source', {
      p_source: bundle.source, p_document_sha256: bundle.documentSha256, p_chunks: bundle.chunks,
    });
  });

  it('rejects unapproved bundles before making a database call', async () => {
    const rpc = vi.fn();
    const repository = new SupabaseKnowledgeIngestionRepository({ rpc } as never);
    await expect(repository.ingest({ ...bundle, source: { ...bundle.source, reviewStatus: 'under_review' } as never })).rejects.toThrow(/approved/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('hides database errors and malformed RPC responses', async () => {
    for (const response of [
      { data: null, error: { message: 'private SQL details' } },
      { data: { inserted: true }, error: null },
    ]) {
      const repository = new SupabaseKnowledgeIngestionRepository({ rpc: vi.fn(async () => response) } as never);
      await expect(repository.ingest(bundle)).rejects.toMatchObject({
        constructor: KnowledgeIngestionUnavailableError, message: 'Reviewed knowledge could not be ingested.',
      });
    }
  });
});
