-- Fields the Discover trip cards show (see the UI mockups).

create type public.trip_difficulty as enum ('easy', 'moderate', 'advanced');

alter table public.trips
  add column region text check (region is null or char_length(region) between 2 and 40),
  add column route_summary text check (route_summary is null or char_length(route_summary) <= 160),
  add column difficulty public.trip_difficulty not null default 'moderate';

create index trips_region_idx on public.trips (region);

-- Seats still open on a trip, as a computed column:
--   supabase.from('trips').select('*, seats_left')
-- Counts approved and paid riders without exposing who they are.
create function public.seats_left(t public.trips) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(t.seats - count(*)::integer, 0)
  from public.registrations r
  where r.trip_id = t.id and r.status in ('approved', 'paid');
$$;
revoke execute on function public.seats_left(public.trips) from public;
grant execute on function public.seats_left(public.trips) to anon, authenticated;
