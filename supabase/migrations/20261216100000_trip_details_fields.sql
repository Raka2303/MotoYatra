-- Public trip page fields (see the Trip details mockup). These are visible to
-- everyone browsing. The exact meeting point, contacts and full itinerary stay
-- in trip_private_details, for paid riders only.

alter table public.trips
  add column distance_km integer check (distance_km is null or distance_km between 1 and 20000),
  add column inclusions text[] not null default '{}',
  -- Day-by-day outline: [{"day": "D1", "title": "...", "note": "..."}]
  add column itinerary_outline jsonb not null default '[]'
    check (jsonb_typeof(itinerary_outline) = 'array');
