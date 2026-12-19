-- Farmer-controlled, explicit memory suggestions; nothing is personalized from pending/rejected rows.
create table if not exists public.farmer_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_case_id uuid references public.diagnosis_cases(id) on delete set null,
  category text not null check (category in (
    'communication_preference', 'farm_product', 'crop_variety', 'farm_constraint', 'advice_preference'
  )),
  content text not null check (char_length(content) between 2 and 300),
  content_sha256 char(64) not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (user_id, content_sha256),
  check ((status = 'confirmed') = (confirmed_at is not null))
);

create index if not exists farmer_memories_user_status_confirmed_idx
  on public.farmer_memories (user_id, status, confirmed_at desc);

alter table public.farmer_memories enable row level security;
revoke all on public.farmer_memories from public, anon;
grant select, insert, update, delete on public.farmer_memories to authenticated;

create policy "farmers read their memories"
  on public.farmer_memories for select to authenticated
  using (user_id = (select auth.uid()));
create policy "farmers create pending memories"
  on public.farmer_memories for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and confirmed_at is null
  );
create policy "farmers review pending memories"
  on public.farmer_memories for update to authenticated
  using (user_id = (select auth.uid()) and status = 'pending')
  with check (
    user_id = (select auth.uid())
    and status in ('confirmed', 'rejected')
    and ((status = 'confirmed') = (confirmed_at is not null))
  );
create policy "farmers delete their memories"
  on public.farmer_memories for delete to authenticated
  using (user_id = (select auth.uid()));

comment on table public.farmer_memories is 'Farmer-owned preference and farm-fact notes; only explicitly confirmed memories enter agent context.';
