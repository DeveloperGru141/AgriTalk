begin;
select plan(69);

select has_table('public', 'farmer_profiles', 'farmer profile table is created');
select has_table('public', 'farms', 'farms table is created');
select has_table('public', 'farm_crops', 'farm crops table is created');

select ok((select relrowsecurity from pg_class where oid = 'public.farmer_profiles'::regclass), 'profiles enable RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.farms'::regclass), 'farms enable RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.farm_crops'::regclass), 'farm crops enable RLS');

select has_fk('public', 'farmer_profiles', 'farmer_profiles_id_fkey', 'profile belongs to auth user');
select has_fk('public', 'farms', 'farms_user_id_fkey', 'farm belongs to auth user');
select has_fk('public', 'farm_crops', 'farm_crops_farm_id_fkey', 'crop belongs to a farm');
select has_index('public', 'farms', 'farms_one_primary_per_user_idx', 'one primary farm index exists');
select ok(not exists (
  select 1 from pg_indexes where schemaname = 'public' and indexname = 'farm_crops_farm_id_idx'
), 'redundant farm crop index is absent');

select ok(exists(select 1 from pg_policies where schemaname = 'public' and tablename = 'farmer_profiles' and policyname = 'farmers read their profile'), 'profile owner read policy exists');
select ok(exists(select 1 from pg_policies where schemaname = 'public' and tablename = 'farms' and policyname = 'farmers create their farms'), 'farm owner insert policy exists');
select ok(exists(select 1 from pg_policies where schemaname = 'public' and tablename = 'farm_crops' and policyname = 'farmers add crops to their farms'), 'farm crop owner insert policy exists');

select is((select public from storage.buckets where id = 'farmer-media'), false, 'farmer media bucket is private');
select ok(exists(select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'farmers read their private media'), 'private media read policy exists');
select ok(exists(select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'farmers upload their private media'), 'private media upload policy exists');
select ok(exists(select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'farmers delete their private media'), 'private media delete policy exists');

select ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'rls_auto_enable'
    and has_function_privilege('anon', p.oid, 'EXECUTE')
), 'automatic RLS helper is not executable by anonymous API clients');
select ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'rls_auto_enable'
    and has_function_privilege('authenticated', p.oid, 'EXECUTE')
), 'automatic RLS helper is not executable by signed-in API clients');

select has_table('public', 'knowledge_sources', 'knowledge source registry is created');
select has_table('public', 'knowledge_chunks', 'knowledge chunks are created');
select has_column('public', 'knowledge_sources', 'author', 'knowledge source author is recorded');
select has_column('public', 'knowledge_sources', 'license_name', 'knowledge source license name is recorded');
select has_column('public', 'knowledge_sources', 'license_url', 'knowledge source license URL is recorded');
select has_column('public', 'knowledge_sources', 'reuse_evidence', 'reuse rights evidence is recorded');
select ok(exists(select 1 from pg_constraint where conname = 'knowledge_sources_approval_provenance_check'), 'approved knowledge sources require provenance for reuse rights');
select has_column('public', 'knowledge_sources', 'management_categories', 'knowledge source management scope is recorded');
select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'knowledge_sources_crops_check') like '%rice%' and (select pg_get_constraintdef(oid) from pg_constraint where conname = 'knowledge_sources_crops_check') like '%yam%', 'knowledge source crop constraint includes rice and yam');
select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'knowledge_chunks_crops_check') like '%rice%' and (select pg_get_constraintdef(oid) from pg_constraint where conname = 'knowledge_chunks_crops_check') like '%yam%', 'knowledge chunk crop constraint includes rice and yam');
select ok((select relrowsecurity from pg_class where oid = 'public.knowledge_sources'::regclass), 'knowledge sources enable RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.knowledge_chunks'::regclass), 'knowledge chunks enable RLS');
select has_index('public', 'knowledge_chunks', 'knowledge_chunks_search_document_idx', 'knowledge full text index exists');
select ok(exists(select 1 from pg_policies where schemaname = 'public' and tablename = 'knowledge_sources' and policyname = 'authenticated users read approved knowledge sources'), 'only approved sources have an authenticated read policy');
select ok(exists(select 1 from pg_policies where schemaname = 'public' and tablename = 'knowledge_chunks' and policyname = 'authenticated users read chunks from approved sources'), 'chunks have an approved-source read policy');
select has_function('public', 'search_knowledge_chunks', array['text', 'text', 'text', 'integer'], 'safe lexical search RPC is created');
select ok(not has_function_privilege('anon', 'public.search_knowledge_chunks(text,text,text,integer)', 'EXECUTE'), 'anonymous users cannot execute knowledge search');
select ok(has_function_privilege('authenticated', 'public.search_knowledge_chunks(text,text,text,integer)', 'EXECUTE'), 'authenticated users can execute knowledge search');

