import { randomBytes, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const enabled = process.env.AGRITALK_SUPABASE_INTEGRATION === '1';
const required = ['SUPABASE_TEST_URL', 'SUPABASE_TEST_ANON_KEY', 'SUPABASE_TEST_SERVICE_ROLE_KEY'] as const;
if (enabled) {
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length > 0) throw new Error(`Supabase integration tests missing: ${missing.join(', ')}`);
}

const integration = enabled ? describe : describe.skip;
const bucket = 'farmer-media';
let admin: SupabaseClient;
let farmerA: SupabaseClient;
let farmerB: SupabaseClient;
let anonymous: SupabaseClient;
let farmerAId = '';
let farmerBId = '';
let farmerAEmail = '';
let farmerBEmail = '';
let farmerAPassword = '';
let farmerBPassword = '';
const uploadedObject = `integration-${randomUUID()}.jpg`;

integration('Supabase migrations, Auth, RLS, constraints, and private Storage', () => {
  beforeAll(async () => {
    const url = process.env.SUPABASE_TEST_URL!;
    const anonKey = process.env.SUPABASE_TEST_ANON_KEY!;
    admin = createClient(url, process.env.SUPABASE_TEST_SERVICE_ROLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    anonymous = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });

    const stamp = randomUUID();
    farmerAEmail = `agritalk-a-${stamp}@example.invalid`;
    farmerBEmail = `agritalk-b-${stamp}@example.invalid`;
    farmerAPassword = `${randomBytes(24).toString('base64url')}Aa1!`;
    farmerBPassword = `${randomBytes(24).toString('base64url')}Bb2!`;
    const userA = await admin.auth.admin.createUser({ email: farmerAEmail, password: farmerAPassword, email_confirm: true });
    const userB = await admin.auth.admin.createUser({ email: farmerBEmail, password: farmerBPassword, email_confirm: true });
    if (userA.error || !userA.data.user || userB.error || !userB.data.user) {
      throw new Error('Could not create temporary Supabase integration users.');
    }
    farmerAId = userA.data.user.id;
    farmerBId = userB.data.user.id;
    farmerA = await signedInClient(url, anonKey, farmerAEmail, farmerAPassword);
    farmerB = await signedInClient(url, anonKey, farmerBEmail, farmerBPassword);
  });

  afterAll(async () => {
    if (!admin) return;
    if (farmerAId) {
      await admin.storage.from(bucket).remove([`${farmerAId}/${uploadedObject}`]);
      await admin.auth.admin.deleteUser(farmerAId);
    }
    if (farmerBId) await admin.auth.admin.deleteUser(farmerBId);
  });

  it('detects that profile, farm, crop, and private media migrations are applied', async () => {
    const profile = await admin.from('farmer_profiles').select('id').limit(1);
    const farms = await admin.from('farms').select('id').limit(1);
    const crops = await admin.from('farm_crops').select('id').limit(1);
    const media = await admin.storage.getBucket(bucket);
    expect(profile.error).toBeNull();
    expect(farms.error).toBeNull();
    expect(crops.error).toBeNull();
    expect(media.error).toBeNull();
    expect(media.data).not.toBeNull();
    if (!media.data) throw new Error('Private farmer-media bucket is missing.');
    expect(media.data.public).toBe(false);
  });

  it('allows authenticated owners to create and read their own profile and farm records', async () => {
    const profileWrite = await farmerA.from('farmer_profiles').upsert({ id: farmerAId, preferred_language: 'pidgin' }).select().single();
    expect(profileWrite.error).toBeNull();
    expect(profileWrite.data.id).toBe(farmerAId);

    const farmWrite = await farmerA.from('farms').insert({ user_id: farmerAId, is_primary: true, state: 'Oyo', lga: 'Ibadan North' }).select('id').single();
    expect(farmWrite.error).toBeNull();
    expect(farmWrite.data).not.toBeNull();
    if (!farmWrite.data) throw new Error('Farm insert returned no row.');
    const ownRead = await farmerA.from('farms').select('id').eq('id', farmWrite.data.id).single();
    expect(ownRead.error).toBeNull();
    expect(ownRead.data).not.toBeNull();
    if (!ownRead.data) throw new Error('Owner could not read the inserted farm.');
    expect(ownRead.data.id).toBe(farmWrite.data.id);
  });

  it('prevents cross-user reads, updates, and inserts into another farmer’s rows', async () => {
    const write = await farmerA.from('farmer_profiles').upsert({ id: farmerAId, preferred_language: 'english' });
    expect(write.error).toBeNull();

    const readOther = await farmerB.from('farmer_profiles').select('id').eq('id', farmerAId);
    expect(readOther.error).toBeNull();
    expect(readOther.data).toEqual([]);

    const updateOther = await farmerB.from('farmer_profiles').update({ preferred_language: 'pidgin' }).eq('id', farmerAId).select('id');
    expect(updateOther.error).toBeNull();
    expect(updateOther.data).toEqual([]);

    const insertOther = await farmerB.from('farms').insert({ user_id: farmerAId, state: 'Lagos' });
    expect(insertOther.error).not.toBeNull();

    const ownerStillHasEnglish = await farmerA.from('farmer_profiles').select('preferred_language').eq('id', farmerAId).single();
    expect(ownerStillHasEnglish.data?.preferred_language).toBe('english');
  });

  it('denies unauthenticated database access and rejects invalid constraints', async () => {
    const unauthenticatedRead = await anonymous.from('farmer_profiles').select('id').eq('id', farmerAId);
    expect(unauthenticatedRead.error !== null || unauthenticatedRead.data.length === 0).toBe(true);

    const invalidLanguage = await farmerA.from('farmer_profiles').upsert({ id: farmerAId, preferred_language: 'unsupported' });
    expect(invalidLanguage.error).not.toBeNull();

    const farm = await farmerA.from('farms').select('id').eq('user_id', farmerAId).single();
    expect(farm.error).toBeNull();
    expect(farm.data).not.toBeNull();
    if (!farm.data) throw new Error('Expected the test farm to exist.');
    const invalidCrop = await farmerA.from('farm_crops').insert({ farm_id: farm.data.id, crop: 'unsupported' });
    expect(invalidCrop.error).not.toBeNull();
  });

  it('restricts media access to the owner and verifies the bucket is private', async () => {
    const payload = new Blob(['test image bytes'], { type: 'image/jpeg' });
    const ownUpload = await farmerA.storage.from(bucket).upload(`${farmerAId}/${uploadedObject}`, payload, { contentType: 'image/jpeg' });
    expect(ownUpload.error).toBeNull();

    const otherUserDownload = await farmerB.storage.from(bucket).download(`${farmerAId}/${uploadedObject}`);
    expect(otherUserDownload.error).not.toBeNull();
    const otherUserUpload = await farmerB.storage.from(bucket).upload(`${farmerAId}/cross-user.jpg`, payload, { contentType: 'image/jpeg' });
    expect(otherUserUpload.error).not.toBeNull();
    const unauthenticatedDownload = await anonymous.storage.from(bucket).download(`${farmerAId}/${uploadedObject}`);
    expect(unauthenticatedDownload.error).not.toBeNull();
    const unauthenticatedUpload = await anonymous.storage.from(bucket).upload(`${farmerAId}/anonymous.jpg`, payload, { contentType: 'image/jpeg' });
    expect(unauthenticatedUpload.error).not.toBeNull();
  });
});

async function signedInClient(url: string, anonKey: string, email: string, password: string): Promise<SupabaseClient> {
  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const result = await client.auth.signInWithPassword({ email, password });
  if (result.error) throw new Error('Could not authenticate temporary Supabase test user.');
  return client;
}
