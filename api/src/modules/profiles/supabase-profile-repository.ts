import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { cropSchema, type CropId } from '../crops/crop-capabilities';
import type { ProfileRepository, FarmerProfileRecord } from './profile-service';
import { farmerProfileResponseSchema, type OnboardingProfileInput } from './profile-schema';

type ProfileRpcClient = Pick<SupabaseClient, 'rpc'>;

export class SupabaseProfileRepository implements ProfileRepository {
  constructor(private readonly client: ProfileRpcClient) {}

  async findByFarmerId(_farmerId: string): Promise<FarmerProfileRecord | null> {
    const { data, error } = await this.client.rpc('get_farmer_profile');
    if (error) throw new ProfileRepositoryUnavailableError();
    if (data === null) return null;
    return parseProfileRecord(data);
  }

  async upsertOnboarding(
    _farmerId: string,
    input: OnboardingProfileInput,
  ): Promise<FarmerProfileRecord> {
    const { data, error } = await this.client.rpc('save_farmer_onboarding', {
      p_preferred_language: input.preferredLanguage,
      p_selected_crops: input.crops,
      p_farm_state: input.state ?? null,
      p_farm_lga: input.lga ?? null,
    });
    if (error) throw new ProfileRepositoryUnavailableError();
    return parseProfileRecord(data);
  }
}

export class ProfileRepositoryUnavailableError extends Error {
  constructor() {
    super('Farmer profile persistence is temporarily unavailable.');
    this.name = 'ProfileRepositoryUnavailableError';
  }
}

export function createAuthenticatedProfileRepository(
  supabaseUrl: string,
  anonKey: string,
  accessToken: string,
): SupabaseProfileRepository {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers: { authorization: `Bearer ${accessToken}` } },
  });
  return new SupabaseProfileRepository(client);
}

function parseProfileRecord(value: unknown): FarmerProfileRecord {
  const parsed = farmerProfileResponseSchema.safeParse(
    typeof value === 'object' && value !== null ? { ...value, demo: false } : value,
  );
  if (!parsed.success) throw new ProfileRepositoryUnavailableError();
  return {
    preferredLanguage: parsed.data.preferredLanguage,
    crops: parsed.data.crops.filter((crop): crop is CropId => cropSchema.safeParse(crop).success),
    ...(parsed.data.state ? { state: parsed.data.state } : {}),
    ...(parsed.data.lga ? { lga: parsed.data.lga } : {}),
    updatedAt: parsed.data.updatedAt,
  };
}
