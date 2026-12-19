-- Record source identity, reuse terms and management scope without approving any
-- existing source or changing the reviewed-only read policy.
alter table public.knowledge_sources
  add column if not exists author text check (author is null or char_length(author) between 2 and 300),
  add column if not exists license_name text check (license_name is null or char_length(license_name) between 2 and 200),
  add column if not exists license_url text check (license_url is null or license_url ~ '^https?://'),
  add column if not exists reuse_evidence text check (reuse_evidence is null or char_length(reuse_evidence) between 3 and 500),
  add column if not exists management_categories text[] not null default '{}';

update public.knowledge_sources set review_status = 'under_review' where review_status = 'pending_review';
update public.knowledge_sources set review_status = 'archived' where review_status = 'superseded';
alter table public.knowledge_sources alter column review_status set default 'discovered';
alter table public.knowledge_sources drop constraint if exists knowledge_sources_review_status_check;
alter table public.knowledge_sources add constraint knowledge_sources_review_status_check
  check (review_status in ('discovered','under_review','approved','rejected','archived'));
update public.knowledge_sources set review_status = 'under_review'
  where review_status = 'approved' and (license_name is null or reuse_evidence is null);
alter table public.knowledge_sources drop constraint if exists knowledge_sources_approval_provenance_check;
alter table public.knowledge_sources add constraint knowledge_sources_approval_provenance_check
  check (review_status <> 'approved' or (license_name is not null and reuse_evidence is not null));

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
     or pg_catalog.nullif(pg_catalog.btrim(p_source->>'licenseName'), '') is null
     or pg_catalog.nullif(pg_catalog.btrim(p_source->>'reuseEvidence'), '') is null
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
    id, title, publisher, author, canonical_url, published_at, retrieved_at, version,
    crops, conditions, regions, management_categories, license_name, license_url, reuse_evidence,
    reuse_status, review_status, reviewed_by, reviewed_at, document_sha256
  ) values (
    v_source_id,
    p_source->>'title', p_source->>'publisher', p_source->>'author', p_source->>'canonicalUrl',
    (p_source->>'publishedAt')::date, (p_source->>'retrievedAt')::timestamptz,
    coalesce(p_source->>'version', '1'),
    array(select pg_catalog.jsonb_array_elements_text(p_source->'crops')),
    array(select pg_catalog.jsonb_array_elements_text(p_source->'conditions')),
    array(select pg_catalog.jsonb_array_elements_text(p_source->'regions')),
    coalesce(array(select pg_catalog.jsonb_array_elements_text(p_source->'managementCategories')), '{}'),
    p_source->>'licenseName', p_source->>'licenseUrl', p_source->>'reuseEvidence',
    p_source->>'reuseStatus', p_source->>'reviewStatus', p_source->>'reviewedBy',
    (p_source->>'reviewedAt')::timestamptz, p_document_sha256
  )
  on conflict (id) do update set
    title = excluded.title, publisher = excluded.publisher, author = excluded.author,
    canonical_url = excluded.canonical_url, published_at = excluded.published_at,
    retrieved_at = excluded.retrieved_at, version = excluded.version, crops = excluded.crops,
    conditions = excluded.conditions, regions = excluded.regions,
    management_categories = excluded.management_categories, license_name = excluded.license_name,
    license_url = excluded.license_url, reuse_evidence = excluded.reuse_evidence, reuse_status = excluded.reuse_status,
    review_status = excluded.review_status, reviewed_by = excluded.reviewed_by,
    reviewed_at = excluded.reviewed_at, document_sha256 = excluded.document_sha256;

  delete from public.knowledge_chunks where knowledge_chunks.source_id = v_source_id;
  insert into public.knowledge_chunks (id, source_id, text, section, page, crops, conditions, regions)
  select
    (chunk->>'id')::uuid, v_source_id, chunk->>'text', chunk->>'section', (chunk->>'page')::integer,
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

create or replace function public.search_knowledge_chunks(
  search_text text,
  crop_filter text,
  region_filter text default null,
  result_limit integer default 5
)
returns table (chunk jsonb, source jsonb)
language sql
stable
security invoker
set search_path = ''
as $$
  with query as (
    select pg_catalog.plainto_tsquery('simple', pg_catalog.left(pg_catalog.btrim(search_text), 2000)) as terms
  )
  select
    pg_catalog.jsonb_build_object(
      'id', chunk.id, 'sourceId', chunk.source_id, 'text', chunk.text,
      'section', chunk.section, 'page', chunk.page, 'crops', chunk.crops,
      'conditions', chunk.conditions, 'regions', chunk.regions
    ),
    pg_catalog.jsonb_build_object(
      'id', source.id, 'title', source.title, 'publisher', source.publisher,
      'author', source.author, 'canonicalUrl', source.canonical_url,
      'publishedAt', source.published_at, 'retrievedAt', source.retrieved_at,
      'version', source.version, 'crops', source.crops, 'conditions', source.conditions,
      'regions', source.regions, 'managementCategories', source.management_categories,
      'licenseName', source.license_name, 'licenseUrl', source.license_url, 'reuseEvidence', source.reuse_evidence,
      'reuseStatus', source.reuse_status, 'reviewStatus', source.review_status,
      'reviewedBy', source.reviewed_by, 'reviewedAt', source.reviewed_at
    )
  from public.knowledge_chunks chunk
  join public.knowledge_sources source on source.id = chunk.source_id
  cross join query
  where pg_catalog.char_length(pg_catalog.btrim(search_text)) between 3 and 2000
    and result_limit between 1 and 8
    and chunk.search_document @@ query.terms
    and crop_filter = any(chunk.crops)
    and crop_filter = any(source.crops)
    and (region_filter is null or 'global' = any(chunk.regions)
      or exists (select 1 from pg_catalog.unnest(chunk.regions) region where pg_catalog.lower(region) = pg_catalog.lower(region_filter)))
    and (region_filter is null or 'global' = any(source.regions)
      or exists (select 1 from pg_catalog.unnest(source.regions) region where pg_catalog.lower(region) = pg_catalog.lower(region_filter)))
    and source.review_status = 'approved'
    and source.reuse_status in ('open', 'permission_granted')
  order by pg_catalog.ts_rank(chunk.search_document, query.terms) desc, chunk.id
  limit least(greatest(result_limit, 1), 8);
$$;

revoke all on function public.ingest_reviewed_knowledge_source(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_reviewed_knowledge_source(jsonb, text, jsonb) to service_role;
revoke all on function public.search_knowledge_chunks(text, text, text, integer) from public, anon;
grant execute on function public.search_knowledge_chunks(text, text, text, integer) to authenticated;
