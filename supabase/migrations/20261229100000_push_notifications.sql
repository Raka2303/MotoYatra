-- Push notifications.
--
--   * device_tokens: each phone's Firebase (FCM) token, written only through
--     register_device_token() / unregister_device_token(), so a phone that
--     changes hands moves to the new account.
--   * notifications: a queue. Triggers below add a row whenever something
--     happens that someone should hear about. The send-push Edge Function
--     claims rows, sends them through FCM and marks them sent.
--   * When pg_net is installed (it is on Supabase), every new row pings
--     send-push straight away. When pg_cron is installed, a job also pings it
--     every minute (a safety net) and queues "pay soon" reminders.
--
-- The app can't read or write either table directly.

create table public.device_tokens (
  token text primary key check (char_length(token) between 10 and 4096),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  updated_at timestamptz not null default now()
);
create index device_tokens_profile_idx on public.device_tokens (profile_id);
alter table public.device_tokens enable row level security;
revoke all on public.device_tokens from anon, authenticated;

create table public.notifications (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  -- What happened, e.g. 'join_request'. The app uses it to pick a screen.
  type text not null,
  title text not null,
  body text not null,
  -- String values only (FCM data payloads are strings): tripId, chatId, ...
  data jsonb not null default '{}',
  -- Notifications with the same key replace each other on the phone.
  collapse_key text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  error text
);
create index notifications_unsent_idx on public.notifications (id) where sent_at is null;
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;

-- Where send-push lives, so the database can ping it. Empty means "don't
-- ping" (rows still wait in the queue). Set per environment, see seed.sql.
create table public.push_settings (
  id boolean primary key default true check (id),
  function_url text
);
insert into public.push_settings (id) values (true);
alter table public.push_settings enable row level security;
revoke all on public.push_settings from anon, authenticated;

-- Pay-soon reminders are sent once per approval.
alter table public.registrations add column payment_reminder_sent_at timestamptz;

-- ---------------------------------------------------------------------------
-- Tokens
-- ---------------------------------------------------------------------------

create function public.register_device_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into public.device_tokens (token, profile_id, platform)
  values (p_token, (select auth.uid()), p_platform)
  on conflict (token) do update
    set profile_id = excluded.profile_id, platform = excluded.platform, updated_at = now();
end;
$$;
revoke execute on function public.register_device_token(text, text) from public, anon;
grant execute on function public.register_device_token(text, text) to authenticated;

create function public.unregister_device_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.device_tokens
  where token = p_token and profile_id = (select auth.uid());
$$;
revoke execute on function public.unregister_device_token(text) from public, anon;
grant execute on function public.unregister_device_token(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Queue
-- ---------------------------------------------------------------------------

-- Asks send-push to drain the queue. Never fails the caller's transaction.
create function public.ping_send_push() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
begin
  select function_url into v_url from public.push_settings;
  if coalesce(v_url, '') = '' or not exists (select 1 from pg_extension where extname = 'pg_net') then
    return;
  end if;
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, timeout_milliseconds := 5000)' using v_url;
exception when others then
  raise warning 'ping_send_push: %', sqlerrm;
end;
$$;
revoke execute on function public.ping_send_push() from public, anon, authenticated;

create function public.notifications_ping() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.ping_send_push();
  return null;
end;
$$;
create trigger notifications_ping after insert on public.notifications
  for each statement execute function public.notifications_ping();

