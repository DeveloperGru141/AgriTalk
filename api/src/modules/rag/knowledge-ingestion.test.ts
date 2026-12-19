import { describe, expect, it } from 'vitest';

import { prepareKnowledgeIngestion } from './knowledge-ingestion';

const source = {
  id: '68d3d7d0-d1ed-437d-bc00-6de7b1e04dd8', title: 'Cassava production guide', publisher: 'IITA',
  canonicalUrl: 'https://example.org/cassava', retrievedAt: '2026-12-18T10:00:00.000Z', crops: ['cassava'],
  conditions: ['production'], regions: ['Nigeria'], reuseStatus: 'open', reviewStatus: 'approved',
  licenseName: 'CC BY 4.0', reuseEvidence: 'https://creativecommons.org/licenses/by/4.0/',
  reviewedBy: 'agronomy-reviewer', reviewedAt: '2026-12-18T10:00:00.000Z',
};
const ids = ['6fc4f3eb-2a46-4821-9cd2-c6d34bc80949', 'b02116f1-ae86-4b5e-a288-8e9807a40826'];

describe('prepareKnowledgeIngestion', () => {
  it('creates bounded chunks with source, crop, region, section and page provenance', () => {
    let index = 0;
    const bundle = prepareKnowledgeIngestion({ source, sections: [{ title: 'Planting', page: 2, text: 'Use healthy planting materials from a reputable source. Inspect the cuttings before planting.' }] }, () => ids[index++]!, 100);
    expect(bundle.documentSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(bundle.chunks).toHaveLength(1);
    expect(bundle.chunks[0]).toMatchObject({ sourceId: source.id, section: 'Planting', page: 2, crops: ['cassava'], regions: ['Nigeria'] });
    expect(bundle.chunks[0]?.text.length).toBeLessThanOrEqual(100);
  });

  it('splits long sections without exceeding maximum length and rejects oversized words', () => {
    let index = 0;
    const text = 'Farmers should inspect leaves for changes before applying any treatment. '.repeat(8);
    const result = prepareKnowledgeIngestion({ source, sections: [{ text }] }, () => ids[index++ % ids.length]!, 100);
    expect(result.chunks.length).toBeGreaterThan(1);
    expect(result.chunks.every((chunk) => chunk.text.length <= 100 && chunk.text.length >= 20)).toBe(true);
    expect(() => prepareKnowledgeIngestion({ source, sections: [{ text: `${'x'.repeat(101)} agricultural guidance` }] }, () => ids[0]!, 100)).toThrow(/word exceeds/);
  });

  it('blocks pending, restricted and unknown-rights source material', () => {
    const sections = [{ text: 'Evidence passage long enough to be a valid knowledge chunk.' }];
    for (const changed of [
      { ...source, reviewStatus: 'under_review', reviewedBy: undefined, reviewedAt: undefined },
      { ...source, reuseStatus: 'restricted' }, { ...source, reuseStatus: 'unknown' },
    ]) expect(() => prepareKnowledgeIngestion({ source: changed, sections }, () => ids[0]!)).toThrow();
  });

  it('rejects invalid chunk settings and malformed metadata', () => {
    expect(() => prepareKnowledgeIngestion({ source, sections: [{ text: 'short' }] }, () => ids[0]!)).toThrow();
    expect(() => prepareKnowledgeIngestion({ source, sections: [{ text: 'Evidence passage long enough to be a valid knowledge chunk.' }] }, () => ids[0]!, 30)).toThrow(/between/);
    expect(() => prepareKnowledgeIngestion({ source, sections: [{ text: 'Evidence passage long enough to be a valid knowledge chunk.' }] }, () => 'not-a-uuid')).toThrow();
  });
});
