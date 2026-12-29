-- Access-rule checks for the core schema. Safe to run with the sample trips loaded. Runs in a transaction and rolls back,
-- so it leaves no data behind. Any failed check raises an error.
--
--   npm run db:test
--
-- Run it before every release: it proves non-paying riders can't see paid trip details.

begin;

-- Test users: an organiser (O), a paid rider (P), an approved-but-unpaid rider (U),
-- and a stranger (S).
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000d');
insert into public.profiles (id, name, phone) values
  ('00000000-0000-0000-0000-00000000000a', 'Organiser', '+919999900001'),
  ('00000000-0000-0000-0000-00000000000b', 'Paid rider', '+919999900002'),
  ('00000000-0000-0000-0000-00000000000c', 'Unpaid rider', '+919999900003'),
  ('00000000-0000-0000-0000-00000000000d', 'Stranger', '+919999900004');
update public.profiles set role = 'organiser' where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d');
insert into public.organisers (profile_id, display_name, kyc_status)
  values ('00000000-0000-0000-0000-00000000000a', 'Test Riders Club', 'approved');
insert into public.trips (id, organiser_id, title, start_date, end_date, start_city, price_paise, seats, status)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a',
          'Spiti loop', '2027-06-10', '2027-06-18', 'Chandigarh', 2500000, 2, 'published');
insert into public.trip_private_details (trip_id, itinerary, contact_info)
  values ('10000000-0000-0000-0000-000000000001', 'Day 1: Chandigarh to Narkanda', 'Organiser: +91...');
insert into public.registrations (trip_id, rider_id, status) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'paid'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'approved');

create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'FAILED: %', what; end if;
  raise notice 'ok - %', what;
end $$;
create function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- Signed out: can browse published trips, nothing else.
set local role anon;
select pg_temp.check((select count(*) from public.trips where id = '10000000-0000-0000-0000-000000000001') = 1, 'anon sees published trip');
select pg_temp.check((select public.seats_left(t) from public.trips t where t.id = '10000000-0000-0000-0000-000000000001') = 0, 'anon sees seats left (2 seats, 2 taken)');
reset role;

-- Paid rider
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.trip_private_details) = 1, 'paid rider sees private details');
insert into public.messages (trip_id, body) values ('10000000-0000-0000-0000-000000000001', 'Hello group');
select pg_temp.check((select count(*) from public.messages) = 1, 'paid rider can post and read chat');
select pg_temp.check((select count(*) from public.profiles) = 1, 'rider sees only own full profile');
select pg_temp.check((select count(*) from public.public_profiles where id::text like '00000000-0000-0000-0000-00000000000_') = 4, 'rider sees public rider cards');
reset role;

-- Approved but unpaid rider
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  insert into public.organisers (profile_id, display_name) values ('00000000-0000-0000-0000-00000000000c', 'Sneaky club');
  raise exception 'FAILED: rider account registered as organiser';
exception when insufficient_privilege then raise notice 'ok - rider account cannot register as organiser';
end $$;
update public.profiles set city = 'Mysuru' where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.check((select city from public.profiles where id = '00000000-0000-0000-0000-00000000000c') = 'Mysuru',
  'rider can still edit own profile');
update public.profiles set role = 'organiser' where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.check((select role from public.profiles where id = '00000000-0000-0000-0000-00000000000c') = 'organiser',
  'user can switch to organiser mode');
update public.profiles set role = 'rider' where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.check((select count(*) from public.trip_private_details) = 0, 'unpaid rider cannot see private details');
select pg_temp.check((select count(*) from public.messages) = 0, 'unpaid rider cannot read chat');
do $$ begin
  insert into public.messages (trip_id, body) values ('10000000-0000-0000-0000-000000000001', 'sneaky');
  raise exception 'FAILED: unpaid rider posted to chat';
exception when insufficient_privilege then raise notice 'ok - unpaid rider cannot post to chat';
end $$;
do $$ begin
  update public.registrations set status = 'paid' where rider_id = '00000000-0000-0000-0000-00000000000c';
  raise exception 'FAILED: rider marked self paid';
exception when insufficient_privilege then raise notice 'ok - rider cannot mark self paid';
end $$;
do $$ begin
  insert into public.payments (registration_id, provider_order_id, amount_paise)
    select id, 'fake', 1 from public.registrations limit 1;
  raise exception 'FAILED: rider wrote a payment';
