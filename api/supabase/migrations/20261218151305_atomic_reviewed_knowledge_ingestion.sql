-- Persist a reviewed source and all of its chunks atomically through a service-role-only RPC.
alter table public.knowledge_sources
  add column if not exists document_sha256 char(64)
  check (document_sha256 is null or document_sha256 ~ '^[a-f0-9]{64}$');

create or replace function public.ingest_reviewed_knowledge_source(
  p_source jsonb,
  p_document_sha256 text,
  p_chunks jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source_id uuid;
  existing_hash char(64);
  inserted_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if pg_catalog.jsonb_typeof(p_source) <> 'object'
     or pg_catalog.jsonb_typeof(p_chunks) <> 'array'
     or pg_catalog.jsonb_array_length(p_chunks) < 1
     or pg_catalog.jsonb_array_length(p_chunks) > 1000
     or p_document_sha256 !~ '^[a-f0-9]{64}$'
     or p_source->>'reviewStatus' <> 'approved'
     or p_source->>'reuseStatus' not in ('open', 'permission_granted')
     or pg_catalog.nullif(pg_catalog.btrim(p_source->>'reviewedBy'), '') is null
     or pg_catalog.nullif(pg_catalog.btrim(p_source->>'reviewedAt'), '') is null then
    raise exception 'invalid or unapproved knowledge payload' using errcode = '22023';
  end if;

  v_source_id := (p_source->>'id')::uuid;
  select document_sha256 into existing_hash
    from public.knowledge_sources where id = v_source_id for update;
  if existing_hash = p_document_sha256 then
    return pg_catalog.jsonb_build_object('inserted', false, 'chunkCount',
      (select pg_catalog.count(*) from public.knowledge_chunks where knowledge_chunks.source_id = v_source_id));
  end if;

  insert into public.knowledge_sources (
    id, title, publisher, canonical_url, published_at, retrieved_at, crops, conditions, regions,
    reuse_status, review_status, reviewed_by, reviewed_at, document_sha256
  ) values (
    v_source_id,
    p_source->>'title', p_source->>'publisher', p_source->>'canonicalUrl',
    (p_source->>'publishedAt')::date, (p_source->>'retrievedAt')::timestamptz,
    array(select pg_catalog.jsonb_array_elements_text(p_source->'crops')),
    array(select pg_catalog.jsonb_array_elements_text(p_source->'conditions')),
    array(select pg_catalog.jsonb_array_elements_text(p_source->'regions')),
    p_source->>'reuseStatus', p_source->>'reviewStatus', p_source->>'reviewedBy',
    (p_source->>'reviewedAt')::timestamptz, p_document_sha256
  )
  on conflict (id) do update set
    title = excluded.title, publisher = excluded.publisher, canonical_url = excluded.canonical_url,
    published_at = excluded.published_at, retrieved_at = excluded.retrieved_at, crops = excluded.crops,
    conditions = excluded.conditions, regions = excluded.regions, reuse_status = excluded.reuse_status,
    review_status = excluded.review_status, reviewed_by = excluded.reviewed_by,
    reviewed_at = excluded.reviewed_at, document_sha256 = excluded.document_sha256;

  delete from public.knowledge_chunks where knowledge_chunks.source_id = v_source_id;
  insert into public.knowledge_chunks (id, source_id, text, section, page, crops, conditions, regions)
  select
    (chunk->>'id')::uuid,
    v_source_id,
    chunk->>'text',
    chunk->>'section',
    (chunk->>'page')::integer,
    array(select pg_catalog.jsonb_array_elements_text(chunk->'crops')),
    array(select pg_catalog.jsonb_array_elements_text(chunk->'conditions')),
    array(select pg_catalog.jsonb_array_elements_text(chunk->'regions'))
  from pg_catalog.jsonb_array_elements(p_chunks) as items(chunk)
  where (chunk->>'sourceId')::uuid = v_source_id;
  get diagnostics inserted_count = row_count;
  if inserted_count <> pg_catalog.jsonb_array_length(p_chunks) then
    raise exception 'chunk source mismatch' using errcode = '22023';
  end if;

  return pg_catalog.jsonb_build_object('inserted', true, 'chunkCount', inserted_count);
end;
$$;

revoke all on function public.ingest_reviewed_knowledge_source(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_reviewed_knowledge_source(jsonb, text, jsonb) to service_role;
comment on function public.ingest_reviewed_knowledge_source(jsonb, text, jsonb) is
  'Atomically replaces an approved, reuse-cleared knowledge source and its chunks. Service-role only.';
