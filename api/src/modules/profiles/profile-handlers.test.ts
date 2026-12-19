import { describe, expect, it } from 'vitest';

import type { RequestAuthenticator } from '../auth/authenticated-farmer';
import { ProfileService, type ProfileRepository } from './profile-service';
import { createProfileHandlers } from './profile-handlers';

const farmerId = 'b5a8732e-64b4-4e32-9e48-04028cae20f2';
class TestRepository implements ProfileRepository {
  record: Awaited<ReturnType<ProfileRepository['findByFarmerId']>> = null;
  async findByFarmerId() { return this.record; }
  async upsertOnboarding(_id: string, input: Parameters<ProfileRepository['upsertOnboarding']>[1]) {
    this.record = { ...input, updatedAt: '2026-12-18T10:00:00.000Z' };
    return this.record;
  }
}
function makeHandlers(authenticated = true) {
  const repository = new TestRepository();
  const authenticator: RequestAuthenticator = {
    async authenticate() { return authenticated ? { id: farmerId } : null; },
  };
  return { handlers: createProfileHandlers(authenticator, new ProfileService(repository)), repository };
}

describe('profile HTTP handlers', () => {
  it('requires a verified farmer before reading or writing', async () => {
    const { handlers } = makeHandlers(false);
    const response = await handlers.saveOnboarding(new Request('https://api.test/onboarding', {
      method: 'POST', body: JSON.stringify({ preferredLanguage: 'pidgin', crops: [] }),
    }));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: { code: 'unauthenticated' } });
  });

  it('returns no-store profile data for the authenticated farmer', async () => {
    const { handlers, repository } = makeHandlers();
    repository.record = { preferredLanguage: 'english', crops: ['pepper'], updatedAt: '2026-12-18T10:00:00.000Z' };
    const response = await handlers.get(new Request('https://api.test/me/profile'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ profile: { preferredLanguage: 'english', demo: false } });
  });

  it('returns 401 for unauthenticated profile reads', async () => {
    const { handlers } = makeHandlers(false);
    const response = await handlers.get(new Request('https://api.test/me/profile'));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: { code: 'unauthenticated' } });
  });

  it('returns a safe service error when authentication is unavailable', async () => {
    const authenticator: RequestAuthenticator = {
      async authenticate() { throw new Error('provider internals'); },
    };
    const handlers = createProfileHandlers(authenticator, new ProfileService(new TestRepository()));
    const response = await handlers.get(new Request('https://api.test/me/profile'));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: 'authentication_unavailable' } });
  });

  it('returns 404 when the authenticated farmer has no profile', async () => {
    const { handlers } = makeHandlers();
    expect((await handlers.get(new Request('https://api.test/me/profile'))).status).toBe(404);
  });

  it('rejects malformed JSON and invalid profile bodies', async () => {
    const { handlers } = makeHandlers();
    const malformed = await handlers.saveOnboarding(new Request('https://api.test/onboarding', { method: 'POST', body: '{' }));
    const invalid = await handlers.saveOnboarding(new Request('https://api.test/onboarding', { method: 'POST', body: JSON.stringify({ preferredLanguage: 'pidgin', crops: ['not-a-crop'] }) }));
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({ error: { code: 'invalid_json' } });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({ error: { code: 'invalid_profile' } });
  });

  it('returns a generic server error when persistence fails without exposing details', async () => {
    const authenticator: RequestAuthenticator = { async authenticate() { return { id: farmerId }; } };
    const brokenRepository: ProfileRepository = {
      async findByFarmerId() { throw new Error('sensitive database detail'); },
      async upsertOnboarding() { throw new Error('sensitive database detail'); },
    };
    const handlers = createProfileHandlers(authenticator, new ProfileService(brokenRepository));
    const read = await handlers.get(new Request('https://api.test/me/profile'));
    const write = await handlers.saveOnboarding(new Request('https://api.test/onboarding', {
      method: 'POST', body: JSON.stringify({ preferredLanguage: 'pidgin', crops: ['maize'] }),
    }));
    expect(read.status).toBe(500);
    expect(write.status).toBe(500);
    expect(await read.json()).toEqual({ error: { code: 'profile_read_failed' } });
    expect(await write.json()).toEqual({ error: { code: 'profile_write_failed' } });
  });

  it('rejects caller supplied identity and only uses the session identity', async () => {
    const { handlers, repository } = makeHandlers();
    const response = await handlers.saveOnboarding(new Request('https://api.test/onboarding', {
      method: 'POST', body: JSON.stringify({ preferredLanguage: 'pidgin', crops: ['pepper'], farmerId: '00000000-0000-4000-8000-000000000000' }),
    }));
    expect(response.status).toBe(400);
    expect(repository.record).toBeNull();

    const valid = await handlers.saveOnboarding(new Request('https://api.test/onboarding', {
      method: 'POST', body: JSON.stringify({ preferredLanguage: 'pidgin', crops: ['pepper'] }),
    }));
    expect(valid.status).toBe(201);
    expect(repository.record?.crops).toEqual(['pepper']);
  });
});
