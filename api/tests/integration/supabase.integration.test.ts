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
const knowledgeSourceIds: string[] = [];
const ingestionSourceIds: string[] = [];
const knowledgeSearchTerm = `integration${randomUUID().replaceAll('-', '')}`;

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
    if (knowledgeSourceIds.length > 0) {
      await admin.from('knowledge_sources').delete().in('id', knowledgeSourceIds);
    }
    if (ingestionSourceIds.length > 0) {
      await admin.from('knowledge_sources').delete().in('id', ingestionSourceIds);
    }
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

  it('saves and reads profile onboarding atomically through the authenticated RPCs', async () => {
    const saved = await farmerA.rpc('save_farmer_onboarding', {
      p_preferred_language: 'pidgin', p_selected_crops: ['maize', 'cassava'],
      p_farm_state: 'Oyo', p_farm_lga: 'Ibadan North',
    });
    expect(saved.error).toBeNull();
    expect(saved.data).toMatchObject({ preferredLanguage: 'pidgin', crops: ['cassava', 'maize'], state: 'Oyo', lga: 'Ibadan North' });

    const ownProfile = await farmerA.rpc('get_farmer_profile');
    const otherProfile = await farmerB.rpc('get_farmer_profile');
    expect(ownProfile.error).toBeNull();
    expect(ownProfile.data).toMatchObject({ preferredLanguage: 'pidgin', crops: ['cassava', 'maize'] });
    expect(otherProfile.error).toBeNull();
    expect(otherProfile.data).toBeNull();
  });

  it('rejects invalid crop lists and rolls back the onboarding transaction', async () => {
    const before = await farmerA.rpc('save_farmer_onboarding', {
      p_preferred_language: 'english', p_selected_crops: ['tomato'], p_farm_state: 'Lagos', p_farm_lga: 'Ikeja',
    });
    expect(before.error).toBeNull();

    const invalid = await farmerA.rpc('save_farmer_onboarding', {
      p_preferred_language: 'pidgin', p_selected_crops: ['maize', 'maize'], p_farm_state: 'Oyo', p_farm_lga: 'Ibadan',
    });
    expect(invalid.error).not.toBeNull();
    const after = await farmerA.rpc('get_farmer_profile');
    expect(after.data).toMatchObject({ preferredLanguage: 'english', crops: ['tomato'], state: 'Lagos' });
  });

  it('limits agent requests independently for each authenticated farmer', async () => {
    const outcomes: boolean[] = [];
    for (let index = 0; index < 11; index += 1) {
      const result = await farmerA.rpc('consume_agent_request');
      expect(result.error).toBeNull();
      outcomes.push(result.data as boolean);
    }
    expect(outcomes.slice(0, 10)).toEqual(Array.from({ length: 10 }, () => true));
    expect(outcomes[10]).toBe(false);
    const farmerBQuota = await farmerB.rpc('consume_agent_request');
    expect(farmerBQuota.error).toBeNull();
    expect(farmerBQuota.data).toBe(true);
  });

  it('persists case turns for the owner and prevents another farmer from reading or appending', async () => {
    const created = await farmerA.rpc('append_diagnosis_turn', {
      p_case_id: null,
      p_crop: 'maize',
      p_preferred_language: 'pidgin',
      p_farmer_message: 'My maize leaf dey get spots.',
      p_status: 'needs_more_information',
      p_agent_message: 'Abeg tell me when you first notice am.',
      p_citations: [],
    });
    expect(created.error).toBeNull();
    expect(typeof created.data).toBe('string');
    if (typeof created.data !== 'string') throw new Error('Case RPC returned no identifier.');

    const ownerCases = await farmerA.from('diagnosis_cases').select('id,status').eq('id', created.data).single();
    const ownerTurns = await farmerA.from('diagnosis_observations').select('speaker,content').eq('case_id', created.data).order('created_at');
    expect(ownerCases.error).toBeNull();
    expect(ownerCases.data?.status).toBe('needs_more_information');
    expect(ownerTurns.data).toHaveLength(2);

    const foreignCases = await farmerB.from('diagnosis_cases').select('id').eq('id', created.data);
    const foreignTurns = await farmerB.from('diagnosis_observations').select('id').eq('case_id', created.data);
    expect(foreignCases.data).toEqual([]);
    expect(foreignTurns.data).toEqual([]);
    const foreignAppend = await farmerB.rpc('append_diagnosis_turn', {
      p_case_id: created.data,
      p_crop: 'maize',
      p_preferred_language: 'pidgin',
      p_farmer_message: 'try steal this case',
      p_status: 'needs_more_information',
      p_agent_message: 'blocked',
      p_citations: [],
    });
    expect(foreignAppend.error).not.toBeNull();

    const ownerFollowUp = await farmerA.rpc('append_case_follow_up_observation', {
      p_case_id: created.data, p_observation_type: 'symptom_change',
      p_content: 'New spots appeared after the rain.',
    });
    expect(ownerFollowUp.error).toBeNull();
    const foreignFollowUp = await farmerB.rpc('append_case_follow_up_observation', {
      p_case_id: created.data, p_observation_type: 'request_help', p_content: 'Access another farmer case.',
    });
    expect(foreignFollowUp.error).not.toBeNull();
    const followUp = await farmerA.from('diagnosis_observations')
      .select('speaker,content,observation_type').eq('case_id', created.data).eq('observation_type', 'symptom_change').single();
    expect(followUp.data).toMatchObject({
      speaker: 'farmer', content: 'New spots appeared after the rain.', observation_type: 'symptom_change',
    });
  });

  it('isolates farmer memory and permits only owner review or deletion', async () => {
    const inserted = await farmerA.from('farmer_memories').insert({
      user_id: farmerAId,
      category: 'farm_product',
      content: `Grows pepper ${randomUUID()}`,
      content_sha256: randomUUID().replaceAll('-', '').padEnd(64, 'a').slice(0, 64),
      status: 'pending',
    }).select('id,status,confirmed_at').single();
    expect(inserted.error).toBeNull();
    if (!inserted.data) throw new Error('Could not create a temporary farmer memory.');
    expect(inserted.data.status).toBe('pending');
    expect(inserted.data.confirmed_at).toBeNull();

    const ownerRead = await farmerA.from('farmer_memories').select('id,status').eq('id', inserted.data.id).single();
    const foreignRead = await farmerB.from('farmer_memories').select('id').eq('id', inserted.data.id);
    expect(ownerRead.data?.status).toBe('pending');
    expect(foreignRead.data).toEqual([]);

    const foreignReview = await farmerB.from('farmer_memories').update({ status: 'confirmed', confirmed_at: new Date().toISOString() }).eq('id', inserted.data.id).select('id');
    expect(foreignReview.error).toBeNull();
    expect(foreignReview.data).toEqual([]);
    const confirmed = await farmerA.from('farmer_memories').update({ status: 'confirmed', confirmed_at: new Date().toISOString() }).eq('id', inserted.data.id).select('status').single();
    expect(confirmed.error).toBeNull();
    expect(confirmed.data?.status).toBe('confirmed');

    const foreignDelete = await farmerB.from('farmer_memories').delete().eq('id', inserted.data.id).select('id');
    expect(foreignDelete.error).toBeNull();
    expect(foreignDelete.data).toEqual([]);
    const ownerDelete = await farmerA.from('farmer_memories').delete().eq('id', inserted.data.id);
    expect(ownerDelete.error).toBeNull();
  });

  it('returns only approved and cleared agricultural evidence through the search RPC', async () => {
    const approved = await admin.from('knowledge_sources').insert({
      title: 'Integration Maize Guidance', publisher: 'Agritalk Integration Test',
      canonical_url: 'https://example.org/agritalk-integration', crops: ['maize'],
      conditions: ['leaf symptoms'], regions: ['global'], reuse_status: 'open', review_status: 'approved',
      license_name: 'Integration test permission', reuse_evidence: 'integration-test-only',
      reviewed_by: 'Integration Test Reviewer', reviewed_at: new Date().toISOString(),
    }).select('id').single();
    expect(approved.error).toBeNull();
    if (!approved.data) throw new Error('Could not create temporary approved knowledge source.');
    knowledgeSourceIds.push(approved.data.id);

    const chunkWrite = await admin.from('knowledge_chunks').insert({
      source_id: approved.data.id,
      text: `Reviewed field observation: ${knowledgeSearchTerm} maize leaf context supports comparing several plants before an assessment.`,
      crops: ['maize'], conditions: ['leaf symptoms'], regions: ['global'], section: 'Field observation', page: 1,
    });
    expect(chunkWrite.error).toBeNull();

    const farmerSearch = await farmerA.rpc('search_knowledge_chunks', {
      search_text: knowledgeSearchTerm, crop_filter: 'maize', region_filter: 'Oyo', result_limit: 5,
    });
    expect(farmerSearch.error).toBeNull();
    expect(farmerSearch.data).toHaveLength(1);
    expect(farmerSearch.data?.[0]).toMatchObject({ source: { reviewStatus: 'approved', reuseStatus: 'open' } });

    const anonymousSearch = await anonymous.rpc('search_knowledge_chunks', {
      search_text: knowledgeSearchTerm, crop_filter: 'maize', region_filter: null, result_limit: 5,
    });
    expect(anonymousSearch.error).not.toBeNull();
  });

  it('atomically ingests reviewed RAG source chunks through the service-role RPC and is idempotent', async () => {
    const sourceId = randomUUID();
    ingestionSourceIds.push(sourceId);
    const chunkId = randomUUID();
    const source = {
      id: sourceId, title: 'Integration Cassava Guide', publisher: 'Agritalk Integration Test',
      canonicalUrl: `https://example.org/${sourceId}`, retrievedAt: new Date().toISOString(),
      crops: ['cassava'], conditions: ['planting'], regions: ['Nigeria'], reuseStatus: 'open',
      reviewStatus: 'approved', licenseName: 'Integration test permission', reuseEvidence: 'integration-test-only',
      reviewedBy: 'Integration Reviewer', reviewedAt: new Date().toISOString(),
    };
    const chunks = [{
      id: chunkId, sourceId, text: 'Use clean, healthy cassava planting material from a trusted source before planting.',
      section: 'Planting', page: 1, crops: ['cassava'], conditions: ['planting'], regions: ['Nigeria'],
    }];
    const documentHash = randomUUID().replaceAll('-', '').padEnd(64, 'b').slice(0, 64);
    const first = await admin.rpc('ingest_reviewed_knowledge_source', {
      p_source: source, p_document_sha256: documentHash, p_chunks: chunks,
    });
    expect(first.error).toBeNull();
    expect(first.data).toEqual({ inserted: true, chunkCount: 1 });

    const repeat = await admin.rpc('ingest_reviewed_knowledge_source', {
      p_source: source, p_document_sha256: documentHash, p_chunks: chunks,
    });
    expect(repeat.error).toBeNull();
    expect(repeat.data).toEqual({ inserted: false, chunkCount: 1 });

    const pending = await admin.rpc('ingest_reviewed_knowledge_source', {
      p_source: { ...source, reviewStatus: 'pending_review' }, p_document_sha256: randomUUID().replaceAll('-', '').padEnd(64, 'c').slice(0, 64), p_chunks: chunks,
    });
    expect(pending.error).not.toBeNull();
    const visible = await farmerA.from('knowledge_sources').select('id').eq('id', sourceId).single();
    expect(visible.error).toBeNull();
    expect(visible.data?.id).toBe(sourceId);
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
