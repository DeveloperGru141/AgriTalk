-- Align persisted investigation and knowledge metadata with the six-crop
-- farmer-facing registry. This does not enable image inference.
alter table public.knowledge_sources
  drop constraint if exists knowledge_sources_crops_check;
alter table public.knowledge_sources
  add constraint knowledge_sources_crops_check
  check (cardinality(crops) > 0 and crops <@ array['maize','cassava','tomato','rice','yam','pepper']::text[]);

alter table public.knowledge_chunks
  drop constraint if exists knowledge_chunks_crops_check;
alter table public.knowledge_chunks
  add constraint knowledge_chunks_crops_check
  check (cardinality(crops) > 0 and crops <@ array['maize','cassava','tomato','rice','yam','pepper']::text[]);

alter table public.diagnosis_cases
  drop constraint if exists diagnosis_cases_crop_check;
alter table public.diagnosis_cases
  add constraint diagnosis_cases_crop_check
  check (crop in ('maize','cassava','tomato','rice','yam','pepper'));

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
  if p_crop not in ('maize','cassava','tomato','rice','yam','pepper') then raise exception 'unsupported crop' using errcode = '22023'; end if;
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
