import type { TripCardData } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { api, run } from '@/store/api';

export async function fetchUpcomingTrips(
  today = new Date(),
): Promise<TripCardData[]> {
  const isoToday = today.toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('trips')
    .select('*, seats_left')
    .in('status', ['published', 'full'])
    .gte('start_date', isoToday)
    .order('start_date', { ascending: true })
    .limit(100);
  if (error) {
    throw error;
  }
  return (data ?? []) as TripCardData[];
}

const tripsApi = api.injectEndpoints({
  endpoints: build => ({
    upcomingTrips: build.query<TripCardData[], void>({
      queryFn: () => run(() => fetchUpcomingTrips()),
      providesTags: ['Trips'],
    }),
  }),
});

export const { useUpcomingTripsQuery } = tripsApi;

/** Search and region filter used by the Discover screen. */
export function filterTrips(
  trips: TripCardData[],
  query: string,
  region: string,
): TripCardData[] {
  const q = query.trim().toLowerCase();
  return trips.filter(trip => {
    if (region !== 'All' && trip.region !== region) {
      return false;
    }
    if (!q) {
      return true;
    }
    return [trip.title, trip.route_summary, trip.region, trip.start_city]
      .filter(Boolean)
      .some(field => field!.toLowerCase().includes(q));
  });
}

/** "All" followed by the regions that have trips, in a stable order. */
export function regionsOf(trips: TripCardData[]): string[] {
  const regions = Array.from(
    new Set(trips.map(t => t.region).filter(Boolean) as string[]),
  );
  return ['All', ...regions.sort((a, b) => a.localeCompare(b))];
}
