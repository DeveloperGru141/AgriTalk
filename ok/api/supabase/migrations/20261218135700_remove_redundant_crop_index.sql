-- The unique index on (farm_id, crop) already supports farm_id lookups.
drop index if exists public.farm_crops_farm_id_idx;
