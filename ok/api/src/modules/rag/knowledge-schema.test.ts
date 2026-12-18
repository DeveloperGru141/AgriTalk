import { describe, expect, it } from 'vitest';

import { knowledgeChunkSchema, knowledgeSourceSchema } from './knowledge-schema';

const commonSource = {
  id: '68d3d7d0-d1ed-437d-bc00-6de7b1e04dd8',
  title: 'Tomato production guide',
  publisher: 'NAERLS',
  canonicalUrl: 'https://example.org/tomato',
  retrievedAt: '2026-12-18T10:00:00.000Z',
  crops: ['tomato'],
  conditions: [],
  regions: ['Nigeria'],
};

describe('agricultural knowledge schemas', () => {
  it('accepts approved sources only when review and reuse checks are complete', () => {
    const valid = knowledgeSourceSchema.safeParse({
      ...commonSource,
      reuseStatus: 'permission_granted',
      reviewStatus: 'approved',
      reviewedBy: 'agronomist',
      reviewedAt: '2026-12-18T10:00:00.000Z',
    });
    const missingReview = knowledgeSourceSchema.safeParse({
      ...commonSource,
      reuseStatus: 'open',
      reviewStatus: 'approved',
    });
    const unknownReuse = knowledgeSourceSchema.safeParse({
      ...commonSource,
      reuseStatus: 'unknown',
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
      reviewStatus: 'pending_review',
    }).success).toBe(true);

    const chunk = knowledgeChunkSchema.safeParse({
      id: '6fc4f3eb-2a46-4821-9cd2-c6d34bc80949',
      sourceId: commonSource.id,
      text: 'Inspect tomato leaves and stems, and record the plant growth stage.',
      section: 'Field inspection',
      page: 4,
      crops: ['tomato'],
      conditions: ['inspection'],
      regions: ['Nigeria'],
    });
    const invalidChunk = knowledgeChunkSchema.safeParse({
      id: 'not-a-uuid', sourceId: commonSource.id, text: 'short', crops: ['tomato'],
      conditions: [], regions: [],
    });
    expect(chunk.success).toBe(true);
    expect(invalidChunk.success).toBe(false);
  });
});
