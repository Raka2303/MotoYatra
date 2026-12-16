import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Organiser,
  Profile,
  Registration,
  RegistrationStatus,
  TripCardData,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { tripsKey } from '@/features/trips/api';
import { tripKey } from '@/features/trips/tripDetailsApi';

export const organiserKey = (userId: string) => ['organiser', userId] as const;
export const organisedTripsKey = (userId: string) =>
  ['organised-trips', userId] as const;
export const tripRequestsKey = (tripId: string) =>
  ['trip-requests', tripId] as const;

export function useMyOrganiser(userId: string) {
  return useQuery({
    queryKey: organiserKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('organisers')
        .select('*')
        .eq('profile_id', userId)
        .maybeSingle();
      if (error) {
        throw error;
      }
      return data as Organiser | null;
    },
  });
}

export function useBecomeOrganiser(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (displayName: string) => {
      const { data, error } = await supabase
        .from('organisers')
        .insert({ profile_id: userId, display_name: displayName })
        .select()
        .single();
      if (error) {
        throw error;
      }
      return data as Organiser;
    },
    onSuccess: organiser =>
      queryClient.setQueryData(organiserKey(userId), organiser),
  });
}

export type OrganisedTrip = TripCardData & {
  registrations: Pick<Registration, 'status'>[];
};

export function useOrganisedTrips(userId: string) {
  return useQuery({
    queryKey: organisedTripsKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('trips')
        .select('*, seats_left, registrations(status)')
        .eq('organiser_id', userId)
        .order('start_date', { ascending: true });
      if (error) {
        throw error;
      }
      return (data ?? []) as unknown as OrganisedTrip[];
    },
  });
}

export type RiderSummary = Pick<
  Profile,
  'id' | 'name' | 'city' | 'phone' | 'bike_make' | 'bike_model' | 'bike_cc'
>;

export type TripRequest = Pick<
  Registration,
  'id' | 'status' | 'requested_at' | 'decided_at' | 'paid_at'
> & { rider: RiderSummary | null };

export function useTripRequests(tripId: string) {
  return useQuery({
    queryKey: tripRequestsKey(tripId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registrations')
        .select(
          'id, status, requested_at, decided_at, paid_at, rider:profiles(id, name, city, phone, bike_make, bike_model, bike_cc)',
        )
        .eq('trip_id', tripId)
        .order('requested_at', { ascending: true });
      if (error) {
        throw error;
      }
      return (data ?? []) as unknown as TripRequest[];
    },
  });
}

export type Decision = Extract<
  RegistrationStatus,
  'approved' | 'waitlisted' | 'rejected'
>;

export function useRespondToRequest(tripId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      registrationId,
      decision,
    }: {
      registrationId: string;
      decision: Decision;
    }) => {
      const { error } = await supabase.rpc('respond_to_request', {
        p_registration_id: registrationId,
        p_decision: decision,
      });
      if (error) {
        throw error;
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: tripRequestsKey(tripId) });
      queryClient.invalidateQueries({ queryKey: organisedTripsKey(userId) });
      queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
      queryClient.invalidateQueries({ queryKey: tripsKey });
    },
  });
}

export function useSetAutoApprove(tripId: string, userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (autoApprove: boolean) => {
      const { error } = await supabase
        .from('trips')
        .update({ auto_approve: autoApprove })
        .eq('id', tripId);
      if (error) {
        throw error;
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: organisedTripsKey(userId) });
      queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
    },
  });
}

/** Groups a trip's registrations into the sections the requests screen shows. */
export function groupRequests(requests: TripRequest[]) {
  const by = (statuses: RegistrationStatus[]) =>
    requests.filter(r => statuses.includes(r.status));
  return {
    waiting: by(['requested']),
    approved: by(['approved']),
    paid: by(['paid']),
    waitlisted: by(['waitlisted']),
    closed: by(['rejected', 'cancelled', 'refunded']),
  };
}

export function pendingCount(
  trip: Pick<OrganisedTrip, 'registrations'>,
): number {
  return trip.registrations.filter(r => r.status === 'requested').length;
}