create function public.queue_notification(
  p_recipient uuid, p_type text, p_title text, p_body text, p_data jsonb, p_collapse_key text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (recipient_id, type, title, body, data, collapse_key)
  values (p_recipient, p_type, p_title, left(p_body, 240), p_data, p_collapse_key);
$$;
revoke execute on function public.queue_notification(uuid, text, text, text, jsonb, text)
  from public, anon, authenticated;

-- send-push: take up to p_limit unsent rows (a claim lapses after 5 minutes,
-- so a crashed run is retried) with the recipient's tokens.
create function public.claim_notifications(p_limit integer default 100)
returns table (
  id bigint, recipient_id uuid, type text, title text, body text, data jsonb,
  collapse_key text, tokens text[]
)
language sql security definer set search_path = '' as $$
  with picked as (
    select n.id from public.notifications n
    where n.sent_at is null
      and (n.claimed_at is null or n.claimed_at < now() - interval '5 minutes')
      and n.created_at > now() - interval '1 day'
    order by n.id
    limit p_limit
    for update skip locked
  ), claimed as (
    update public.notifications n set claimed_at = now()
    from picked where n.id = picked.id
    returning n.*
  )
  select c.id, c.recipient_id, c.type, c.title, c.body, c.data, c.collapse_key,
         coalesce((select array_agg(d.token) from public.device_tokens d where d.profile_id = c.recipient_id),
                  '{}')
  from claimed c
  order by c.id;
$$;
revoke execute on function public.claim_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_notifications(integer) to service_role;
grant select, update on public.notifications to service_role;
grant select, delete on public.device_tokens to service_role;

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------

create function public.rupees(p_paise integer) returns text
language sql immutable set search_path = '' as $$
  select '₹' || case when p_paise % 100 = 0 then to_char(p_paise / 100, 'FM99,99,99,990')
                     else to_char(p_paise / 100.0, 'FM99,99,99,990.00') end;
$$;

-- Join requests, decisions, payments and seat cancellations.
create function public.notify_registration() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_trip public.trips;
  v_rider text;
  v_data jsonb;
begin
  if tg_op = 'UPDATE' and new.status = old.status then
    return null;
  end if;
  select * into v_trip from public.trips where id = new.trip_id;
  select name into v_rider from public.profiles where id = new.rider_id;
  v_data := jsonb_build_object('tripId', v_trip.id::text, 'tripTitle', v_trip.title);

  -- To the organiser
  if new.status = 'requested' then
    perform public.queue_notification(v_trip.organiser_id, 'join_request', 'New join request',
      coalesce(v_rider, 'A rider') || ' wants to join ' || v_trip.title, v_data, 'requests:' || v_trip.id);
  elsif new.status = 'paid' then
    perform public.queue_notification(v_trip.organiser_id, 'rider_paid', 'Seat booked',
      coalesce(v_rider, 'A rider') || ' paid for ' || v_trip.title, v_data);
  elsif tg_op = 'UPDATE' and old.status = 'paid' and new.status in ('cancelled', 'refunded')
        and v_trip.status <> 'cancelled' then
    perform public.queue_notification(v_trip.organiser_id, 'seat_cancelled', 'Seat cancelled',
      coalesce(v_rider, 'A rider') || ' cancelled their seat on ' || v_trip.title, v_data);
  end if;

  -- To the rider (trip cancellations are sent from notify_trip_cancelled)
  if v_trip.status = 'cancelled' then
    return null;
  end if;
  if new.status = 'approved' then
    perform public.queue_notification(new.rider_id, 'request_approved', 'You''re in! Pay to confirm your seat',
      'Your request for ' || v_trip.title || ' was approved. Pay within 24 hours to keep your seat.',
      v_data, 'booking:' || v_trip.id);
  elsif new.status = 'rejected' then
    perform public.queue_notification(new.rider_id, 'request_declined', 'Request declined',
      'The organiser couldn''t take you on ' || v_trip.title || ' this time.', v_data, 'booking:' || v_trip.id);
  elsif new.status = 'waitlisted' then
    perform public.queue_notification(new.rider_id, 'waitlisted', 'You''re on the waitlist',
      v_trip.title || ' is full. We''ll let you know if a seat opens up.', v_data, 'booking:' || v_trip.id);
  elsif new.status = 'paid' then
    perform public.queue_notification(new.rider_id, 'booking_confirmed', 'Booking confirmed',
      'Your seat on ' || v_trip.title || ' is confirmed. See you on the road!', v_data, 'booking:' || v_trip.id);
  end if;
  return null;
end;
$$;
create trigger registrations_notify after insert or update of status on public.registrations
  for each row execute function public.notify_registration();

-- The organiser cancelled the trip: everyone who asked to join hears about it.
create function public.notify_trip_cancelled() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then
    return null;
  end if;
  insert into public.notifications (recipient_id, type, title, body, data, collapse_key)
  select r.rider_id, 'trip_cancelled', 'Trip cancelled',
         new.title || ' was cancelled by the organiser.'
           || case when r.status = 'paid' then ' You''ll get a full refund.' else '' end,
         jsonb_build_object('tripId', new.id::text, 'tripTitle', new.title),
         'booking:' || new.id
  from public.registrations r
  where r.trip_id = new.id and r.status in ('requested', 'approved', 'waitlisted', 'paid');
  return null;
end;
$$;
create trigger trips_notify_cancelled after update of status on public.trips
  for each row execute function public.notify_trip_cancelled();

create function public.notify_refund() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_rider uuid;
  v_trip public.trips;
begin
  if new.refund_amount_paise <= old.refund_amount_paise then
    return null;
  end if;
  select r.rider_id into v_rider from public.registrations r where r.id = new.registration_id;
  select t.* into v_trip from public.trips t
    join public.registrations r on r.trip_id = t.id where r.id = new.registration_id;
  perform public.queue_notification(v_rider, 'refund', 'Refund on its way',
    public.rupees(new.refund_amount_paise - old.refund_amount_paise) || ' for ' || v_trip.title
      || ' is being refunded. It usually reaches you in 5 to 7 working days.',
    jsonb_build_object('tripId', v_trip.id::text, 'tripTitle', v_trip.title));
  return null;
end;
$$;
create trigger payments_notify_refund after update of refund_amount_paise on public.payments
  for each row execute function public.notify_refund();

-- Group chat: the organiser and paid riders, except the sender.
create function public.notify_group_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_trip public.trips;
  v_sender text;
begin
  select * into v_trip from public.trips where id = new.trip_id;
  select name into v_sender from public.profiles where id = new.sender_id;
  insert into public.notifications (recipient_id, type, title, body, data, collapse_key)
  select m.id, 'group_message',
         case when new.kind = 'announcement' then 'Announcement · ' || v_trip.title else v_trip.title end,
         left(case when new.kind = 'announcement' then new.body
                   else coalesce(v_sender, 'Someone') || ': ' || new.body end, 240),
         jsonb_build_object('tripId', v_trip.id::text, 'tripTitle', v_trip.title),
         'trip:' || v_trip.id
  from (
    select v_trip.organiser_id as id
    union
    select r.rider_id from public.registrations r where r.trip_id = v_trip.id and r.status = 'paid'
  ) m
  where m.id <> new.sender_id;
  return null;
end;
$$;
create trigger messages_notify after insert on public.messages
  for each row execute function public.notify_group_message();

-- Private messages and chat requests, unless either person blocked the other.
create function public.notify_direct_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_chat public.direct_chats;
  v_to uuid;
  v_sender text;
  v_trip_title text;
begin
  select * into v_chat from public.direct_chats where id = new.chat_id;
  v_to := case when v_chat.member_a = new.sender_id then v_chat.member_b else v_chat.member_a end;
  if exists (select 1 from public.blocks b
             where (b.blocker_id = v_to and b.blocked_id = new.sender_id)
                or (b.blocker_id = new.sender_id and b.blocked_id = v_to)) then
    return null;
  end if;
  select name into v_sender from public.profiles where id = new.sender_id;
  select title into v_trip_title from public.trips where id = v_chat.trip_id;
  perform public.queue_notification(v_to,
    case when v_chat.status = 'pending' then 'chat_request' else 'direct_message' end,
    case when v_chat.status = 'pending' then 'Chat request from ' || coalesce(v_sender, 'a rider')
         else coalesce(v_sender, 'New message') end,
    new.body,
    jsonb_build_object('chatId', v_chat.id::text, 'name', coalesce(v_sender, ''),
                       'tripId', v_chat.trip_id::text, 'tripTitle', coalesce(v_trip_title, '')),
    'dm:' || v_chat.id);
  return null;
end;
$$;
create trigger direct_messages_notify after insert on public.direct_messages
  for each row execute function public.notify_direct_message();

create function public.notify_chat_accepted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_by uuid;
  v_name text;
  v_trip_title text;
begin
  if new.status <> 'accepted' or old.status = 'accepted' or new.requested_by is null then
    return null;
  end if;
  v_by := case when new.member_a = new.requested_by then new.member_b else new.member_a end;
  select name into v_name from public.profiles where id = v_by;
  select title into v_trip_title from public.trips where id = new.trip_id;
  perform public.queue_notification(new.requested_by, 'chat_accepted', 'Chat request accepted',
    coalesce(v_name, 'A rider') || ' accepted your chat request. Say hello!',
    jsonb_build_object('chatId', new.id::text, 'name', coalesce(v_name, ''),
                       'tripId', new.trip_id::text, 'tripTitle', coalesce(v_trip_title, '')),
    'dm:' || new.id);
  return null;
end;
$$;
create trigger direct_chats_notify_accepted after update of status on public.direct_chats
  for each row execute function public.notify_chat_accepted();

-- Approved riders with 3 hours or less left to pay, reminded once.
create function public.queue_payment_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  with due as (
    update public.registrations r
       set payment_reminder_sent_at = now()
      from public.trips t
     where t.id = r.trip_id
       and t.status = 'published'
       and r.status = 'approved'
       and r.payment_reminder_sent_at is null
       and r.payment_due_at > now()
       and r.payment_due_at <= now() + interval '3 hours'
    returning r.rider_id, t.id as trip_id, t.title, r.payment_due_at
  )
  insert into public.notifications (recipient_id, type, title, body, data, collapse_key)
  select d.rider_id, 'payment_reminder', 'Your seat is waiting',
         'Pay for ' || d.title || ' in the next '
           || greatest(1, ceil(extract(epoch from d.payment_due_at - now()) / 3600))::int
           || ' hour(s), or the seat goes to the next rider.',
         jsonb_build_object('tripId', d.trip_id::text, 'tripTitle', d.title),
         'booking:' || d.trip_id
  from due d;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.queue_payment_reminders() from public, anon, authenticated;

-- A new approval starts a new payment window, so it gets a new reminder.
create function public.reset_payment_reminder() returns trigger
language plpgsql as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    new.payment_reminder_sent_at := null;
  end if;
  return new;
end;
$$;
create trigger registrations_reset_reminder before update of status on public.registrations
  for each row execute function public.reset_payment_reminder();

-- Scheduled jobs, where pg_cron is available (Supabase has it).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('push-payment-reminders', '*/10 * * * *', 'select public.queue_payment_reminders()');
    perform cron.schedule('push-drain-queue', '* * * * *',
      'select public.ping_send_push() where exists (select 1 from public.notifications where sent_at is null and created_at > now() - interval ''1 day'')');
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end;
$$;
