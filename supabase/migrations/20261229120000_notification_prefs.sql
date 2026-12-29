-- Notification settings: what each person wants on their phone.
--
--   * One row per person, created on first save. No row means everything on.
--   * Muting only stops push. Messages, badges and booking states are
--     unchanged.
--   * Checked in one place: a trigger drops a queued notification the
--     recipient has muted, before it is stored.
--   * Announcements now have their own type ('announcement'), so they can be
--     muted separately from group chat messages.

create table public.notification_prefs (
  profile_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  trip_updates boolean not null default true,
  payment_reminders boolean not null default true,
  announcements boolean not null default true,
  group_messages boolean not null default true,
  private_messages boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;

create policy "notification_prefs: own row" on public.notification_prefs for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
grant select, insert, update on public.notification_prefs to authenticated;

create trigger notification_prefs_updated_at before update on public.notification_prefs
  for each row execute function public.set_updated_at();

-- Which setting covers a notification type. Unknown types are always sent.
create function public.push_allowed(p_recipient uuid, p_type text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when p_type in ('join_request', 'rider_paid', 'seat_cancelled', 'request_approved', 'request_declined',
                      'waitlisted', 'booking_confirmed', 'trip_cancelled', 'refund') then p.trip_updates
      when p_type = 'payment_reminder' then p.payment_reminders
      when p_type = 'announcement' then p.announcements
      when p_type = 'group_message' then p.group_messages
      when p_type in ('direct_message', 'chat_request', 'chat_accepted') then p.private_messages
      else true
    end
    from public.notification_prefs p
    where p.profile_id = p_recipient
  ), true);
$$;
revoke execute on function public.push_allowed(uuid, text) from public, anon, authenticated;

create function public.notifications_respect_prefs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.push_allowed(new.recipient_id, new.type) then
    return null;
  end if;
  return new;
end;
$$;
create trigger notifications_respect_prefs before insert on public.notifications
  for each row execute function public.notifications_respect_prefs();

-- Group chat: announcements get their own type.
create or replace function public.notify_group_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_trip public.trips;
  v_sender text;
begin
  select * into v_trip from public.trips where id = new.trip_id;
  select name into v_sender from public.profiles where id = new.sender_id;
  insert into public.notifications (recipient_id, type, title, body, data, collapse_key)
  select m.id,
         case when new.kind = 'announcement' then 'announcement' else 'group_message' end,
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