exception when insufficient_privilege then raise notice 'ok - rider cannot write payments';
end $$;
reset role;

-- Stranger: trip is full (2 seats: 1 paid + 1 approved), so organiser can't approve more.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select status from public.request_to_join('10000000-0000-0000-0000-000000000001')) = 'requested',
  'stranger can request to join');
select pg_temp.check((select count(*) from public.trip_private_details) = 0, 'requested rider cannot see private details');
do $$ begin
  insert into public.organisers (profile_id, display_name, kyc_status)
    values ('00000000-0000-0000-0000-00000000000d', 'Me', 'approved');
  raise exception 'FAILED: user self-approved KYC';
exception when insufficient_privilege then raise notice 'ok - user cannot self-approve KYC';
end $$;
insert into public.organisers (profile_id, display_name) values ('00000000-0000-0000-0000-00000000000d', 'New club');
do $$ begin
  insert into public.trips (organiser_id, title, start_date, end_date, start_city, price_paise, seats, status)
    values ('00000000-0000-0000-0000-00000000000d', 'Unverified trip', '2027-07-01', '2027-07-02', 'Pune', 100, 5, 'published');
  raise exception 'FAILED: unverified organiser published a trip';
exception when insufficient_privilege then raise notice 'ok - unverified organiser cannot publish';
end $$;
insert into public.trips (organiser_id, title, start_date, end_date, start_city, price_paise, seats)
  values ('00000000-0000-0000-0000-00000000000d', 'Draft trip', '2027-07-01', '2027-07-02', 'Pune', 100, 5);
select pg_temp.check((select count(*) from public.trips where organiser_id = '00000000-0000-0000-0000-00000000000d') = 1, 'unverified organiser can save a draft');
update public.trips set price_paise = 1 where id = '10000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.check((select price_paise from public.trips where id = '10000000-0000-0000-0000-000000000001') = 2500000,
  'another organiser cannot edit someone else''s trip');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
reset role;

-- Organiser
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select count(*) from public.registrations where trip_id = '10000000-0000-0000-0000-000000000001') = 3, 'organiser sees all registrations');
select pg_temp.check((select count(*) from public.profiles) = 4, 'organiser sees profiles of own riders');
do $$ begin
  perform public.respond_to_request(
    (select id from public.registrations where rider_id = '00000000-0000-0000-0000-00000000000d'), 'approved');
  raise exception 'FAILED: approved past seat limit';
exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok - organiser cannot approve past seat limit (%)', sqlerrm;
end $$;
do $$ begin
  update public.trips set seats = 1 where id = '10000000-0000-0000-0000-000000000001';
  raise exception 'FAILED: seats went below booked riders';
exception when check_violation then raise notice 'ok - seats cannot go below booked riders';
end $$;
update public.trips set seats = 3, rental_price_paise = 1200000, cancellation_policy = 'flexible', end_point = 'Shimla'
  where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.check((select seats from public.trips where id = '10000000-0000-0000-0000-000000000001') = 3,
  'organiser can change seats above booked riders and set rental/cancellation');
update public.trips set auto_approve = true where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.check((select auto_approve from public.trips where id = '10000000-0000-0000-0000-000000000001'),
  'organiser can turn on auto-approve');
select pg_temp.check((select status from public.respond_to_request(
    (select id from public.registrations where rider_id = '00000000-0000-0000-0000-00000000000d'), 'waitlisted')) = 'waitlisted',
  'organiser can waitlist');
reset role;

-- Trip chat: announcements and unread counts
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.messages (trip_id, body, kind) values ('10000000-0000-0000-0000-000000000001', 'Pay by Friday', 'announcement');
select pg_temp.check((select count(*) from public.messages) = 2, 'organiser posts an announcement and reads the chat');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.messages (trip_id, body, kind) values ('10000000-0000-0000-0000-000000000001', 'fake', 'announcement');
  raise exception 'FAILED: rider posted an announcement';
exception when insufficient_privilege then raise notice 'ok - rider cannot post an announcement';
end $$;
select pg_temp.check((select unread from public.chat_unread_counts()
  where trip_id = '10000000-0000-0000-0000-000000000001') = 1, 'paid rider: unread counts others'' messages only');
