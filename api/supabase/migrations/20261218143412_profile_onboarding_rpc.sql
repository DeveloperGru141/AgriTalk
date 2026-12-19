-- Keep profile, primary farm, and crop selection changes atomic per request.
create or replace function public.save_farmer_onboarding(
  p_preferred_language text,
  p_selected_crops text[],
  p_farm_state text default null,
  p_farm_lga text default null
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  farmer_id uuid := auth.uid();
  primary_farm_id uuid;
begin
  if farmer_id is null then
    raise exception 'authenticated farmer required' using errcode = '42501';
  end if;
  if p_preferred_language not in ('pidgin', 'english') then
    raise exception 'unsupported preferred language' using errcode = '22023';
  end if;
  if p_selected_crops is null
    or cardinality(p_selected_crops) > 6
    or cardinality(p_selected_crops) <> cardinality(array(select distinct unnest(p_selected_crops)))
    or not p_selected_crops <@ array['maize','cassava','tomato','rice','yam','pepper']::text[] then
    raise exception 'invalid crop selection' using errcode = '22023';
  end if;

  insert into public.farmer_profiles (id, preferred_language)
  values (farmer_id, p_preferred_language)
  on conflict (id) do update
    set preferred_language = excluded.preferred_language;

  insert into public.farms (user_id, is_primary, state, lga)
  values (farmer_id, true, nullif(pg_catalog.btrim(p_farm_state), ''), nullif(pg_catalog.btrim(p_farm_lga), ''))
  on conflict (user_id) where is_primary do update
    set state = excluded.state,
        lga = excluded.lga
  returning id into primary_farm_id;

  delete from public.farm_crops where farm_id = primary_farm_id;
  if cardinality(p_selected_crops) > 0 then
    insert into public.farm_crops (farm_id, crop)
    select primary_farm_id, selected.crop_value from pg_catalog.unnest(p_selected_crops) as selected(crop_value);
  end if;

  return public.get_farmer_profile();
end;
$$;

create or replace function public.get_farmer_profile()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'preferredLanguage', profile.preferred_language,
    'crops', coalesce((
      select pg_catalog.jsonb_agg(farm_crop.crop order by farm_crop.crop)
      from public.farms farm
      join public.farm_crops farm_crop on farm_crop.farm_id = farm.id
      where farm.user_id = profile.id and farm.is_primary
    ), '[]'::jsonb),
    'state', farm.state,
    'lga', farm.lga,
    'updatedAt', profile.updated_at
  ))
  from public.farmer_profiles profile
  left join public.farms farm on farm.user_id = profile.id and farm.is_primary
  where profile.id = auth.uid();
$$;

revoke all on function public.save_farmer_onboarding(text, text[], text, text) from public, anon;
revoke all on function public.get_farmer_profile() from public, anon;
grant execute on function public.save_farmer_onboarding(text, text[], text, text) to authenticated;
grant execute on function public.get_farmer_profile() to authenticated;
comment on function public.save_farmer_onboarding(text, text[], text, text) is 'Atomically saves authenticated farmer profile, primary farm, and selected crops.';
