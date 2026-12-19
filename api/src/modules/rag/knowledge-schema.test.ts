import { describe, expect, it } from 'vitest';

import { knowledgeChunkSchema, knowledgeSourceSchema } from './knowledge-schema';

const commonSource = {
  id: '68d3d7d0-d1ed-437d-bc00-6de7b1e04dd8',
  title: 'Pepper production guide',
  publisher: 'NAERLS',
  canonicalUrl: 'https://example.org/pepper',
  retrievedAt: '2026-12-18T10:00:00.000Z',
  crops: ['pepper'],
  conditions: [],
  regions: ['Nigeria'],
};

describe('agricultural knowledge schemas', () => {
  it('accepts approved sources only when review and reuse checks are complete', () => {
    const valid = knowledgeSourceSchema.safeParse({
      ...commonSource,
      reuseStatus: 'permission_granted',
      licenseName: 'Written permission',
      reuseEvidence: 'permission-record-2026-001',
      reviewStatus: 'approved',
      reviewedBy: 'agronomist',
      reviewedAt: '2026-12-18T10:00:00.000Z',
    });
    const missingReview = knowledgeSourceSchema.safeParse({
      ...commonSource,
      reuseStatus: 'open',
      licenseName: 'CC BY 4.0',
      reuseEvidence: 'https://creativecommons.org/licenses/by/4.0/',
      reviewStatus: 'approved',
    });
    const unknownReuse = knowledgeSourceSchema.safeParse({
      ...commonSource,
      reuseStatus: 'unknown',
      licenseName: 'Unknown',
      reuseEvidence: 'pending-reuse-review',
      reviewStatus: 'approved',
      reviewedBy: 'agronomist',
      reviewedAt: '2026-12-18T10:00:00.000Z',
    });
    expect(valid.success).toBe(true);
    expect(missingReview.success).toBe(false);
    expect(unknownReuse.success).toBe(false);
  });

  it('allows unreviewed leads to be recorded but validates chunk ownership fields and bounds', () => {
    expect(knowledgeSourceSchema.safeParse({
      ...commonSource,
      reuseStatus: 'unknown',
      reviewStatus: 'under_review',
    }).success).toBe(true);

    const chunk = knowledgeChunkSchema.safeParse({
      id: '6fc4f3eb-2a46-4821-9cd2-c6d34bc80949',
      sourceId: commonSource.id,
      text: 'Inspect pepper leaves and stems, and record the plant growth stage.',
      section: 'Field inspection',
      page: 4,
      crops: ['pepper'],
      conditions: ['inspection'],
      regions: ['Nigeria'],
    });
    const invalidChunk = knowledgeChunkSchema.safeParse({
      id: 'not-a-uuid', sourceId: commonSource.id, text: 'short', crops: ['pepper'],
      conditions: [], regions: [],
    });
    expect(chunk.success).toBe(true);
    expect(invalidChunk.success).toBe(false);
  });

  it('preserves license, author, version and management metadata on reviewed sources', () => {
    const source = knowledgeSourceSchema.parse({
      ...commonSource,
      author: 'Agronomy Working Group',
      version: '2024-revision-2',
      managementCategories: ['cultural_control'],
      licenseName: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      reuseEvidence: 'https://creativecommons.org/licenses/by/4.0/',
      reuseStatus: 'open',
      reviewStatus: 'approved',
      reviewedBy: 'reviewer-1',
      reviewedAt: '2026-12-18T10:00:00.000Z',
    });
    expect(source).toMatchObject({
      author: 'Agronomy Working Group',
      version: '2024-revision-2',
      licenseName: 'CC BY 4.0',
      managementCategories: ['cultural_control'],
    });
  });
});