select public.mark_chat_read('10000000-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from public.chat_unread_counts()) = 0, 'marking read clears the unread count');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.messages) = 0, 'approved unpaid rider sees no group chat, not even announcements');
select pg_temp.check((select count(*) from public.chat_unread_counts()) = 0, 'approved unpaid rider gets no chat unread counts');
do $$ begin
  perform public.mark_chat_read('10000000-0000-0000-0000-000000000001');
  raise exception 'FAILED: unpaid rider marked chat read';
exception when insufficient_privilege then raise notice 'ok - unpaid rider cannot mark the chat read';
end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.messages) = 0, 'waitlisted rider sees no chat or announcements');
do $$ begin
  perform public.mark_chat_read('10000000-0000-0000-0000-000000000001');
  raise exception 'FAILED: non-member marked chat read';
exception when insufficient_privilege then raise notice 'ok - non-member cannot mark chat read';
end $$;
select pg_temp.check((select count(*) from public.chat_reads) = 0, 'members only see their own read markers');
reset role;

-- One-to-one chats. Ananya (E) also pays for the Spiti loop.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000e');
insert into public.profiles (id, name, phone) values ('00000000-0000-0000-0000-00000000000e', 'Ananya', '+919999900005');
insert into public.registrations (trip_id, rider_id, status)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000e', 'paid');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select set_config('test.chat_ac', public.open_direct_chat('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-00000000000c')::text, false);
insert into public.direct_messages (chat_id, body) values (current_setting('test.chat_ac')::uuid, 'Any questions?');
select pg_temp.check(public.open_direct_chat('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c')
  = current_setting('test.chat_ac')::uuid, 'opening the same private chat again returns it');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.direct_messages) = 1, 'organiser can message a rider who has not paid');
insert into public.direct_messages (chat_id, body) values (current_setting('test.chat_ac')::uuid, 'When do we meet?');
select pg_temp.check((select unread from public.my_direct_chats()) = 1, 'inbox counts unread private messages');
select public.mark_direct_read(current_setting('test.chat_ac')::uuid);
select pg_temp.check((select unread from public.my_direct_chats()) = 0, 'marking a private chat read clears its count');
reset role;

-- Rider to rider: the first message is a request; chat opens once accepted.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  perform public.open_direct_chat('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000e');
  raise exception 'FAILED: rider opened a chat with another rider without a request';
exception when insufficient_privilege then raise notice 'ok - riders need a message request to start a chat';
end $$;
select pg_temp.check((select state from public.trip_riders('10000000-0000-0000-0000-000000000001')
  where rider_id = '00000000-0000-0000-0000-00000000000e') = 'none', 'riders list: a paid rider can be sent a request');
select pg_temp.check((select state from public.trip_riders('10000000-0000-0000-0000-000000000001')
  where rider_id = '00000000-0000-0000-0000-00000000000c') = 'locked', 'riders list: an unpaid rider is locked');
select pg_temp.check((select first_name from public.trip_riders('10000000-0000-0000-0000-000000000001')
  where rider_id = '00000000-0000-0000-0000-00000000000c') = 'Unpaid', 'riders list shows first names only');
select set_config('test.chat_be', public.send_chat_request('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-00000000000e', 'Hi Ananya')::text, false);
select pg_temp.check((select request from public.my_direct_chats()) = 'sent' and not (select can_send from public.my_direct_chats()),
  'a sent request waits for a reply');
do $$ begin
  insert into public.direct_messages (chat_id, body) values (current_setting('test.chat_be')::uuid, 'Hello??');
  raise exception 'FAILED: second message before the request was accepted';
exception when insufficient_privilege then raise notice 'ok - no more messages until the request is accepted';
end $$;
do $$ begin
  perform public.send_chat_request('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000e', 'Again');
  raise exception 'FAILED: request sent twice';
exception when insufficient_privilege then raise notice 'ok - a request cannot be sent twice';
end $$;
do $$ begin
  perform public.respond_chat_request(current_setting('test.chat_be')::uuid, true);
  raise exception 'FAILED: requester accepted own request';
