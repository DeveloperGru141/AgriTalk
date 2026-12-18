-- Keep Supabase's automatic RLS DDL event trigger, but remove its RPC grant.
-- The event trigger remains installed as `ensure_rls`; only direct API calls
-- to this SECURITY DEFINER helper are revoked.
do $migration$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$migration$;
