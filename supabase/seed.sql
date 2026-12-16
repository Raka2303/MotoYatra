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
