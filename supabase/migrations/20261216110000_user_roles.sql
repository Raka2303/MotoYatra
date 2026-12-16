-- Rider and organiser modes, and the trip fields the organiser screens need
-- (see the organiser mockups).

-- 1. Mode. Each account picks rider or organiser at sign-up and can switch
--    from its profile. The app opens the rider or organiser screens to match.
--    Organiser powers still come from the organisers row and its KYC status,
--    not from this column, so switching mode grants nothing by itself.
create type public.user_role as enum ('rider', 'organiser');

alter table public.profiles
  add column role public.user_role not null default 'rider';

revoke update on public.profiles from authenticated;
grant update (
  name, phone, city, bike_make, bike_model, bike_cc,
  emergency_contact_name, emergency_contact_phone, role
) on public.profiles to authenticated;

-- Only an account in organiser mode can register as an organiser.
drop policy "organisers: insert own" on public.organisers;
create policy "organisers: insert own" on public.organisers for insert to authenticated
  with check (
    profile_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'organiser'
    )
  );

-- 2. Trip fields from the Create trip mockup.
create type public.cancellation_policy as enum (
  'standard',  -- free until 30 days before, then 50%
  'flexible',  -- free until 15 days before
  'no_refunds'
);

alter table public.trips
  add column end_point text check (end_point is null or char_length(end_point) <= 80),
  -- Price of a rental bike on this trip; null means the organiser doesn't offer rentals.
  add column rental_price_paise integer check (rental_price_paise is null or rental_price_paise >= 0),
  add column cancellation_policy public.cancellation_policy not null default 'standard';

-- 3. Seats can't go below the riders already approved or paid.
create function public.check_seat_floor() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  booked integer;
begin
  select count(*) into booked from public.registrations r
  where r.trip_id = new.id and r.status in ('approved', 'paid');
  if new.seats < booked then
    raise exception 'Seats can''t go below the % riders already booked', booked
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger trips_seat_floor before update of seats on public.trips
  for each row when (new.seats < old.seats) execute function public.check_seat_floor();
