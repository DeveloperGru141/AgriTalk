import type { FarmerProfileResponse } from '../profiles/profile-schema';

/** Farmer preferences for wording and retrieval filters, never diagnosis confidence. */
export interface FarmerContext {
  preferredLanguage: FarmerProfileResponse['preferredLanguage'];
  crops: FarmerProfileResponse['crops'];
  location?: { state?: string; lga?: string };
}

export function buildFarmerContext(
  profile: FarmerProfileResponse,
): FarmerContext {
  const location = { state: profile.state, lga: profile.lga };
  const hasLocation = location.state !== undefined || location.lga !== undefined;

  return {
    preferredLanguage: profile.preferredLanguage,
    crops: [...profile.crops],
    ...(hasLocation ? { location } : {}),
  };
}
