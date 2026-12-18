begin;
select plan(19);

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

select * from finish();
rollback;
