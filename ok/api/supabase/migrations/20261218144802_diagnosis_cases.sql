-- Persist investigation state and farmer/agent observations with per-farmer RLS.
create table if not exists public.diagnosis_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  crop text not null check (crop in ('cassava','maize','tomato','pepper')),
  preferred_language text not null check (preferred_language in ('pidgin','english')),
  status text not null check (status in ('investigating','needs_more_information','assessment_ready','escalated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.diagnosis_observations (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.diagnosis_cases(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  speaker text not null check (speaker in ('farmer','agent')),
  content text not null check (char_length(content) between 1 and 4000),
  citations jsonb not null default '[]'::jsonb check (jsonb_typeof(citations) = 'array' and jsonb_array_length(citations) <= 8),
  created_at timestamptz not null default now()
);

create index if not exists diagnosis_cases_user_updated_idx
  on public.diagnosis_cases (user_id, updated_at desc);
create index if not exists diagnosis_observations_case_created_idx
  on public.diagnosis_observations (case_id, created_at);

create trigger diagnosis_cases_set_updated_at
  before update on public.diagnosis_cases
  for each row execute function public.set_updated_at();

alter table public.diagnosis_cases enable row level security;
alter table public.diagnosis_observations enable row level security;
revoke all on public.diagnosis_cases, public.diagnosis_observations from public, anon;
grant select on public.diagnosis_cases, public.diagnosis_observations to authenticated;
grant insert, update on public.diagnosis_cases to authenticated;
grant insert on public.diagnosis_observations to authenticated;

drop policy if exists "farmers read their diagnosis cases" on public.diagnosis_cases;
create policy "farmers read their diagnosis cases"
  on public.diagnosis_cases for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "farmers create their diagnosis cases" on public.diagnosis_cases;
create policy "farmers create their diagnosis cases"
  on public.diagnosis_cases for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "farmers update their diagnosis cases" on public.diagnosis_cases;
create policy "farmers update their diagnosis cases"
  on public.diagnosis_cases for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "farmers read their diagnosis observations" on public.diagnosis_observations;
create policy "farmers read their diagnosis observations"
  on public.diagnosis_observations for select to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.diagnosis_cases case_record
    where case_record.id = diagnosis_observations.case_id
      and case_record.user_id = (select auth.uid())
  ));
drop policy if exists "farmers add observations to their diagnosis cases" on public.diagnosis_observations;
create policy "farmers add observations to their diagnosis cases"
  on public.diagnosis_observations for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.diagnosis_cases case_record
    where case_record.id = diagnosis_observations.case_id
      and case_record.user_id = (select auth.uid())
  ));

create or replace function public.append_diagnosis_turn(
  p_case_id uuid,
  p_crop text,
  p_preferred_language text,
  p_farmer_message text,
  p_status text,
  p_agent_message text,
  p_citations jsonb
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  farmer_id uuid := auth.uid();
  active_case_id uuid := p_case_id;
begin
  if farmer_id is null then raise exception 'authenticated farmer required' using errcode = '42501'; end if;
  if p_crop not in ('cassava','maize','tomato','pepper') then raise exception 'unsupported crop' using errcode = '22023'; end if;
  if p_preferred_language not in ('pidgin','english') then raise exception 'unsupported language' using errcode = '22023'; end if;
  if p_status not in ('needs_more_information','assessment_ready','escalated') then raise exception 'unsupported case status' using errcode = '22023'; end if;
  if p_farmer_message is null or char_length(p_farmer_message) not between 1 and 4000 then raise exception 'invalid farmer message' using errcode = '22023'; end if;
  if p_agent_message is null or char_length(p_agent_message) not between 1 and 1600 then raise exception 'invalid agent message' using errcode = '22023'; end if;
  if p_citations is null or jsonb_typeof(p_citations) <> 'array' or jsonb_array_length(p_citations) > 8 then raise exception 'invalid citations' using errcode = '22023'; end if;

  if active_case_id is null then
    insert into public.diagnosis_cases (user_id, crop, preferred_language, status)
    values (farmer_id, p_crop, p_preferred_language, p_status)
    returning id into active_case_id;
  else
    update public.diagnosis_cases
    set status = p_status, preferred_language = p_preferred_language
    where id = active_case_id and user_id = farmer_id and crop = p_crop;
    if not found then raise exception 'diagnosis case unavailable' using errcode = '42501'; end if;
  end if;

  insert into public.diagnosis_observations (case_id, user_id, speaker, content)
  values (active_case_id, farmer_id, 'farmer', p_farmer_message);
  insert into public.diagnosis_observations (case_id, user_id, speaker, content, citations)
  values (active_case_id, farmer_id, 'agent', p_agent_message, p_citations);

  return active_case_id;
end;
$$;

revoke all on function public.append_diagnosis_turn(uuid, text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.append_diagnosis_turn(uuid, text, text, text, text, text, jsonb) to authenticated;

comment on table public.diagnosis_cases is 'Farmer-owned investigation state; row access is restricted by auth.uid().';
comment on table public.diagnosis_observations is 'Farmer/agent case turns. Farmer messages are private personal data and require retention controls.';
