-- Reviewed, versioned source registry and lexical retrieval foundation.
-- Embedding columns are intentionally deferred until the embedding model and dimensions are selected.

create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 300),
  publisher text not null check (char_length(publisher) between 2 and 200),
  canonical_url text not null check (canonical_url ~ '^https?://'),
  published_at date,
  retrieved_at timestamptz not null default now(),
  crops text[] not null check (cardinality(crops) > 0 and crops <@ array['cassava','maize','tomato','pepper']::text[]),
  conditions text[] not null default '{}',
  regions text[] not null default '{}',
  reuse_status text not null check (reuse_status in ('open','permission_granted','unknown','restricted')),
  review_status text not null default 'pending_review' check (review_status in ('pending_review','approved','rejected','superseded')),
  reviewed_by text,
  reviewed_at timestamptz,
  version text not null default '1' check (char_length(version) between 1 and 80),
  created_at timestamptz not null default now(),
  check (review_status <> 'approved' or (reuse_status in ('open','permission_granted') and reviewed_by is not null and reviewed_at is not null))
);

create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.knowledge_sources(id) on delete cascade,
  text text not null check (char_length(text) between 20 and 12000),
  section text check (section is null or char_length(section) <= 300),
  page integer check (page is null or page > 0),
  crops text[] not null check (cardinality(crops) > 0 and crops <@ array['cassava','maize','tomato','pepper']::text[]),
  conditions text[] not null default '{}',
  regions text[] not null default '{}',
  search_document tsvector generated always as (to_tsvector('simple', coalesce(section, '') || ' ' || text)) stored,
  created_at timestamptz not null default now()
);

create index if not exists knowledge_sources_review_scope_idx
  on public.knowledge_sources (review_status, reuse_status);
create index if not exists knowledge_chunks_search_document_idx
  on public.knowledge_chunks using gin (search_document);
create index if not exists knowledge_chunks_source_id_idx
  on public.knowledge_chunks (source_id);

alter table public.knowledge_sources enable row level security;
alter table public.knowledge_chunks enable row level security;
revoke all on public.knowledge_sources, public.knowledge_chunks from public, anon;
grant select on public.knowledge_sources, public.knowledge_chunks to authenticated;
grant all on public.knowledge_sources, public.knowledge_chunks to service_role;

drop policy if exists "authenticated users read approved knowledge sources" on public.knowledge_sources;
create policy "authenticated users read approved knowledge sources"
  on public.knowledge_sources for select to authenticated
  using (review_status = 'approved' and reuse_status in ('open', 'permission_granted'));

drop policy if exists "authenticated users read chunks from approved sources" on public.knowledge_chunks;
create policy "authenticated users read chunks from approved sources"
  on public.knowledge_chunks for select to authenticated
  using (exists (
    select 1 from public.knowledge_sources source
    where source.id = knowledge_chunks.source_id
      and source.review_status = 'approved'
      and source.reuse_status in ('open', 'permission_granted')
  ));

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
      'id', chunk.id,
      'sourceId', chunk.source_id,
      'text', chunk.text,
      'section', chunk.section,
      'page', chunk.page,
      'crops', chunk.crops,
      'conditions', chunk.conditions,
      'regions', chunk.regions
    ),
    pg_catalog.jsonb_build_object(
      'id', source.id,
      'title', source.title,
      'publisher', source.publisher,
      'canonicalUrl', source.canonical_url,
      'publishedAt', source.published_at,
      'retrievedAt', source.retrieved_at,
      'crops', source.crops,
      'conditions', source.conditions,
      'regions', source.regions,
      'reuseStatus', source.reuse_status,
      'reviewStatus', source.review_status,
      'reviewedBy', source.reviewed_by,
      'reviewedAt', source.reviewed_at
    )
  from public.knowledge_chunks chunk
  join public.knowledge_sources source on source.id = chunk.source_id
  cross join query
  where pg_catalog.char_length(pg_catalog.btrim(search_text)) between 3 and 2000
    and result_limit between 1 and 8
    and chunk.search_document @@ query.terms
    and crop_filter = any(chunk.crops)
    and crop_filter = any(source.crops)
    and (
      region_filter is null
      or 'global' = any(chunk.regions)
      or exists (select 1 from pg_catalog.unnest(chunk.regions) region where pg_catalog.lower(region) = pg_catalog.lower(region_filter))
    )
    and (
      region_filter is null
      or 'global' = any(source.regions)
      or exists (select 1 from pg_catalog.unnest(source.regions) region where pg_catalog.lower(region) = pg_catalog.lower(region_filter))
    )
    and source.review_status = 'approved'
    and source.reuse_status in ('open', 'permission_granted')
  order by pg_catalog.ts_rank(chunk.search_document, query.terms) desc, chunk.id
  limit least(greatest(result_limit, 1), 8);
$$;

revoke all on function public.search_knowledge_chunks(text, text, text, integer) from public, anon;
grant execute on function public.search_knowledge_chunks(text, text, text, integer) to authenticated;

comment on table public.knowledge_sources is 'Reviewed agricultural evidence source registry; approved records require cleared reuse terms.';
comment on table public.knowledge_chunks is 'Page/section-level source passages. Only service-role ingestion may write; authenticated farmers can read only approved sources.';