exception when insufficient_privilege then raise notice 'ok - you cannot accept your own request';
end $$;
do $$ begin
  perform public.send_chat_request('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'Hi');
  raise exception 'FAILED: paid rider sent a request to an unpaid rider';
exception when insufficient_privilege then raise notice 'ok - no requests to riders who have not paid';
end $$;
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select pg_temp.check((select state from public.trip_riders('10000000-0000-0000-0000-000000000001')
  where rider_id = '00000000-0000-0000-0000-00000000000b') = 'received'
  and (select request_body from public.trip_riders('10000000-0000-0000-0000-000000000001')
  where rider_id = '00000000-0000-0000-0000-00000000000b') = 'Hi Ananya', 'the other rider sees the request and its message');
do $$ begin
  insert into public.direct_messages (chat_id, body) values (current_setting('test.chat_be')::uuid, 'Hey');
  raise exception 'FAILED: replied before accepting';
exception when insufficient_privilege then raise notice 'ok - the receiver cannot reply before accepting';
end $$;
select public.respond_chat_request(current_setting('test.chat_be')::uuid, false);
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select request from public.my_direct_chats()) = 'sent', 'a declined request still shows as sent to the sender');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
select public.respond_chat_request(current_setting('test.chat_be')::uuid, true);
insert into public.direct_messages (chat_id, body) values (current_setting('test.chat_be')::uuid, 'Sure, let''s ride');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.direct_chats) = 1 and (select count(*) from public.direct_messages) = 2,
  'after accepting both riders chat, and see only their own chats');
select pg_temp.check((select state from public.trip_riders('10000000-0000-0000-0000-000000000001')
  where rider_id = '00000000-0000-0000-0000-00000000000e') = 'chat', 'riders list shows an accepted chat');
do $$ begin
  perform public.open_direct_chat('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c');
  raise exception 'FAILED: paid rider opened a chat with an unpaid rider';
exception when insufficient_privilege then raise notice 'ok - riders can only message riders who have paid';
end $$;
do $$ begin
  insert into public.direct_chats (trip_id, member_a, member_b) values ('10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c');
  raise exception 'FAILED: rider created a chat row directly';
exception when insufficient_privilege then raise notice 'ok - private chats are only opened through the rules';
end $$;
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
insert into public.blocks (blocked_id) values ('00000000-0000-0000-0000-00000000000b');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into public.direct_messages (chat_id, body) values (current_setting('test.chat_be')::uuid, 'Hello?');
  raise exception 'FAILED: message sent to someone who blocked you';
exception when insufficient_privilege then raise notice 'ok - blocking stops new messages';
end $$;
select pg_temp.check((select not can_send from public.my_direct_chats()), 'blocked chat shows as closed');
select pg_temp.check((select count(*) from public.blocks) = 0, 'you cannot see who blocked you');
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000e');
delete from public.blocks where blocked_id = '00000000-0000-0000-0000-00000000000b';
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.direct_messages (chat_id, body) values (current_setting('test.chat_be')::uuid, 'Back again');
select pg_temp.check((select count(*) from public.direct_messages) = 3, 'unblocking lets messages through again');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select count(*) from public.direct_messages) = 0, 'others cannot read private chats');
select pg_temp.check((select count(*) from public.trip_riders('10000000-0000-0000-0000-000000000001')) = 0,
  'only riders going on the trip see its rider list');
do $$ begin
  perform public.open_direct_chat('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b');
  raise exception 'FAILED: waitlisted rider messaged a paid rider';
exception when insufficient_privilege then raise notice 'ok - unpaid riders cannot message other riders';
end $$;
reset role;

-- Payments
insert into public.trips (id, organiser_id, title, start_date, end_date, start_city, price_paise, seats, status)
  values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a',
          'Payment loop', '2027-06-10', '2027-06-12', 'Pune', 2500000, 1, 'published');
insert into public.registrations (id, trip_id, rider_id, status) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000c', 'approved');
select pg_temp.check((select payment_due_at > now() + interval '23 hours' from public.registrations
  where id = '20000000-0000-0000-0000-000000000001'), 'approval starts a 24-hour payment window');
insert into public.payments (id, registration_id, provider_order_id, amount_paise, commission_paise)
  values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'order_test_1', 2500000, 125000);

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  perform public.mark_payment_captured('order_test_1', 'pay_fake');
  raise exception 'FAILED: rider marked own payment captured';
