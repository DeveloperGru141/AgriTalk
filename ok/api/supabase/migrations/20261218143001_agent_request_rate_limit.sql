-- One atomic per-user fixed-window gate for paid/model-backed agent requests.
create table if not exists public.agent_request_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.agent_request_limits enable row level security;
revoke all on public.agent_request_limits from public, anon, authenticated, service_role;

create or replace function public.consume_agent_request()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_window timestamptz := date_trunc('minute', now());
  next_count integer;
begin
  if current_user_id is null then
    return false;
  end if;

  insert into public.agent_request_limits (user_id, window_started_at, request_count)
  values (current_user_id, current_window, 1)
  on conflict (user_id) do update
    set window_started_at = excluded.window_started_at,
        request_count = case
          when public.agent_request_limits.window_started_at = excluded.window_started_at
            then public.agent_request_limits.request_count + 1
          else 1
        end
  returning request_count into next_count;

  return next_count <= 10;
end;
$$;

revoke all on function public.consume_agent_request() from public, anon;
grant execute on function public.consume_agent_request() to authenticated;
comment on function public.consume_agent_request() is 'Atomically allows at most 10 agent requests per authenticated farmer per UTC minute.';
