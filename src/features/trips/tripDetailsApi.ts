import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Registration,
  TripCardData,
  TripPrivateDetails,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { tripsKey } from './api';
import { myTripsKey } from './myTripsApi';

export type TripDetails = TripCardData & {
  organiser: { display_name: string; kyc_status: string } | null;
};

export const tripKey = (tripId: string) => ['trip', tripId] as const;
export const myRegistrationKey = (tripId: string, userId: string) =>
  ['registration', tripId, userId] as const;
export const privateDetailsKey = (tripId: string) =>
  ['trip-private', tripId] as const;

export function useTrip(tripId: string) {
  return useQuery({
    queryKey: tripKey(tripId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('trips')
        .select('*, seats_left, organiser:organisers(display_name, kyc_status)')
        .eq('id', tripId)
        .single();
      if (error) {
        throw error;
      }
      return data as unknown as TripDetails;
    },
  });
}

export function useMyRegistration(tripId: string, userId: string) {
  return useQuery({
    queryKey: myRegistrationKey(tripId, userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registrations')
        .select('*')
        .eq('trip_id', tripId)
        .eq('rider_id', userId)
        .maybeSingle();
      if (error) {
        throw error;
      }
      return data as Registration | null;
    },
  });
}

/** Returns the private details only when the database allows it (organiser or paid rider). */
export function usePrivateDetails(tripId: string, enabled: boolean) {
  return useQuery({
    queryKey: privateDetailsKey(tripId),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('trip_private_details')
        .select('*')
        .eq('trip_id', tripId)
        .maybeSingle();
      if (error) {
        throw error;
      }
      return data as TripPrivateDetails | null;
    },
  });
}

export function useRequestToJoin(tripId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('request_to_join', {
        p_trip_id: tripId,
      });
      if (error) {
        throw error;
      }
      return data as Registration;
    },
    onSuccess: registration => {
      queryClient.setQueryData(myRegistrationKey(tripId, userId), registration);
      queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
      queryClient.invalidateQueries({ queryKey: tripsKey });
      queryClient.invalidateQueries({ queryKey: myTripsKey(userId) });
    },
  });
}
