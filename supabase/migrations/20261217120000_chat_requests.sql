-- Message requests between riders, and the "Riders on this trip" list.
--
--   * A private chat between two riders (both must have paid for the trip)
--     starts as a request: the first message goes to the other rider, who
--     can accept or decline. Nobody can send more until it is accepted.
--   * Chats with the organiser skip the request and are open straight away.
--   * A declined request stays closed. The person who declined can still
--     accept later, or send their own request, which reopens it.
--   * Chats that already existed stay open.

alter table public.direct_chats
  add column status text not null default 'accepted'
    check (status in ('pending', 'accepted', 'declined')),
  add column requested_by uuid references public.profiles (id) on delete set null;

-- Only accepted chats take new messages. Pending first messages are written
-- by send_chat_request() below.
create or replace function public.can_post_direct(p_chat_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.direct_chats c
    where c.id = p_chat_id
      and c.status = 'accepted'
      and (select auth.uid()) in (c.member_a, c.member_b)
      and public.can_direct_message(c.trip_id, c.member_a, c.member_b)
  );
$$;

-- Two riders (neither is the organiser) need a request first.
create function public.needs_chat_request(p_trip_id uuid, p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.trip_role(p_trip_id, p_a), '') <> 'organiser'
     and coalesce(public.trip_role(p_trip_id, p_b), '') <> 'organiser';
$$;
revoke execute on function public.needs_chat_request(uuid, uuid, uuid) from public, anon;
grant execute on function public.needs_chat_request(uuid, uuid, uuid) to authenticated;

-- Finds the private chat with someone on a trip, or opens one with the
-- organiser. Between riders a new chat needs send_chat_request() instead.
create or replace function public.open_direct_chat(p_trip_id uuid, p_other uuid) returns uuid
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
  if public.needs_chat_request(p_trip_id, v_me, p_other) then
    raise exception 'needs_request' using errcode = 'insufficient_privilege';
  end if;
  insert into public.direct_chats (trip_id, member_a, member_b)
    values (p_trip_id, v_a, v_b)
  on conflict (trip_id, member_a, member_b) do update set trip_id = excluded.trip_id
  returning id into v_id;
  return v_id;
end;
$$;

-- Sends a message request to another rider on the trip. If they already
-- sent me one, this accepts theirs and sends my message as a reply.
create function public.send_chat_request(p_trip_id uuid, p_other uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_a uuid := least(v_me, p_other);
  v_b uuid := greatest(v_me, p_other);
  v_chat public.direct_chats%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'bad_body' using errcode = 'check_violation';
  end if;
  if not public.can_direct_message(p_trip_id, v_me, p_other) then
    raise exception 'cannot_message' using errcode = 'insufficient_privilege';
  end if;

  select * into v_chat from public.direct_chats
    where trip_id = p_trip_id and member_a = v_a and member_b = v_b
    for update;

  if v_chat.id is null then
    insert into public.direct_chats (trip_id, member_a, member_b, status, requested_by)
      values (p_trip_id, v_a, v_b,
              case when public.needs_chat_request(p_trip_id, v_me, p_other) then 'pending' else 'accepted' end,
              v_me)
      returning * into v_chat;
  elsif v_chat.status = 'accepted' then
    null; -- already chatting: just send
  elsif v_chat.requested_by = v_me then
    raise exception 'already_requested' using errcode = 'insufficient_privilege';
  elsif v_chat.status = 'pending' then
    update public.direct_chats set status = 'accepted' where id = v_chat.id;
  else -- they asked, I declined, now I'm asking: reopen as my request
    update public.direct_chats set status = 'pending', requested_by = v_me where id = v_chat.id;
  end if;

  insert into public.direct_messages (chat_id, sender_id, body) values (v_chat.id, v_me, v_body);
  return v_chat.id;
end;
$$;
revoke execute on function public.send_chat_request(uuid, uuid, text) from public, anon;
grant execute on function public.send_chat_request(uuid, uuid, text) to authenticated;

-- The person who received a request accepts or declines it. A declined
-- request can still be accepted later.
create function public.respond_chat_request(p_chat_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
begin
  update public.direct_chats
    set status = case when p_accept then 'accepted' else 'declined' end
  where id = p_chat_id
    and v_me in (member_a, member_b)
    and requested_by is distinct from v_me
    and status in ('pending', 'declined');
  if not found then
    raise exception 'no_request' using errcode = 'insufficient_privilege';
  end if;
end;
$$;
revoke execute on function public.respond_chat_request(uuid, boolean) from public, anon;
grant execute on function public.respond_chat_request(uuid, boolean) to authenticated;

-- My private chats for the Messages inbox, now with the request state.
--   request: 'none' (open chat), 'sent' (I'm waiting, also after a decline,
--   so nobody is told they were turned down), 'received', 'declined' (I declined).
drop function public.my_direct_chats();
create function public.my_direct_chats()
returns table (
  chat_id uuid, trip_id uuid, trip_title text, other_id uuid, other_name text,
  last_body text, last_sender_id uuid, last_at timestamptz, unread integer, can_send boolean,
  blocked_by_me boolean, request text
)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id)
  select c.id, c.trip_id, t.title,
         o.id, o.name,
         lm.body, lm.sender_id, coalesce(c.last_message_at, c.created_at),
         (select count(*)::integer from public.direct_messages m
           where m.chat_id = c.id and m.sender_id <> me.id
             and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)),
         c.status = 'accepted' and public.can_direct_message(c.trip_id, c.member_a, c.member_b),
         exists (select 1 from public.blocks b where b.blocker_id = me.id and b.blocked_id = o.id),
         case
           when c.status = 'accepted' then 'none'
           when c.requested_by = me.id then 'sent'
           when c.status = 'pending' then 'received'
           else 'declined'
         end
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