select has_table('public', 'agent_request_limits', 'agent request limit state is created');
select ok((select relrowsecurity from pg_class where oid = 'public.agent_request_limits'::regclass), 'agent request limit state enables RLS');
select has_function('public', 'consume_agent_request', array[]::text[], 'atomic agent rate-limit function is created');
select ok(not has_function_privilege('anon', 'public.consume_agent_request()', 'EXECUTE'), 'anonymous users cannot consume agent quota');
select ok(has_function_privilege('authenticated', 'public.consume_agent_request()', 'EXECUTE'), 'authenticated users can consume their own agent quota');

select has_function('public', 'save_farmer_onboarding', array['text', 'text[]', 'text', 'text'], 'atomic profile onboarding function is created');
select has_function('public', 'get_farmer_profile', array[]::text[], 'authenticated profile read function is created');
select ok(not has_function_privilege('anon', 'public.save_farmer_onboarding(text,text[],text,text)', 'EXECUTE'), 'anonymous users cannot save onboarding');
select ok(not has_function_privilege('anon', 'public.get_farmer_profile()', 'EXECUTE'), 'anonymous users cannot read farmer profiles');
select ok(has_function_privilege('authenticated', 'public.save_farmer_onboarding(text,text[],text,text)', 'EXECUTE'), 'authenticated users can save onboarding');
select ok(has_function_privilege('authenticated', 'public.get_farmer_profile()', 'EXECUTE'), 'authenticated users can read their profile');
select ok(not (select prosecdef from pg_proc where oid = 'public.save_farmer_onboarding(text,text[],text,text)'::regprocedure), 'onboarding RPC runs with invoker privileges');
select ok(not (select prosecdef from pg_proc where oid = 'public.get_farmer_profile()'::regprocedure), 'profile read RPC runs with invoker privileges');

select has_table('public', 'diagnosis_cases', 'diagnosis cases are created');
select has_table('public', 'diagnosis_observations', 'diagnosis observations are created');
select has_column('public', 'diagnosis_observations', 'observation_type', 'case follow-up observation type is recorded');
select ok((select pg_get_constraintdef(oid) from pg_constraint where conname = 'diagnosis_cases_crop_check') like '%rice%' and (select pg_get_constraintdef(oid) from pg_constraint where conname = 'diagnosis_cases_crop_check') like '%yam%', 'case crop constraint includes rice and yam');
select ok((select relrowsecurity from pg_class where oid = 'public.diagnosis_cases'::regclass), 'diagnosis cases enable RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.diagnosis_observations'::regclass), 'diagnosis observations enable RLS');
select has_fk('public', 'diagnosis_cases', 'diagnosis_cases_user_id_fkey', 'diagnosis case belongs to auth user');
select has_fk('public', 'diagnosis_observations', 'diagnosis_observations_case_id_fkey', 'observation belongs to diagnosis case');
select has_index('public', 'diagnosis_cases', 'diagnosis_cases_user_updated_idx', 'farmer case listing index exists');
select has_index('public', 'diagnosis_observations', 'diagnosis_observations_case_created_idx', 'case observation chronology index exists');
select ok(exists(select 1 from pg_policies where schemaname = 'public' and tablename = 'diagnosis_cases' and policyname = 'farmers read their diagnosis cases'), 'case read policy is owner-scoped');
select ok(exists(select 1 from pg_policies where schemaname = 'public' and tablename = 'diagnosis_observations' and policyname = 'farmers read their diagnosis observations'), 'observation read policy is owner-scoped');
select has_function('public', 'append_diagnosis_turn', array['uuid','text','text','text','text','text','jsonb'], 'atomic case-turn RPC is created');
select has_function('public', 'append_case_follow_up_observation', array['uuid','text','text'], 'authenticated case follow-up RPC is created');
select ok(not has_function_privilege('anon', 'public.append_case_follow_up_observation(uuid,text,text)', 'EXECUTE'), 'anonymous users cannot append case follow-up observations');
select ok(has_function_privilege('authenticated', 'public.append_case_follow_up_observation(uuid,text,text)', 'EXECUTE'), 'authenticated farmers can append their case follow-up observations');
select ok(not has_function_privilege('anon', 'public.append_diagnosis_turn(uuid,text,text,text,text,text,jsonb)', 'EXECUTE'), 'anonymous users cannot append diagnosis turns');
select ok(has_function_privilege('authenticated', 'public.append_diagnosis_turn(uuid,text,text,text,text,text,jsonb)', 'EXECUTE'), 'authenticated users can append diagnosis turns');

select * from finish();
rollback;
