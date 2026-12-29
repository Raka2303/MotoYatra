-- Sample trips for local development (the four trips from the UI mockups).
-- Supabase loads this automatically on the first `npm run db:start` and on
-- every `npm run db:reset`. It never runs on a hosted project.

-- Test accounts. Sign in on the app with the number and code 123456
-- (set under test_otp in supabase/config.jsonc):
--   99999 00009  Demo Organiser (organiser account), runs the four sample trips
--   99999 00003  Priya, 99999 00004  Vikram, 99999 00005  Ananya: riders
-- 99999 00001 and 99999 00002 are left new, to try sign-up and profile setup.
insert into auth.users (
  instance_id, id, aud, role, phone, phone_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.phone, now(),
       '{"provider": "phone", "providers": ["phone"]}', '{}', now(), now(), '', '', '', ''
from (values
  ('00000000-0000-0000-0000-0000000000aa'::uuid, '919999900009'),
  ('00000000-0000-0000-0000-0000000000b3'::uuid, '919999900003'),
  ('00000000-0000-0000-0000-0000000000b4'::uuid, '919999900004'),
  ('00000000-0000-0000-0000-0000000000b5'::uuid, '919999900005')
) as u (id, phone)
on conflict (id) do nothing;

insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'phone', u.phone, 'phone_verified', true),
       'phone', now(), now(), now()
from auth.users u
where u.id in ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000b3',
               '00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000b5')
on conflict do nothing;

insert into public.profiles (id, name, phone, city, bike_make, bike_model, bike_cc, role)
values
  ('00000000-0000-0000-0000-0000000000aa', 'Demo Organiser', '+919999900009', 'Bengaluru', 'Royal Enfield', 'Himalayan 450', 452, 'organiser'),
  ('00000000-0000-0000-0000-0000000000b3', 'Priya Nair', '+919999900003', 'Bengaluru', 'KTM', 'Adventure 390', 399, 'rider'),
  ('00000000-0000-0000-0000-0000000000b4', 'Vikram Singh', '+919999900004', 'Delhi', 'Royal Enfield', 'Classic 350', 349, 'rider'),
  ('00000000-0000-0000-0000-0000000000b5', 'Ananya Rao', '+919999900005', 'Pune', 'Triumph', 'Scrambler 400 X', 398, 'rider')
on conflict (id) do nothing;

insert into public.organisers (profile_id, display_name, kyc_status)
values ('00000000-0000-0000-0000-0000000000aa', 'Demo Riders Club', 'approved')
on conflict (profile_id) do nothing;

insert into public.trips
  (organiser_id, title, region, route_summary, difficulty, start_date, end_date, start_city, price_paise, seats, status)
values
  ('00000000-0000-0000-0000-0000000000aa', 'Spiti Valley Circuit', 'Himalaya', 'Manali → Kaza → Chandratal → Shimla', 'advanced', '2027-06-06', '2027-06-14', 'Manali', 3850000, 14, 'published'),
  ('00000000-0000-0000-0000-0000000000aa', 'Coorg Coffee Trail', 'South', 'Bengaluru → Madikeri → Bhagamandala', 'easy', '2027-01-16', '2027-01-17', 'Bengaluru', 890000, 12, 'published'),
  ('00000000-0000-0000-0000-0000000000aa', 'Ladakh via Manali', 'Himalaya', 'Manali → Sarchu → Leh → Pangong', 'advanced', '2027-07-20', '2027-07-31', 'Manali', 5200000, 16, 'published'),
  ('00000000-0000-0000-0000-0000000000aa', 'Konkan Coast Run', 'West', 'Mumbai → Ratnagiri → Goa', 'moderate', '2027-02-12', '2027-02-15', 'Mumbai', 1450000, 18, 'published'),
  -- For the organiser's Drafts and Past tabs.
  ('00000000-0000-0000-0000-0000000000aa', 'Zanskar Expedition', 'Himalaya', null, 'advanced', '2027-08-10', '2027-08-20', 'Leh', 6500000, 10, 'draft'),
  ('00000000-0000-0000-0000-0000000000aa', 'Spiti Winter Run', 'Himalaya', 'Shimla → Kaza → Shimla', 'advanced', '2026-02-14', '2026-02-21', 'Shimla', 3200000, 12, 'completed')
on conflict do nothing;

update public.trips set end_point = 'Shimla', rental_price_paise = 1200000 where title = 'Spiti Valley Circuit';
update public.trips set end_point = 'Bengaluru', cancellation_policy = 'flexible' where title = 'Coorg Coffee Trail';
update public.trips set end_point = 'Leh', rental_price_paise = 1500000 where title = 'Ladakh via Manali';
update public.trips set end_point = 'Goa' where title = 'Konkan Coast Run';
update public.trips set end_point = 'Shimla' where title = 'Spiti Winter Run';