exception when insufficient_privilege then raise notice 'ok - rider cannot mark a payment captured';
end $$;
do $$ begin
  perform public.record_refund('30000000-0000-0000-0000-000000000001', 1, 'x');
  raise exception 'FAILED: rider recorded a refund';
exception when insufficient_privilege then raise notice 'ok - rider cannot record a refund';
end $$;
reset role;

set local role service_role;
select pg_temp.check((select status from public.mark_payment_captured('order_test_1', 'pay_test_1')) = 'paid',
  'server marks the registration paid after payment');
select pg_temp.check((select status from public.mark_payment_captured('order_test_1', 'pay_test_1')) = 'paid',
  'marking paid twice is harmless');
reset role;
select pg_temp.check((select status = 'captured' and provider_payment_id = 'pay_test_1' from public.payments
  where id = '30000000-0000-0000-0000-000000000001'), 'payment recorded as captured');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.payments where id = '30000000-0000-0000-0000-000000000001') = 1,
  'rider sees own payment (receipt)');
select pg_temp.check(public.refund_quote('20000000-0000-0000-0000-000000000001') is not null, 'rider gets a refund quote');
reset role;

select pg_temp.check(public.refund_for_policy('standard', 1000, '2027-06-10', '2027-05-01') = 1000, 'standard: full refund 30+ days out');
select pg_temp.check(public.refund_for_policy('standard', 1000, '2027-06-10', '2027-06-01') = 500, 'standard: half refund inside 30 days');
select pg_temp.check(public.refund_for_policy('flexible', 1000, '2027-06-10', '2027-05-20') = 1000, 'flexible: full refund 15+ days out');
select pg_temp.check(public.refund_for_policy('flexible', 1000, '2027-06-10', '2027-06-01') = 0, 'flexible: nothing inside 15 days');
select pg_temp.check(public.refund_for_policy('no_refunds', 1000, '2027-06-10', '2027-01-01') = 0, 'no_refunds: nothing');
select pg_temp.check(public.refund_for_policy('standard', 1000, '2027-06-10', '2027-06-11') = 0, 'no refund after the start');

set local role service_role;
select pg_temp.check((select status from public.record_refund('30000000-0000-0000-0000-000000000001', 1250000, 'rfnd_1')) = 'refunded',
  'refund frees the registration');
reset role;
select pg_temp.check((select status from public.payments where id = '30000000-0000-0000-0000-000000000001') = 'partially_refunded',
  'half refund recorded as partial');

-- Payment window runs out: the seat frees up and the rider can ask again.
insert into public.registrations (trip_id, rider_id, status) values
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000d', 'approved');
select pg_temp.check((select public.seats_left(t) from public.trips t where t.id = '10000000-0000-0000-0000-000000000002') = 0,
  'approved rider holds the seat while the window is open');
update public.registrations set payment_due_at = now() - interval '1 hour'
  where trip_id = '10000000-0000-0000-0000-000000000002' and rider_id = '00000000-0000-0000-0000-00000000000d';
select pg_temp.check((select public.seats_left(t) from public.trips t where t.id = '10000000-0000-0000-0000-000000000002') = 1,
  'expired approval frees the seat');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select status from public.request_to_join('10000000-0000-0000-0000-000000000002')) = 'requested',
  'rider can ask again after the window closes');
reset role;

-- ---------------------------------------------------------------------------
-- Push notifications
-- ---------------------------------------------------------------------------
-- O = ...0a, P = ...0b (paid), U = ...0c (approved, unpaid), S = ...0d
select pg_temp.check((select count(*) from public.notifications
  where type = 'group_message' and recipient_id = '00000000-0000-0000-0000-00000000000a') >= 1,
  'push: organiser hears about a group chat message');
select pg_temp.check(not exists (select 1 from public.notifications
  where body = 'Paid rider: Hello group' and recipient_id = '00000000-0000-0000-0000-00000000000b'),
  'push: the sender is not notified of their own message');
select pg_temp.check(not exists (select 1 from public.notifications
  where type = 'group_message' and recipient_id = '00000000-0000-0000-0000-00000000000c'),
  'push: unpaid riders get no group chat notifications');
