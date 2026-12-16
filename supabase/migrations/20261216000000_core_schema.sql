-- MotoYatra v1 core schema
-- Seven tables from the plan: profiles, organisers, trips, trip_private_details,
-- registrations, payments, messages.
--
-- Security rules enforced here (not in the app):
--   * Paid trip details and the trip chat are readable only by the organiser
--     and riders whose registration is 'paid'.
--   * A registration only becomes 'paid' from the payment webhook (service role).
--     The app has no write access to payments or to registration status.
--   * A trip can only be published by an organiser whose KYC is approved.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.kyc_status as enum ('pending', 'approved', 'rejected');
create type public.trip_status as enum ('draft', 'published', 'full', 'completed', 'cancelled');
create type public.registration_status as enum (
  'requested', 'approved', 'rejected', 'waitlisted', 'paid', 'cancelled', 'refunded'
);
create type public.payment_status as enum ('created', 'captured', 'failed', 'refunded', 'partially_refunded');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  phone text,
  city text,
  bike_make text,
  bike_model text,
  bike_cc integer check (bike_cc is null or bike_cc between 50 and 3000),
  emergency_contact_name text,
  emergency_contact_phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is
  'One row per user. A user is an organiser too when they have a row in organisers.';

create table public.organisers (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  kyc_status public.kyc_status not null default 'pending',
  payout_account_id text,          -- payment provider linked account (Razorpay Route)
  commission_rate numeric(5, 4) not null default 0.0500 check (commission_rate between 0 and 1),
  created_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  organiser_id uuid not null references public.organisers (profile_id) on delete restrict,
  title text not null check (char_length(title) between 3 and 120),
  start_date date not null,
  end_date date not null,
  start_city text not null,
  price_paise integer not null check (price_paise >= 0),
  seats integer not null check (seats between 1 and 500),
  min_cc integer check (min_cc is null or min_cc between 50 and 3000),
  status public.trip_status not null default 'draft',
  cover_url text,
  public_summary text,
  auto_approve boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index trips_status_start_idx on public.trips (status, start_date);
create index trips_organiser_idx on public.trips (organiser_id);

create table public.trip_private_details (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  itinerary text,
  meeting_point_name text,
  meeting_lat double precision check (meeting_lat is null or meeting_lat between -90 and 90),
  meeting_lng double precision check (meeting_lng is null or meeting_lng between -180 and 180),
  packing_list text,
  contact_info text,
  updated_at timestamptz not null default now()
);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  rider_id uuid not null references public.profiles (id) on delete cascade,
  status public.registration_status not null default 'requested',
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  paid_at timestamptz,
  unique (trip_id, rider_id)
);
create index registrations_rider_idx on public.registrations (rider_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.registrations (id) on delete restrict,
  provider text not null default 'razorpay',
  provider_order_id text not null unique,
  provider_payment_id text unique,
  amount_paise integer not null check (amount_paise >= 0),
  commission_paise integer not null default 0 check (commission_paise >= 0),
  status public.payment_status not null default 'created',
  refund_amount_paise integer not null default 0 check (refund_amount_paise >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_registration_idx on public.payments (registration_id);

create table public.messages (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_trip_created_idx on public.messages (trip_id, created_at);

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger trips_updated_at before update on public.trips
  for each row execute function public.set_updated_at();
create trigger trip_private_details_updated_at before update on public.trip_private_details
  for each row execute function public.set_updated_at();
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so policies don't recurse through RLS)
-- ---------------------------------------------------------------------------
create function public.is_trip_organiser(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip_id and t.organiser_id = (select auth.uid())
  );
$$;

create function public.has_paid_for_trip(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.registrations r
    where r.trip_id = p_trip_id
      and r.rider_id = (select auth.uid())
      and r.status = 'paid'
  );
$$;

create function public.is_approved_organiser() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organisers o
    where o.profile_id = (select auth.uid()) and o.kyc_status = 'approved'
  );
$$;

create function public.is_registered_rider_of_my_trip(p_rider_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.registrations r
    join public.trips t on t.id = r.trip_id
    where r.rider_id = p_rider_id and t.organiser_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.organisers enable row level security;
alter table public.trips enable row level security;
alter table public.trip_private_details enable row level security;
alter table public.registrations enable row level security;
alter table public.payments enable row level security;
alter table public.messages enable row level security;

-- Start from no table privileges for app users, then grant only what is needed.
revoke all on public.profiles, public.organisers, public.trips, public.trip_private_details,
  public.registrations, public.payments, public.messages from anon, authenticated;

-- profiles: you see and edit your own; organisers see riders who asked to join their trips.
grant select, insert, update on public.profiles to authenticated;
create policy "profiles: read own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles: organiser reads own riders" on public.profiles for select to authenticated
  using (public.is_registered_rider_of_my_trip(id));
create policy "profiles: insert own" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Public rider card (no phone or emergency contact) for chat and rosters.
create view public.public_profiles with (security_invoker = false) as
  select id, name, city, bike_make, bike_model, bike_cc from public.profiles;
revoke all on public.public_profiles from anon, authenticated;
grant select on public.public_profiles to authenticated;

-- organisers: anyone signed in can read; you can create your own row but not
-- set KYC status, payout account or commission (admin / service role only).
grant select on public.organisers to authenticated;
grant insert (profile_id, display_name) on public.organisers to authenticated;
grant update (display_name) on public.organisers to authenticated;
create policy "organisers: read" on public.organisers for select to authenticated using (true);
create policy "organisers: insert own" on public.organisers for insert to authenticated
  with check (profile_id = (select auth.uid()));
create policy "organisers: update own" on public.organisers for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

-- trips: listed trips are public (browse works before sign-in); drafts only to their organiser.
grant select on public.trips to anon, authenticated;
grant insert, update, delete on public.trips to authenticated;
create policy "trips: read listed" on public.trips for select to anon, authenticated
  using (status in ('published', 'full', 'completed'));
create policy "trips: organiser reads own" on public.trips for select to authenticated
  using (organiser_id = (select auth.uid()));
create policy "trips: organiser creates" on public.trips for insert to authenticated
  with check (
    organiser_id = (select auth.uid())
    and (status = 'draft' or public.is_approved_organiser())
  );
create policy "trips: organiser updates own" on public.trips for update to authenticated
  using (organiser_id = (select auth.uid()))
  with check (
    organiser_id = (select auth.uid())
    and (status = 'draft' or public.is_approved_organiser())
  );
create policy "trips: organiser deletes own draft" on public.trips for delete to authenticated
  using (organiser_id = (select auth.uid()) and status = 'draft');

-- trip_private_details: organiser and paid riders only.
grant select, insert, update on public.trip_private_details to authenticated;
create policy "private details: organiser or paid rider reads" on public.trip_private_details
  for select to authenticated
  using (public.is_trip_organiser(trip_id) or public.has_paid_for_trip(trip_id));
create policy "private details: organiser writes" on public.trip_private_details
  for insert to authenticated with check (public.is_trip_organiser(trip_id));
create policy "private details: organiser updates" on public.trip_private_details
  for update to authenticated
  using (public.is_trip_organiser(trip_id)) with check (public.is_trip_organiser(trip_id));

-- registrations: read-only to the app. Changes go through the functions below
-- (join, decide, cancel) or the payment webhook (service role).
grant select on public.registrations to authenticated;
create policy "registrations: rider reads own" on public.registrations for select to authenticated
  using (rider_id = (select auth.uid()));
create policy "registrations: organiser reads trip's" on public.registrations for select to authenticated
  using (public.is_trip_organiser(trip_id));

-- payments: read-only, and only to the rider who paid and the organiser.
grant select on public.payments to authenticated;
create policy "payments: rider or organiser reads" on public.payments for select to authenticated
  using (exists (
    select 1 from public.registrations r
    where r.id = registration_id
      and (r.rider_id = (select auth.uid()) or public.is_trip_organiser(r.trip_id))
  ));

-- messages: trip group chat for the organiser and paid riders.
grant select on public.messages to authenticated;
grant insert (trip_id, body) on public.messages to authenticated;
create policy "messages: members read" on public.messages for select to authenticated
  using (public.is_trip_organiser(trip_id) or public.has_paid_for_trip(trip_id));
create policy "messages: members post" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (public.is_trip_organiser(trip_id) or public.has_paid_for_trip(trip_id))
  );

-- ---------------------------------------------------------------------------
-- Registration workflow (called from the app with supabase.rpc)
-- ---------------------------------------------------------------------------
create function public.taken_seats(p_trip_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.registrations
  where trip_id = p_trip_id and status in ('approved', 'paid');
$$;
revoke execute on function public.taken_seats(uuid) from public, anon;
grant execute on function public.taken_seats(uuid) to authenticated;

create function public.request_to_join(p_trip_id uuid) returns public.registrations
language plpgsql security definer set search_path = '' as $$
declare
  v_trip public.trips;
  v_reg public.registrations;
  v_status public.registration_status := 'requested';
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  select * into v_trip from public.trips where id = p_trip_id for update;
  if not found or v_trip.status <> 'published' then
    raise exception 'This trip is not open for registration' using errcode = 'P0001';
  end if;
  if v_trip.organiser_id = (select auth.uid()) then
    raise exception 'You organise this trip' using errcode = 'P0001';
  end if;

  if v_trip.auto_approve then
    v_status := case when public.taken_seats(p_trip_id) < v_trip.seats
                     then 'approved' else 'waitlisted' end;
  end if;

  insert into public.registrations (trip_id, rider_id, status, decided_at)
  values (p_trip_id, (select auth.uid()), v_status,
          case when v_status = 'requested' then null else now() end)
  on conflict (trip_id, rider_id) do update
    set status = excluded.status, requested_at = now(), decided_at = excluded.decided_at
    where public.registrations.status in ('cancelled', 'rejected')
  returning * into v_reg;

  if v_reg.id is null then
    raise exception 'You have already asked to join this trip' using errcode = 'P0001';
  end if;
  return v_reg;
end;
$$;

create function public.respond_to_request(p_registration_id uuid, p_decision public.registration_status)
returns public.registrations
language plpgsql security definer set search_path = '' as $$
declare
  v_reg public.registrations;
  v_trip public.trips;
begin
  if p_decision not in ('approved', 'rejected', 'waitlisted') then
    raise exception 'Decision must be approved, rejected or waitlisted' using errcode = 'P0001';
  end if;

  select * into v_reg from public.registrations where id = p_registration_id for update;
  if not found or not public.is_trip_organiser(v_reg.trip_id) then
    raise exception 'Registration not found' using errcode = 'P0002';
  end if;
  if v_reg.status not in ('requested', 'waitlisted', 'approved') then
    raise exception 'This registration can no longer be changed' using errcode = 'P0001';
  end if;

  select * into v_trip from public.trips where id = v_reg.trip_id for update;
  if p_decision = 'approved' and v_reg.status <> 'approved'
     and public.taken_seats(v_trip.id) >= v_trip.seats then
    raise exception 'The trip is full' using errcode = 'P0001';
  end if;

  update public.registrations
     set status = p_decision, decided_at = now()
   where id = p_registration_id
  returning * into v_reg;
  return v_reg;
end;
$$;

-- A rider cancels before paying. Cancelling a paid seat (with refund) goes
-- through an Edge Function so the refund policy is applied server-side.
create function public.cancel_registration(p_registration_id uuid) returns public.registrations
language plpgsql security definer set search_path = '' as $$
declare
  v_reg public.registrations;
begin
  update public.registrations
     set status = 'cancelled', decided_at = now()
   where id = p_registration_id
     and rider_id = (select auth.uid())
     and status in ('requested', 'approved', 'waitlisted')
  returning * into v_reg;
  if v_reg.id is null then
    raise exception 'Nothing to cancel' using errcode = 'P0001';
  end if;
  return v_reg;
end;
$$;

revoke execute on function public.request_to_join(uuid) from public, anon;
revoke execute on function public.respond_to_request(uuid, public.registration_status) from public, anon;
revoke execute on function public.cancel_registration(uuid) from public, anon;
grant execute on function public.request_to_join(uuid) to authenticated;
grant execute on function public.respond_to_request(uuid, public.registration_status) to authenticated;
grant execute on function public.cancel_registration(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: trip chat
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
