-- Explicit deny policy documents that API clients must use the narrow quota RPC;
-- the SECURITY DEFINER function validates auth.uid() and updates that user's row only.
create policy "agent quota state is not directly accessible"
  on public.agent_request_limits for all to public
  using (false)
  with check (false);

comment on function public.consume_agent_request() is
  'Intentional per-user SECURITY DEFINER RPC: requires auth.uid(), uses a fixed operation and empty search_path, and updates only that user quota row. Direct table access is revoked and denied by RLS.';
