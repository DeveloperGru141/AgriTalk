-- Farmer-authored follow-up observations attach to existing owner-scoped cases.
alter table public.diagnosis_observations
  add column if not exists observation_type text not null default 'general'
  check (observation_type in ('general','symptom_change','action_taken','no_action','request_help'));

create or replace function public.append_case_follow_up_observation(
  p_case_id uuid,
  p_observation_type text,
  p_content text
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  farmer_id uuid := auth.uid();
begin
  if farmer_id is null then
    raise exception 'authenticated farmer required' using errcode = '42501';
  end if;
  if p_observation_type not in ('symptom_change','action_taken','no_action','request_help') then
    raise exception 'unsupported follow-up observation type' using errcode = '22023';
  end if;
  if p_content is null or char_length(pg_catalog.btrim(p_content)) not between 1 and 4000 then
    raise exception 'invalid observation content' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.diagnosis_cases
    where id = p_case_id and user_id = farmer_id
  ) then
    raise exception 'diagnosis case unavailable' using errcode = '42501';
  end if;

  insert into public.diagnosis_observations (case_id, user_id, speaker, content, observation_type)
  values (p_case_id, farmer_id, 'farmer', pg_catalog.btrim(p_content), p_observation_type);
  update public.diagnosis_cases set updated_at = pg_catalog.now()
  where id = p_case_id and user_id = farmer_id;
  return p_case_id;
end;
$$;

revoke all on function public.append_case_follow_up_observation(uuid, text, text) from public, anon;
grant execute on function public.append_case_follow_up_observation(uuid, text, text) to authenticated;
