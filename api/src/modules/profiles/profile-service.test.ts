import { describe, expect, it } from 'vitest';

import { ProfileService, type FarmerProfileRecord, type ProfileRepository } from './profile-service';

const farmerA = 'b5a8732e-64b4-4e32-9e48-04028cae20f2';
const farmerB = 'de776bf5-e537-47e6-86ef-69929f0e5484';
const fixedNow = new Date('2026-12-18T10:00:00.000Z');

class MemoryProfileRepository implements ProfileRepository {
  readonly records = new Map<string, FarmerProfileRecord>();
  lastWriteFarmerId?: string;

  async findByFarmerId(farmerId: string) {
    return this.records.get(farmerId) ?? null;
  }

  async upsertOnboarding(farmerId: string, input: FarmerProfileRecord) {
    this.lastWriteFarmerId = farmerId;
    const saved = { ...input, updatedAt: fixedNow.toISOString() };
    this.records.set(farmerId, saved);
    return saved;
  }
}

describe('ProfileService', () => {
  it('validates, normalizes, and saves onboarding for the authenticated farmer', async () => {
    const repository = new MemoryProfileRepository();
    const service = new ProfileService(repository, () => fixedNow);

    const result = await service.saveOnboarding(farmerA, {
      preferredLanguage: 'pidgin',
      crops: ['cassava', 'maize'],
      state: '  Oyo  ',
      lga: '  Ibadan North  ',
    });

    expect(repository.lastWriteFarmerId).toBe(farmerA);
    expect(result).toMatchObject({
      preferredLanguage: 'pidgin',
      crops: ['cassava', 'maize'],
      state: 'Oyo',
      lga: 'Ibadan North',
      demo: false,
      updatedAt: fixedNow.toISOString(),
    });
  });

  it('rejects unsupported input without writing', async () => {
    const repository = new MemoryProfileRepository();
    const service = new ProfileService(repository);

    await expect(service.saveOnboarding(farmerA, {
      preferredLanguage: 'yoruba',
      crops: ['cassava'],
    })).rejects.toThrow();
    expect(repository.records.size).toBe(0);
  });

  it('rejects duplicate crop selections before persistence', async () => {
    const repository = new MemoryProfileRepository();
    const service = new ProfileService(repository);
    await expect(service.saveOnboarding(farmerA, {
      preferredLanguage: 'english', crops: ['maize', 'maize'],
    })).rejects.toThrow();
    expect(repository.records.size).toBe(0);
  });

  it('rejects a malformed authenticated identity before repository access', async () => {
    const repository = new MemoryProfileRepository();
    const service = new ProfileService(repository);

    await expect(service.getProfile('demo-farmer')).rejects.toThrow();
    expect(repository.records.size).toBe(0);
  });

  it('returns null when the authenticated farmer has no profile', async () => {
    const service = new ProfileService(new MemoryProfileRepository());
    await expect(service.getProfile(farmerA)).resolves.toBeNull();
  });

  it('returns only the requested farmer profile', async () => {
    const repository = new MemoryProfileRepository();
    repository.records.set(farmerA, {
      preferredLanguage: 'pidgin', crops: ['cassava'], updatedAt: fixedNow.toISOString(),
    });
    repository.records.set(farmerB, {
      preferredLanguage: 'english', crops: ['pepper'], updatedAt: fixedNow.toISOString(),
    });
    const service = new ProfileService(repository);

    await expect(service.getProfile(farmerA)).resolves.toMatchObject({
      preferredLanguage: 'pidgin', crops: ['cassava'], demo: false,
    });
  });
});
