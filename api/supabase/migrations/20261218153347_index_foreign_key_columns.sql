-- Cover foreign keys used for owner filtering and parent-row deletion checks.
create index if not exists diagnosis_observations_user_id_idx
  on public.diagnosis_observations (user_id);

create index if not exists farmer_memories_source_case_id_idx
  on public.farmer_memories (source_case_id);
