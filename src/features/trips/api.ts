import { useQuery } from '@tanstack/react-query';
import type { Trip } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export const tripsKey = ['trips', 'upcoming'] as const;

export async function fetchUpcomingTrips(today = new Date()): Promise<Trip[]> {
  const isoToday = today.toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('trips')
    .select('*')
    .in('status', ['published', 'full'])
    .gte('start_date', isoToday)
    .order('start_date', { ascending: true })
    .limit(50);
  if (error) {
    throw error;
  }
  return (data ?? []) as Trip[];
}

export function useUpcomingTrips() {
  return useQuery({ queryKey: tripsKey, queryFn: () => fetchUpcomingTrips() });
}
