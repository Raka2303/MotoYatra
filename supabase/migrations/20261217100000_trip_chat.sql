-- Trip chat: announcements ("message all riders") and read markers for unread
-- badges.
--
-- Who sees what:
--   * Organiser and paid riders: the whole chat, and they can post in it.
--   * Approved riders still inside their payment window: announcements only,
--     so the organiser can reach them before they pay.
--   * Only the organiser can post an announcement.

create type public.message_kind as enum ('chat', 'announcement');
alter table public.messages add column kind public.message_kind not null default 'chat';

-- True for a rider whose approval still holds a seat but who hasn't paid yet.
create function public.is_approved_rider_for_trip(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.registrations r
    where r.trip_id = p_trip_id
      and r.rider_id = (select auth.uid())
      and r.status = 'approved'
      and public.holds_seat(r)
  );
$$;

grant insert (trip_id, body, kind) on public.messages to authenticated;

drop policy "messages: members read" on public.messages;
create policy "messages: members read" on public.messages for select to authenticated
  using (
    public.is_trip_organiser(trip_id)
    or public.has_paid_for_trip(trip_id)
    or (kind = 'announcement' and public.is_approved_rider_for_trip(trip_id))
  );

drop policy "messages: members post" on public.messages;
create policy "messages: members post" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (
      public.is_trip_organiser(trip_id)
      or (kind = 'chat' and public.has_paid_for_trip(trip_id))
    )
  );

-- Read markers: when each member last opened a trip's chat.
create table public.chat_reads (
  trip_id uuid not null references public.trips (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (trip_id, profile_id)
);
alter table public.chat_reads enable row level security;
revoke all on public.chat_reads from anon, authenticated;
grant select on public.chat_reads to authenticated;
create policy "chat_reads: read own" on public.chat_reads for select to authenticated
  using (profile_id = (select auth.uid()));

-- Marks a trip's chat as read up to now. Members only.
create function public.mark_chat_read(p_trip_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_trip_organiser(p_trip_id) or public.has_paid_for_trip(p_trip_id)
          or public.is_approved_rider_for_trip(p_trip_id)) then
    raise exception 'not_a_member' using errcode = 'insufficient_privilege';
  end if;
  insert into public.chat_reads (trip_id, profile_id, last_read_at)
    values (p_trip_id, (select auth.uid()), now())
  on conflict (trip_id, profile_id) do update set last_read_at = excluded.last_read_at;
end;
$$;
revoke execute on function public.mark_chat_read(uuid) from public, anon;
grant execute on function public.mark_chat_read(uuid) to authenticated;

-- Unread messages from other people, per trip. Runs as the caller, so the
-- message read rules decide what counts.
create function public.chat_unread_counts()
returns table (trip_id uuid, unread integer)
language sql stable security invoker set search_path = '' as $$
  select m.trip_id, count(*)::integer
  from public.messages m
  left join public.chat_reads r on r.trip_id = m.trip_id and r.profile_id = (select auth.uid())
  where m.sender_id <> (select auth.uid())
    and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)
  group by m.trip_id;
$$;
revoke execute on function public.chat_unread_counts() from public, anon;
grant execute on function public.chat_unread_counts() to authenticated;

-- Live updates: messages is already in the supabase_realtime publication (core
-- schema), and Realtime applies the read rules above to each subscriber.
