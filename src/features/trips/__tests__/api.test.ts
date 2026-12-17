import type { TripCardData } from '@/lib/database.types';
import { filterTrips, regionsOf } from '../api';
import { daysUntil, splitMyTrips, type MyTrip } from '../myTripsApi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const t = (title: string, region: string | null, route: string): TripCardData =>
  ({
    id: title,
    title,
    region,
    route_summary: route,
    start_city: 'Pune',
  } as TripCardData);

const trips = [
  t('Spiti Valley Circuit', 'Himalaya', 'Manali → Kaza'),
  t('Coorg Coffee Trail', 'South', 'Bengaluru → Madikeri'),
  t('Konkan Coast Run', 'West', 'Mumbai → Goa'),
];

it('lists All plus the regions that have trips', () => {
  expect(regionsOf(trips)).toEqual(['All', 'Himalaya', 'South', 'West']);
});

it('filters by region and search text', () => {
  expect(filterTrips(trips, '', 'South').map(x => x.title)).toEqual([
    'Coorg Coffee Trail',
  ]);
  expect(filterTrips(trips, 'kaza', 'All').map(x => x.title)).toEqual([
    'Spiti Valley Circuit',
  ]);
  expect(filterTrips(trips, 'goa', 'Himalaya')).toEqual([]);
});

it('splits my trips into upcoming and past', () => {
  const mk = (
    id: string,
    status: MyTrip['status'],
    start: string,
    end: string,
  ): MyTrip => ({
    id,
    status,
    payment_due_at: null,
    trip: {
      id,
      title: id,
      start_date: start,
      end_date: end,
      start_city: 'Pune',
    },
  });
  const { upcoming, past } = splitMyTrips(
    [
      mk('later', 'paid', '2027-07-01', '2027-07-05'),
      mk('soon', 'requested', '2027-02-01', '2027-02-02'),
      mk('done', 'paid', '2026-10-01', '2026-10-03'),
      mk('cancelled', 'cancelled', '2027-03-01', '2027-03-02'),
    ],
    new Date('2026-12-16T10:00:00Z'),
  );
  expect(upcoming.map(x => x.id)).toEqual(['soon', 'later']);
  expect(past.map(x => x.id)).toEqual(['done', 'cancelled']);
});

it('counts days until a trip starts', () => {
  expect(daysUntil('2026-12-20', new Date(2026, 11, 16, 15))).toBe(4);
});
