-- Supabase foundation: authenticated profile and farm ownership.
-- Demo profiles remain local to the device and are never inserted here.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create table if not exists public.farmer_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  preferred_language text not null default 'pidgin'
    check (preferred_language in ('pidgin', 'english')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  is_primary boolean not null default true,
  state text check (state is null or char_length(state) <= 120),
  lga text check (lga is null or char_length(lga) <= 120),
  community text check (community is null or char_length(community) <= 120),
  farm_size_band text check (farm_size_band is null or char_length(farm_size_band) <= 80),
  water_access text check (water_access is null or char_length(water_access) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.farm_crops (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms (id) on delete cascade,
  crop text not null
    check (crop in ('maize', 'cassava', 'tomato', 'rice', 'yam', 'pepper')),
  variety text check (variety is null or char_length(variety) <= 120),
  growth_stage text check (growth_stage is null or char_length(growth_stage) <= 80),
  created_at timestamptz not null default now(),
  unique (farm_id, crop)
);

create index if not exists farms_user_id_idx on public.farms (user_id);
create unique index if not exists farms_one_primary_per_user_idx
  on public.farms (user_id) where is_primary;
create index if not exists farm_crops_farm_id_idx on public.farm_crops (farm_id);

 drop trigger if exists farmer_profiles_set_updated_at on public.farmer_profiles;
create trigger farmer_profiles_set_updated_at
  before update on public.farmer_profiles
  for each row execute function public.set_updated_at();
drop trigger if exists farms_set_updated_at on public.farms;
create trigger farms_set_updated_at
  before update on public.farms
  for each row execute function public.set_updated_at();

alter table public.farmer_profiles enable row level security;
alter table public.farms enable row level security;
alter table public.farm_crops enable row level security;

revoke all on public.farmer_profiles, public.farms, public.farm_crops from public, anon;
grant select, insert, update, delete on public.farmer_profiles, public.farms, public.farm_crops to authenticated;

drop policy if exists "farmers read their profile" on public.farmer_profiles;
drop policy if exists "farmers create their profile" on public.farmer_profiles;
drop policy if exists "farmers update their profile" on public.farmer_profiles;
drop policy if exists "farmers delete their profile" on public.farmer_profiles;
create policy "farmers read their profile"
  on public.farmer_profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "farmers create their profile"
  on public.farmer_profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "farmers update their profile"
  on public.farmer_profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
create policy "farmers delete their profile"
  on public.farmer_profiles for delete to authenticated
  using (id = (select auth.uid()));

drop policy if exists "farmers read their farms" on public.farms;
drop policy if exists "farmers create their farms" on public.farms;
drop policy if exists "farmers update their farms" on public.farms;
drop policy if exists "farmers delete their farms" on public.farms;
create policy "farmers read their farms"
  on public.farms for select to authenticated
  using (user_id = (select auth.uid()));
create policy "farmers create their farms"
  on public.farms for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "farmers update their farms"
  on public.farms for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "farmers delete their farms"
  on public.farms for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "farmers read crops from their farms" on public.farm_crops;
drop policy if exists "farmers add crops to their farms" on public.farm_crops;
drop policy if exists "farmers update crops on their farms" on public.farm_crops;
drop policy if exists "farmers delete crops from their farms" on public.farm_crops;
create policy "farmers read crops from their farms"
  on public.farm_crops for select to authenticated
  using (exists (
    select 1 from public.farms
    where farms.id = farm_crops.farm_id
      and farms.user_id = (select auth.uid())
  ));
create policy "farmers add crops to their farms"
  on public.farm_crops for insert to authenticated
  with check (exists (
    select 1 from public.farms
    where farms.id = farm_crops.farm_id
      and farms.user_id = (select auth.uid())
  ));
create policy "farmers update crops on their farms"
  on public.farm_crops for update to authenticated
  using (exists (
    select 1 from public.farms
    where farms.id = farm_crops.farm_id
      and farms.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.farms
    where farms.id = farm_crops.farm_id
      and farms.user_id = (select auth.uid())
  ));
create policy "farmers delete crops from their farms"
  on public.farm_crops for delete to authenticated
  using (exists (
    select 1 from public.farms
    where farms.id = farm_crops.farm_id
      and farms.user_id = (select auth.uid())
  ));