-- Trip page details for the sample trips.
update public.trips set
  distance_km = 1250,
  inclusions = array['Hotels & homestays', 'Breakfast & dinner', 'Backup vehicle', 'Mechanic', 'Inner Line permits', 'Road captain'],
  itinerary_outline = '[
    {"day": "D1", "title": "Meet-up in Manali", "note": "Bike check, briefing, group dinner"},
    {"day": "D2", "title": "Manali → Kaza via Kunzum La", "note": "200 km · high-altitude pass, river crossings"},
    {"day": "D3–4", "title": "Kaza, Langza & Key Monastery", "note": "Acclimatisation and short loops"},
    {"day": "D5", "title": "Chandratal Lake", "note": "Camping under the stars"},
    {"day": "D6–9", "title": "Kinnaur → Shimla", "note": "Kalpa, Sangla, and the ride home"}
  ]'
where title = 'Spiti Valley Circuit';

update public.trips set
  distance_km = 560,
  inclusions = array['Homestay', 'All meals', 'Plantation walk', 'Road captain'],
  itinerary_outline = '[
    {"day": "D1", "title": "Bengaluru → Madikeri", "note": "260 km · breakfast stop at Srirangapatna"},
    {"day": "D2", "title": "Bhagamandala → Bengaluru", "note": "Coffee estate morning, ride home"}
  ]'
where title = 'Coorg Coffee Trail';

update public.trips set
  distance_km = 1100,
  inclusions = array['Hotels & camps', 'Breakfast & dinner', 'Backup vehicle', 'Mechanic', 'Oxygen cylinder', 'Inner Line permits'],
  itinerary_outline = '[
    {"day": "D1–2", "title": "Manali, acclimatisation", "note": "Bike check, Solang ride"},
    {"day": "D3–4", "title": "Manali → Sarchu → Leh", "note": "Baralacha La and Tanglang La"},
    {"day": "D5–7", "title": "Leh, Khardung La, Nubra", "note": "Sand dunes at Hunder"},
    {"day": "D8–9", "title": "Pangong Tso", "note": "Lakeside camp"},
    {"day": "D10–12", "title": "Return to Leh", "note": "Rest day and fly-out"}
  ]'
where title = 'Ladakh via Manali';

update public.trips set
  distance_km = 620,
  inclusions = array['Beach stays', 'Breakfast', 'Backup vehicle', 'Road captain'],
  itinerary_outline = '[
    {"day": "D1", "title": "Mumbai → Ratnagiri", "note": "Coastal highway, Ganpatipule sunset"},
    {"day": "D2–3", "title": "Ratnagiri → Malvan", "note": "Sea forts and seafood"},
    {"day": "D4", "title": "Malvan → Goa", "note": "Finish at Panjim"}
  ]'
where title = 'Konkan Coast Run';

-- Join requests on Spiti, for the organiser to review.
insert into public.registrations (trip_id, rider_id, status, requested_at, decided_at, paid_at)
select t.id, r.rider_id, r.status::public.registration_status, now() - r.ago,
       case when r.status = 'requested' then null else now() - r.ago + interval '1 hour' end,
       case when r.status = 'paid' then now() - r.ago + interval '2 hours' end
from public.trips t,
  (values
    ('00000000-0000-0000-0000-0000000000b3'::uuid, 'requested', interval '2 hours'),
    ('00000000-0000-0000-0000-0000000000b4'::uuid, 'requested', interval '1 day'),
    ('00000000-0000-0000-0000-0000000000b5'::uuid, 'paid', interval '3 days')
  ) as r (rider_id, status, ago)
where t.title = 'Spiti Valley Circuit'
on conflict (trip_id, rider_id) do nothing;

-- Riders who went on the past trip (for payouts and the organiser profile).
insert into public.registrations (trip_id, rider_id, status, requested_at, decided_at, paid_at)
select t.id, r.rider_id, 'paid', '2026-01-10', '2026-01-10', '2026-01-11'
from public.trips t,
  (values ('00000000-0000-0000-0000-0000000000b3'::uuid), ('00000000-0000-0000-0000-0000000000b5'::uuid)) as r (rider_id)
where t.title = 'Spiti Winter Run'
on conflict (trip_id, rider_id) do nothing;

-- Push notifications: the database pings send-push through the local API
-- gateway (container names come from project_id in config.jsonc). The sample
-- data above queued a few notifications; drop them so nobody gets old news.
update public.push_settings set function_url = 'http://supabase_kong_motoyatra:8000/functions/v1/send-push';
delete from public.notifications;
