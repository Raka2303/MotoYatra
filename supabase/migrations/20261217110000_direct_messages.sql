-- One-to-one chats inside a trip.
--
-- Who can message whom (checked again on every message, so it follows changes):
--   * The trip organiser and any rider who has asked to join that trip
--     (requested, approved, waitlisted or paid), in either direction.
--   * Two riders, only when both have paid for the same trip.
--   * Never when either person has blocked the other.
-- When that stops being true (a rider leaves, or someone blocks), the chat
-- stays readable for both people, but nobody can send new messages.

create table public.direct_chats (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  member_a uuid not null references public.profiles (id) on delete cascade,
  member_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  check (member_a < member_b),
  unique (trip_id, member_a, member_b)
);
create index direct_chats_member_b_idx on public.direct_chats (member_b);

create table public.direct_messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.direct_chats (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index direct_messages_chat_created_idx on public.direct_messages (chat_id, created_at);

create table public.direct_reads (
  chat_id uuid not null references public.direct_chats (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (chat_id, profile_id)
);

create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

-- Is this person on the trip in a way that allows private chats?
--   'organiser', 'paid', 'joining' (asked to join, not paid) or null.
create function public.trip_role(p_trip_id uuid, p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.trips t where t.id = p_trip_id and t.organiser_id = p_user)
      then 'organiser'
    when exists (select 1 from public.registrations r
                 where r.trip_id = p_trip_id and r.rider_id = p_user and r.status = 'paid')
      then 'paid'
    when exists (select 1 from public.registrations r
                 where r.trip_id = p_trip_id and r.rider_id = p_user
                   and r.status in ('requested', 'approved', 'waitlisted'))
      then 'joining'
  end;
$$;

create function public.is_blocked_between(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

create function public.can_direct_message(p_trip_id uuid, p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_a is not null and p_b is not null and p_a <> p_b
    and not public.is_blocked_between(p_a, p_b)
    and (
      (public.trip_role(p_trip_id, p_a) = 'organiser' and public.trip_role(p_trip_id, p_b) in ('paid', 'joining'))
      or (public.trip_role(p_trip_id, p_b) = 'organiser' and public.trip_role(p_trip_id, p_a) in ('paid', 'joining'))
      or (public.trip_role(p_trip_id, p_a) = 'paid' and public.trip_role(p_trip_id, p_b) = 'paid')
    );
$$;

create function public.is_direct_member(p_chat_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.direct_chats c
    where c.id = p_chat_id and (select auth.uid()) in (c.member_a, c.member_b)
  );
$$;

create function public.can_post_direct(p_chat_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.direct_chats c
    where c.id = p_chat_id
      and (select auth.uid()) in (c.member_a, c.member_b)
      and public.can_direct_message(c.trip_id, c.member_a, c.member_b)
  );
$$;

revoke execute on function public.trip_role(uuid, uuid), public.is_blocked_between(uuid, uuid),
  public.can_direct_message(uuid, uuid, uuid), public.is_direct_member(uuid), public.can_post_direct(uuid)
  from public, anon;
grant execute on function public.trip_role(uuid, uuid), public.is_blocked_between(uuid, uuid),
  public.can_direct_message(uuid, uuid, uuid), public.is_direct_member(uuid), public.can_post_direct(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.direct_chats enable row level security;
alter table public.direct_messages enable row level security;
alter table public.direct_reads enable row level security;
alter table public.blocks enable row level security;
revoke all on public.direct_chats, public.direct_messages, public.direct_reads, public.blocks
  from anon, authenticated;

-- Chats are created only through open_direct_chat().
grant select on public.direct_chats to authenticated;
create policy "direct_chats: members read" on public.direct_chats for select to authenticated
  using ((select auth.uid()) in (member_a, member_b));

grant select on public.direct_messages to authenticated;
grant insert (chat_id, body) on public.direct_messages to authenticated;
create policy "direct_messages: members read" on public.direct_messages for select to authenticated
  using (public.is_direct_member(chat_id));
create policy "direct_messages: members post while allowed" on public.direct_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.can_post_direct(chat_id));

grant select on public.direct_reads to authenticated;
create policy "direct_reads: read own" on public.direct_reads for select to authenticated
  using (profile_id = (select auth.uid()));

grant select, insert (blocked_id), delete on public.blocks to authenticated;
create policy "blocks: read own" on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy "blocks: add own" on public.blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));
create policy "blocks: remove own" on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------

-- Finds or starts the private chat with another person on a trip.
create function public.open_direct_chat(p_trip_id uuid, p_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_a uuid := least(v_me, p_other);
  v_b uuid := greatest(v_me, p_other);
  v_id uuid;
begin
  select id into v_id from public.direct_chats
    where trip_id = p_trip_id and member_a = v_a and member_b = v_b;
  if v_id is not null then
    return v_id;
  end if;
  if not public.can_direct_message(p_trip_id, v_me, p_other) then
    raise exception 'cannot_message' using errcode = 'insufficient_privilege';
  end if;
  insert into public.direct_chats (trip_id, member_a, member_b)
    values (p_trip_id, v_a, v_b)
  on conflict (trip_id, member_a, member_b) do update set trip_id = excluded.trip_id
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.open_direct_chat(uuid, uuid) from public, anon;
grant execute on function public.open_direct_chat(uuid, uuid) to authenticated;

create function public.mark_direct_read(p_chat_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_direct_member(p_chat_id) then
    raise exception 'not_a_member' using errcode = 'insufficient_privilege';
  end if;
  insert into public.direct_reads (chat_id, profile_id, last_read_at)
    values (p_chat_id, (select auth.uid()), now())
  on conflict (chat_id, profile_id) do update set last_read_at = excluded.last_read_at;
end;
$$;
revoke execute on function public.mark_direct_read(uuid) from public, anon;
grant execute on function public.mark_direct_read(uuid) to authenticated;

-- My private chats for the Messages inbox, newest first.
create function public.my_direct_chats()
returns table (
  chat_id uuid, trip_id uuid, trip_title text, other_id uuid, other_name text,
  last_body text, last_sender_id uuid, last_at timestamptz, unread integer, can_send boolean,
  blocked_by_me boolean
)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id)
  select c.id, c.trip_id, t.title,
         o.id, o.name,
         lm.body, lm.sender_id, coalesce(c.last_message_at, c.created_at),
         (select count(*)::integer from public.direct_messages m
           where m.chat_id = c.id and m.sender_id <> me.id
             and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)),
         public.can_direct_message(c.trip_id, c.member_a, c.member_b),
         exists (select 1 from public.blocks b where b.blocker_id = me.id and b.blocked_id = o.id)
  from me
  join public.direct_chats c on me.id in (c.member_a, c.member_b)
  join public.trips t on t.id = c.trip_id
  join public.profiles o on o.id = case when c.member_a = me.id then c.member_b else c.member_a end
  left join public.direct_reads r on r.chat_id = c.id and r.profile_id = me.id
  left join lateral (
    select m.body, m.sender_id from public.direct_messages m
    where m.chat_id = c.id order by m.created_at desc, m.id desc limit 1
  ) lm on true
  order by coalesce(c.last_message_at, c.created_at) desc;
$$;
revoke execute on function public.my_direct_chats() from public, anon;
grant execute on function public.my_direct_chats() to authenticated;

-- Keeps the inbox order up to date.
create function public.touch_direct_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.direct_chats set last_message_at = new.created_at where id = new.chat_id;
  return new;
end;
$$;
create trigger direct_messages_touch_chat after insert on public.direct_messages
  for each row execute function public.touch_direct_chat();

-- Live updates. Realtime applies the read rules above to each subscriber.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
end $$;
