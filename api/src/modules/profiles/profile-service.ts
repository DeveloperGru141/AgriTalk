import { z } from 'zod';

import {
  farmerProfileResponseSchema,
  onboardingProfileSchema,
  type FarmerProfileResponse,
  type OnboardingProfileInput,
} from './profile-schema';

export const farmerIdSchema = z.uuid();

export interface FarmerProfileRecord extends OnboardingProfileInput {
  updatedAt: string;
}

export interface ProfileRepository {
  findByFarmerId(farmerId: string): Promise<FarmerProfileRecord | null>;
  upsertOnboarding(
    farmerId: string,
    input: OnboardingProfileInput,
  ): Promise<FarmerProfileRecord>;
}

export class ProfileService {
  constructor(
    private readonly repository: ProfileRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async saveOnboarding(
    authenticatedFarmerId: string,
    untrustedInput: unknown,
  ): Promise<FarmerProfileResponse> {
    const farmerId = farmerIdSchema.parse(authenticatedFarmerId);
    const input = onboardingProfileSchema.parse(untrustedInput);
    const saved = await this.repository.upsertOnboarding(farmerId, input);

    return farmerProfileResponseSchema.parse({
      ...saved,
      demo: false,
      updatedAt: this.now().toISOString(),
    });
  }

  async getProfile(
    authenticatedFarmerId: string,
  ): Promise<FarmerProfileResponse | null> {
    const farmerId = farmerIdSchema.parse(authenticatedFarmerId);
    const profile = await this.repository.findByFarmerId(farmerId);
    if (profile === null) return null;

    return farmerProfileResponseSchema.parse({ ...profile, demo: false });
  }
}
