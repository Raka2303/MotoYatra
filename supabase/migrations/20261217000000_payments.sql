-- Online payments (Razorpay). The app never writes payments or sets a
-- registration to paid: Edge Functions do, with the service role, after
-- checking Razorpay's signature.

-- 1. Approved riders get 24 hours to pay. After that the seat counts as free
--    again (lazily: nothing deletes the row, it just stops holding a seat).
alter table public.registrations
  add column payment_due_at timestamptz,
  add column waiver_accepted_at timestamptz;

alter table public.payments
  add column provider_refund_id text;

create function public.set_payment_due() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
    new.payment_due_at := now() + interval '24 hours';
  elsif new.status <> 'approved' then
    new.payment_due_at := null;
  end if;
  return new;
end;
$$;

create trigger registrations_payment_due before insert or update of status on public.registrations
  for each row execute function public.set_payment_due();

-- A registration holds a seat if it's paid, or approved and still inside its payment window.
create function public.holds_seat(r public.registrations) returns boolean
language sql stable set search_path = '' as $$
  select r.status = 'paid'
      or (r.status = 'approved' and (r.payment_due_at is null or r.payment_due_at > now()));
$$;

create or replace function public.taken_seats(p_trip_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.registrations r
  where r.trip_id = p_trip_id and public.holds_seat(r);
$$;

create or replace function public.seats_left(t public.trips) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(t.seats - count(*)::integer, 0)
  from public.registrations r
  where r.trip_id = t.id and public.holds_seat(r);
$$;

-- Riders whose payment window ran out can ask again.
create or replace function public.request_to_join(p_trip_id uuid) returns public.registrations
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
    where public.registrations.status in ('cancelled', 'rejected', 'refunded')
       or (public.registrations.status = 'approved' and public.registrations.payment_due_at <= now())
  returning * into v_reg;

  if v_reg.id is null then
    raise exception 'You have already asked to join this trip' using errcode = 'P0001';
  end if;
  return v_reg;
end;
$$;

-- 2. Refund rules, one per cancellation policy.
--    standard:   full refund 30+ days before the start, then 50%
--    flexible:   full refund 15+ days before the start, then nothing
--    no_refunds: nothing
--    The organiser cancelling the trip always refunds in full (see cancel-trip).
create function public.refund_for_policy(
  p_policy public.cancellation_policy, p_amount integer, p_start date, p_on date
) returns integer
language sql immutable set search_path = '' as $$
  select case
    when p_on > p_start then 0
    when p_policy = 'standard' then
      case when p_start - p_on >= 30 then p_amount else p_amount / 2 end
    when p_policy = 'flexible' then
      case when p_start - p_on >= 15 then p_amount else 0 end
    else 0
  end;
$$;

-- What a rider would get back if they cancelled their paid seat today.
create function public.refund_quote(p_registration_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select public.refund_for_policy(t.cancellation_policy, p.amount_paise, t.start_date,
                                  (now() at time zone 'Asia/Kolkata')::date)
  from public.registrations r
  join public.trips t on t.id = r.trip_id
  join public.payments p on p.registration_id = r.id and p.status = 'captured'
  where r.id = p_registration_id
    and r.status = 'paid'
    and (r.rider_id = (select auth.uid()) or (select auth.role()) = 'service_role');
$$;
revoke execute on function public.refund_quote(uuid) from public, anon;
grant execute on function public.refund_quote(uuid) to authenticated, service_role;

-- 3. Called by Edge Functions only (service role).

-- Marks a registration paid once Razorpay confirms the payment. Safe to call
-- twice (the app's confirm call and the webhook can both arrive).
create function public.mark_payment_captured(p_order_id text, p_payment_id text)
returns public.registrations
language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.payments;
  v_reg public.registrations;
  v_trip public.trips;
begin
  select * into v_pay from public.payments where provider_order_id = p_order_id for update;
  if not found then
    raise exception 'Unknown order %', p_order_id using errcode = 'P0002';
  end if;
  select * into v_reg from public.registrations where id = v_pay.registration_id for update;
  if v_reg.status = 'paid' then
    return v_reg;
  end if;
  select * into v_trip from public.trips where id = v_reg.trip_id for update;
  if v_reg.status <> 'approved'
     or (v_reg.payment_due_at <= now() and public.taken_seats(v_trip.id) >= v_trip.seats) then
    -- Paid too late or after cancelling: caller refunds in full.
    update public.payments set status = 'captured', provider_payment_id = p_payment_id
     where id = v_pay.id;
    raise exception 'seat_unavailable' using errcode = 'P0001';
  end if;

  update public.payments set status = 'captured', provider_payment_id = p_payment_id
   where id = v_pay.id;
  update public.registrations set status = 'paid', paid_at = now()
   where id = v_reg.id
  returning * into v_reg;
  return v_reg;
end;
$$;

-- Records a refund and frees the seat.
create function public.record_refund(p_payment_id uuid, p_refund_paise integer, p_refund_id text)
returns public.registrations
language plpgsql security definer set search_path = '' as $$
declare
  v_pay public.payments;
  v_reg public.registrations;
begin
  update public.payments
     set refund_amount_paise = p_refund_paise,
         provider_refund_id = p_refund_id,
         status = case when p_refund_paise >= amount_paise then 'refunded'::public.payment_status
                       when p_refund_paise > 0 then 'partially_refunded'::public.payment_status
                       else status end
   where id = p_payment_id
  returning * into v_pay;
  if not found then
    raise exception 'Unknown payment' using errcode = 'P0002';
  end if;
  update public.registrations
     set status = (case when p_refund_paise > 0 then 'refunded' else 'cancelled' end)::public.registration_status,
         decided_at = now()
   where id = v_pay.registration_id
  returning * into v_reg;
  return v_reg;
end;
$$;

revoke execute on function public.mark_payment_captured(text, text) from public, anon, authenticated;
revoke execute on function public.record_refund(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.mark_payment_captured(text, text) to service_role;
grant execute on function public.record_refund(uuid, integer, text) to service_role;
