import { describe, expect, it } from 'vitest';

import { retrieveEvidence, type KnowledgeRepository } from './retriever';

const sourceId = '68d3d7d0-d1ed-437d-bc00-6de7b1e04dd8';
const chunkId = '6fc4f3eb-2a46-4821-9cd2-c6d34bc80949';
const approvedSource = {
  id: sourceId, title: 'Cassava production guide', publisher: 'IITA',
  author: 'IITA Crop Team', version: '2', managementCategories: ['cultural_control'],
  licenseName: 'Permission granted', reuseEvidence: 'permission-record-2026-001',
  canonicalUrl: 'https://example.org/cassava', publishedAt: '2022-01-01',
  retrievedAt: '2026-12-18T10:00:00.000Z', crops: ['cassava'], conditions: ['production'],
  regions: ['Nigeria'], reuseStatus: 'open', reviewStatus: 'approved',
  reviewedBy: 'agronomy-reviewer', reviewedAt: '2026-12-18T10:00:00.000Z',
};
const chunk = {
  id: chunkId, sourceId, text: 'Use healthy planting materials from a reputable source and inspect them before planting.',
  section: 'Planting material', page: 12, crops: ['cassava'], conditions: ['production'], regions: ['Nigeria'],
};

class CandidateRepository implements KnowledgeRepository {
  constructor(readonly candidates: Array<{ chunk: unknown; source: unknown }>) {}
  async search() { return this.candidates; }
}

describe('retrieveEvidence', () => {
  it('returns provenance only for approved, crop-matched, region-matched chunks', async () => {
    const result = await retrieveEvidence(
      { query: 'cassava planting material', crops: ['cassava'], region: 'Nigeria' },
      new CandidateRepository([{ chunk, source: approvedSource }]),
    );
    expect(result).toEqual([{
      text: chunk.text, section: 'Planting material', page: 12,
      source: { id: sourceId, title: 'Cassava production guide', publisher: 'IITA',
        canonicalUrl: 'https://example.org/cassava', publishedAt: '2022-01-01',
        author: 'IITA Crop Team', version: '2', licenseName: 'Permission granted',
        managementCategories: ['cultural_control'] },
    }]);
  });

  it('excludes pending or reuse-uncleared sources', async () => {
    const pending = { ...approvedSource, reviewStatus: 'under_review', reviewedBy: undefined, reviewedAt: undefined };
    const unknownReuse = { ...approvedSource, reuseStatus: 'unknown' };
    const result = await retrieveEvidence(
      { query: 'cassava planting', crops: ['cassava'] },
      new CandidateRepository([{ chunk, source: pending }, { chunk, source: unknownReuse }]),
    );
    expect(result).toEqual([]);
  });

  it('drops mismatched source references, crop tags and non-Nigerian evidence when region is requested', async () => {
    const mismatchedChunk = { ...chunk, sourceId: chunkId };
    const otherCrop = { ...chunk, crops: ['pepper'] };
    const otherRegion = { ...chunk, regions: ['Uganda'] };
    const result = await retrieveEvidence(
      { query: 'crop symptoms', crops: ['cassava'], region: 'Nigeria' },
      new CandidateRepository([
        { chunk: mismatchedChunk, source: approvedSource },
        { chunk: otherCrop, source: approvedSource },
        { chunk: otherRegion, source: approvedSource },
      ]),
    );
    expect(result).toEqual([]);
  });

  it('skips malformed candidates and stops after the requested evidence limit', async () => {
    const secondChunk = { ...chunk, id: 'b02116f1-ae86-4b5e-a288-8e9807a40826' };
    const result = await retrieveEvidence(
      { query: 'cassava planting', crops: ['cassava'], limit: 1 },
      new CandidateRepository([
        { chunk: { ...chunk, text: '' }, source: approvedSource },
        { chunk, source: approvedSource },
        { chunk: secondChunk, source: approvedSource },
      ]),
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.text).toBe(chunk.text);
  });

  it('matches region tags without case sensitivity and permits explicit global tags', async () => {
    const globalSource = { ...approvedSource, regions: ['Global'] };
    const globalChunk = { ...chunk, regions: ['global'] };
    const result = await retrieveEvidence(
      { query: 'cassava planting', crops: ['cassava'], region: 'nIgErIa' },
      new CandidateRepository([{ chunk: globalChunk, source: globalSource }]),
    );
    expect(result).toHaveLength(1);
  });

  it('validates query inputs and caps result count', async () => {
    const repository = new CandidateRepository([]);
    await expect(retrieveEvidence({ query: 'x', crops: ['yam'] }, repository)).rejects.toThrow();
    await expect(retrieveEvidence({ query: 'symptoms', crops: ['maize'], limit: 9 }, repository)).rejects.toThrow();
  });
});
