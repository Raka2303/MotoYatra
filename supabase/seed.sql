-- Sample trips for local development (the four trips from the UI mockups).
-- Supabase loads this automatically on the first `npm run db:start` and on
-- every `npm run db:reset`. It never runs on a hosted project.

insert into auth.users (id, phone, aud, role)
values ('00000000-0000-0000-0000-0000000000aa', '919999900009', 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.profiles (id, name, phone, city)
values ('00000000-0000-0000-0000-0000000000aa', 'Demo Organiser', '+919999900009', 'Bengaluru')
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
  ('00000000-0000-0000-0000-0000000000aa', 'Konkan Coast Run', 'West', 'Mumbai → Ratnagiri → Goa', 'moderate', '2027-02-12', '2027-02-15', 'Mumbai', 1450000, 18, 'published')
on conflict do nothing;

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
