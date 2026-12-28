import { skipToken } from '@reduxjs/toolkit/query';
import type { RegistrationStatus } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { api, run } from '@/store/api';

export type MyTrip = {
  id: string;
  status: RegistrationStatus;
  payment_due_at: string | null;
  trip: {
    id: string;
    title: string;
    start_date: string;
    end_date: string;
    start_city: string;
  };
};

const myTripsApi = api.injectEndpoints({
  endpoints: build => ({
    /** The rider's registrations, newest first, with their trips. */
    myTrips: build.query<MyTrip[], string>({
      queryFn: userId =>
        run(async () => {
          const { data, error } = await supabase
            .from('registrations')
            .select(
              'id, status, payment_due_at, trip:trips(id, title, start_date, end_date, start_city)',
            )
            .eq('rider_id', userId)
            .order('requested_at', { ascending: false });
          if (error) {
            throw error;
          }
          return ((data ?? []) as unknown as MyTrip[]).filter(r => r.trip);
        }),
      providesTags: ['MyTrips'],
    }),
  }),
});

export const { useMyTripsQuery } = myTripsApi;

const CLOSED: RegistrationStatus[] = ['rejected', 'cancelled', 'refunded'];

/** Upcoming = still active and not yet finished; everything else is past. */
export function splitMyTrips(trips: MyTrip[], today = new Date()) {
  const iso = today.toISOString().slice(0, 10);
  const upcoming: MyTrip[] = [];
  const past: MyTrip[] = [];
  for (const t of trips) {
    if (!CLOSED.includes(t.status) && t.trip.end_date >= iso) {
      upcoming.push(t);
    } else {
      past.push(t);
    }
  }
  upcoming.sort((a, b) => a.trip.start_date.localeCompare(b.trip.start_date));
  return { upcoming, past };
}

export function daysUntil(startDate: string, today = new Date()): number {
  const [y, m, d] = startDate.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((start.getTime() - t.getTime()) / 86_400_000);
}

export function useMyTrips(userId: string) {
  return useMyTripsQuery(userId || skipToken);
}