select pg_temp.check(exists (select 1 from public.notifications
  where type = 'join_request' and recipient_id = '00000000-0000-0000-0000-00000000000a'
    and data ->> 'tripId' = '10000000-0000-0000-0000-000000000002'),
  'push: organiser hears about a join request');
select pg_temp.check(exists (select 1 from public.notifications
  where type = 'refund' and recipient_id = '00000000-0000-0000-0000-00000000000c' and body like '₹12,500 for%'),
  'push: rider hears about a refund, with the amount');
select pg_temp.check(exists (select 1 from public.notifications
  where type = 'rider_paid' and recipient_id = '00000000-0000-0000-0000-00000000000a'),
  'push: organiser hears when a rider pays');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  perform 1 from public.notifications;
  raise exception 'FAILED: a user read the notification queue';
exception when insufficient_privilege then raise notice 'ok - push: users cannot read the notification queue';
end $$;
do $$ begin
  perform 1 from public.device_tokens;
  raise exception 'FAILED: a user read device tokens';
exception when insufficient_privilege then raise notice 'ok - push: users cannot read device tokens';
end $$;
do $$ begin
  perform public.queue_notification('00000000-0000-0000-0000-00000000000a', 'x', 'x', 'x', '{}');
  raise exception 'FAILED: a user queued a notification';
exception when insufficient_privilege then raise notice 'ok - push: users cannot queue notifications';
end $$;
select public.register_device_token('test-token-0123456789', 'android');
reset role;
select pg_temp.check((select profile_id from public.device_tokens where token = 'test-token-0123456789')
  = '00000000-0000-0000-0000-00000000000b', 'push: rider registers a phone');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.register_device_token('test-token-0123456789', 'android');
reset role;
select pg_temp.check((select profile_id from public.device_tokens where token = 'test-token-0123456789')
  = '00000000-0000-0000-0000-00000000000c', 'push: a phone moves to whoever signs in on it');

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.unregister_device_token('test-token-0123456789');
reset role;
select pg_temp.check(exists (select 1 from public.device_tokens where token = 'test-token-0123456789'),
  'push: nobody can remove someone else''s phone');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.unregister_device_token('test-token-0123456789');
reset role;
select pg_temp.check(not exists (select 1 from public.device_tokens where token = 'test-token-0123456789'),
  'push: signing out removes the phone');

-- Pay-soon reminder: U is approved on the Spiti loop.
update public.registrations set payment_due_at = now() + interval '2 hours'
  where trip_id = '10000000-0000-0000-0000-000000000001' and rider_id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.check(public.queue_payment_reminders() = 1, 'push: reminder queued when 3 hours or less are left');
select pg_temp.check(public.queue_payment_reminders() = 0, 'push: reminder is sent only once');

set local role service_role;
select pg_temp.check((select count(*) from public.claim_notifications(1000)) >= 5, 'push: server claims the queue');
select pg_temp.check((select count(*) from public.claim_notifications(1000)) = 0, 'push: claimed rows are not sent twice');
reset role;

-- Notification settings
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.notification_prefs (group_messages) values (false);
select pg_temp.check((select count(*) from public.notification_prefs) = 1, 'prefs: rider saves own settings');
do $$ begin
  insert into public.notification_prefs (profile_id) values ('00000000-0000-0000-0000-00000000000c');
  raise exception 'FAILED: saved settings for someone else';
exception when insufficient_privilege then raise notice 'ok - prefs: nobody can save someone else''s settings';
end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from public.notification_prefs) = 0, 'prefs: nobody sees someone else''s settings');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.messages (trip_id, body) values ('10000000-0000-0000-0000-000000000001', 'Muted chat check');
insert into public.messages (trip_id, body, kind) values ('10000000-0000-0000-0000-000000000001', 'Rain gear needed', 'announcement');
reset role;
select pg_temp.check(not exists (select 1 from public.notifications
  where recipient_id = '00000000-0000-0000-0000-00000000000b' and body like '%Muted chat check'),
  'prefs: muted group chat sends no push');
select pg_temp.check(exists (select 1 from public.notifications
  where recipient_id = '00000000-0000-0000-0000-00000000000b' and type = 'announcement' and body = 'Rain gear needed'),
  'prefs: announcements still arrive, with their own type');

rollback;
