import { describe, expect, it } from 'vitest';

import { buildFarmerContext } from './profile-context';
import type { FarmerProfileResponse } from '../profiles/profile-schema';

const base: FarmerProfileResponse = {
  preferredLanguage: 'pidgin',
  crops: ['cassava', 'maize'],
  demo: false,
  updatedAt: '2026-12-18T10:00:00.000Z',
};

describe('buildFarmerContext', () => {
  it('includes preferences and volunteered location without adding diagnosis fields', () => {
    expect(buildFarmerContext({ ...base, state: 'Oyo', lga: 'Ibadan North' })).toEqual({
      preferredLanguage: 'pidgin',
      crops: ['cassava', 'maize'],
      location: { state: 'Oyo', lga: 'Ibadan North' },
    });
  });

  it('omits an empty location', () => {
    expect(buildFarmerContext(base)).toEqual({
      preferredLanguage: 'pidgin',
      crops: ['cassava', 'maize'],
    });
  });

  it('retains a location when only one optional part is present', () => {
    expect(buildFarmerContext({ ...base, lga: 'Ibadan North' })).toEqual({
      preferredLanguage: 'pidgin',
      crops: ['cassava', 'maize'],
      location: { state: undefined, lga: 'Ibadan North' },
    });
  });

  it('does not mutate the stored crop list', () => {
    const context = buildFarmerContext(base);
    context.crops.push('tomato');
    expect(base.crops).toEqual(['cassava', 'maize']);
  });
});
