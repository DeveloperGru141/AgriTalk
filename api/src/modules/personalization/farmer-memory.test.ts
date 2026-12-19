import { describe, expect, it } from 'vitest';

import { memoryContentHash, selectFarmerMemoryContext, farmerMemorySchema } from './farmer-memory';

describe('farmer memory policy', () => {
  it('includes only confirmed memories owned by the authenticated farmer', () => {
    const context = selectFarmerMemoryContext('farmer-a', [
      { userId: 'farmer-a', category: 'farm_product', content: 'Sells fresh pepper', status: 'confirmed' },
      { userId: 'farmer-a', category: 'advice_preference', content: 'Likes short steps', status: 'pending' },
      { userId: 'farmer-b', category: 'farm_constraint', content: 'Has no irrigation', status: 'confirmed' },
    ]);
    expect(context).toEqual([{ category: 'farm_product', content: 'Sells fresh pepper' }]);
  });

  it('caps context size and never mutates source records', () => {
    const records = Array.from({ length: 15 }, (_, index) => ({
      userId: 'farmer-a', category: 'advice_preference' as const,
      content: `Preference ${index}`, status: 'confirmed' as const,
    }));
    const context = selectFarmerMemoryContext('farmer-a', records, 100);
    expect(context).toHaveLength(12);
    expect(records).toHaveLength(15);
  });

  it('canonicalizes memory hashes and validates stored memory records strictly', () => {
    expect(memoryContentHash('farm_product', ' Sells  fresh pepper '))
      .toBe(memoryContentHash('FARM_PRODUCT', 'sells fresh pepper'));
    expect(farmerMemorySchema.safeParse({
      id: 'b5a8732e-64b4-4e32-9e48-04028cae20f2',
      category: 'communication_preference', content: 'Short answers please.', status: 'confirmed',
      sourceCaseId: null, createdAt: '2026-12-18T10:00:00.000Z', confirmedAt: '2026-12-18T10:00:00.000Z',
      userId: 'must-not-leak',
    }).success).toBe(false);
  });
});