-- "Riders on this trip": the other riders who are going (approved or paid),
-- for a rider who is going too. Shows only first name, city and bike.
--   state: 'chat', 'sent', 'received', 'none' (can send a request),
--   'locked' (one of us hasn't paid), 'blocked' (I blocked them).
create function public.trip_riders(p_trip_id uuid)
returns table (
  rider_id uuid, first_name text, city text, bike text, paid boolean,
  chat_id uuid, state text, request_body text, request_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  with me as (
    select (select auth.uid()) as id,
           public.trip_role(p_trip_id, (select auth.uid())) = 'paid' as paid
  )
  select p.id,
         split_part(btrim(p.name), ' ', 1),
         p.city,
         nullif(btrim(concat_ws(' ', p.bike_make, p.bike_model)), ''),
         r.status = 'paid',
         c.id,
         case
           when exists (select 1 from public.blocks b where b.blocker_id = me.id and b.blocked_id = p.id)
             then 'blocked'
           when c.status = 'accepted' then 'chat'
           when c.status is not null and c.requested_by = me.id then 'sent'
           when c.status = 'pending' then 'received'
           when not me.paid or r.status <> 'paid' then 'locked'
           else 'none'
         end,
         case when c.status = 'pending' and c.requested_by = p.id then fm.body end,
         case when c.status = 'pending' and c.requested_by = p.id then fm.created_at end
  from me
  join public.registrations r on r.trip_id = p_trip_id and r.status in ('approved', 'paid')
  join public.profiles p on p.id = r.rider_id
  left join public.direct_chats c
    on c.trip_id = p_trip_id and c.member_a = least(me.id, p.id) and c.member_b = greatest(me.id, p.id)
  left join lateral (
    select m.body, m.created_at from public.direct_messages m
    where m.chat_id = c.id order by m.created_at, m.id limit 1
  ) fm on true
  where p.id <> me.id
    and exists (select 1 from public.registrations mine
                where mine.trip_id = p_trip_id and mine.rider_id = me.id
                  and mine.status in ('approved', 'paid'))
  order by (c.status = 'pending' and c.requested_by = p.id) desc nulls last,
           r.status = 'paid' desc, p.name;
$$;
revoke execute on function public.trip_riders(uuid) from public, anon;
grant execute on function public.trip_riders(uuid) to authenticated;

-- How many other riders are going on each of my trips (for My trips).
create function public.my_trip_rider_counts()
returns table (trip_id uuid, others integer)
language sql stable security definer set search_path = '' as $$
  select mine.trip_id,
         (select count(*)::integer from public.registrations o
           where o.trip_id = mine.trip_id and o.rider_id <> mine.rider_id
             and o.status in ('approved', 'paid'))
  from public.registrations mine
  where mine.rider_id = (select auth.uid()) and mine.status in ('approved', 'paid');
$$;
revoke execute on function public.my_trip_rider_counts() from public, anon;
grant execute on function public.my_trip_rider_counts() to authenticated;

-- Accepting or declining doesn't add a message, so tell open screens.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.direct_chats;
  end if;
end $$;
