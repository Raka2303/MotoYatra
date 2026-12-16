import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Organiser,
  Profile,
  Registration,
  RegistrationStatus,
  Trip,
  TripCardData,
  TripPrivateDetails,
  TripStatus,
  UserRole,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { profileKey } from '@/features/profile/api';
import { tripsKey } from '@/features/trips/api';
import { tripKey } from '@/features/trips/tripDetailsApi';
import type { TripPayload } from './tripForm';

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
  | 'id'
  | 'name'
  | 'city'
  | 'phone'
  | 'bike_make'
  | 'bike_model'
  | 'bike_cc'
  | 'emergency_contact_name'
  | 'emergency_contact_phone'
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
          'id, status, requested_at, decided_at, paid_at, rider:profiles(id, name, city, phone, bike_make, bike_model, bike_cc, emergency_contact_name, emergency_contact_phone)',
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

export function useTripForEdit(tripId: string | undefined) {
  return useQuery({
    queryKey: ['trip-edit', tripId],
    enabled: !!tripId,
    queryFn: async () => {
      const [trip, priv] = await Promise.all([
        supabase
          .from('trips')
          .select('*, registrations(status)')
          .eq('id', tripId!)
          .single(),
        supabase
          .from('trip_private_details')
          .select('*')
          .eq('trip_id', tripId!)
          .maybeSingle(),
      ]);
      if (trip.error) {
        throw trip.error;
      }
      if (priv.error) {
        throw priv.error;
      }
      const { registrations, ...row } = trip.data as Trip &
        Pick<OrganisedTrip, 'registrations'>;
      return {
        trip: row as Trip,
        privateDetails: priv.data as TripPrivateDetails | null,
        bookedSeats: bookedCount({ registrations }),
        paidSeats: paidCount({ registrations }),
      };
    },
  });
}

export function useSaveTrip(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      tripId,
      payload,
      status,
    }: {
      tripId?: string;
      payload: TripPayload;
      status: TripStatus;
    }) => {
      const row = { ...payload.trip, status, organiser_id: userId };
      const result = tripId
        ? await supabase
            .from('trips')
            .update(row)
            .eq('id', tripId)
            .select('id')
            .single()
        : await supabase.from('trips').insert(row).select('id').single();
      if (result.error) {
        throw result.error;
      }
      const id = (result.data as { id: string }).id;
      const { error } = await supabase
        .from('trip_private_details')
        .upsert({ trip_id: id, ...payload.privateDetails });
      if (error) {
        throw error;
      }
      return id;
    },
    onSuccess: id => {
      queryClient.invalidateQueries({ queryKey: organisedTripsKey(userId) });
      queryClient.invalidateQueries({ queryKey: ['trip-edit', id] });
      queryClient.invalidateQueries({ queryKey: tripKey(id) });
      queryClient.invalidateQueries({ queryKey: tripsKey });
    },
  });
}

export function useSetTripStatus(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      tripId,
      status,
    }: {
      tripId: string;
      status: TripStatus;
    }) => {
      const { error } = await supabase
        .from('trips')
        .update({ status })
        .eq('id', tripId);
      if (error) {
        throw error;
      }
      return tripId;
    },
    onSuccess: tripId => {
      queryClient.invalidateQueries({ queryKey: organisedTripsKey(userId) });
      queryClient.invalidateQueries({ queryKey: tripKey(tripId) });
      queryClient.invalidateQueries({ queryKey: tripsKey });
    },
  });
}

/** Switches the app between rider and organiser screens. */
export function useSwitchMode(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (role: UserRole) => {
      const { error } = await supabase
        .from('profiles')
        .update({ role })
        .eq('id', userId);
      if (error) {
        throw error;
      }
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: profileKey(userId) }),
  });
}

export type TripTab = 'live' | 'drafts' | 'past';

/** Splits the organiser's trips into the Live, Drafts and Past tabs. */
export function tripTab(
  trip: Pick<Trip, 'status' | 'end_date'>,
  today: string,
): TripTab {
  if (trip.status === 'draft') {
    return 'drafts';
  }
  if (
    trip.status === 'completed' ||
    trip.status === 'cancelled' ||
    trip.end_date < today
  ) {
    return 'past';
  }
  return 'live';
}

const BOOKED: RegistrationStatus[] = ['approved', 'paid'];

export function bookedCount(
  trip: Pick<OrganisedTrip, 'registrations'>,
): number {
  return trip.registrations.filter(r => BOOKED.includes(r.status)).length;
}

export function paidCount(trip: Pick<OrganisedTrip, 'registrations'>): number {
  return trip.registrations.filter(r => r.status === 'paid').length;
}

/** The three numbers at the top of the organiser's trips screen. */
export function organiserStats(trips: OrganisedTrip[], today: string) {
  const live = trips.filter(t => tripTab(t, today) === 'live');
  return {
    liveTrips: live.length,
    seatsBooked: live.reduce((n, t) => n + bookedCount(t), 0),
    newRequests: live.reduce((n, t) => n + pendingCount(t), 0),
  };
}

export type PayoutRow = {
  tripId: string;
  title: string;
  startDate: string;
  endDate: string;
  riders: number;
  amountPaise: number;
  releaseDate: string;
  released: boolean;
};

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Money from paid riders, after commission. It's released to the organiser
 * 3 days after the trip ends. Until payments go live these are estimates.
 */
export function payoutRows(
  trips: OrganisedTrip[],
  commissionRate: number,
  today: string,
): PayoutRow[] {
  return trips
    .filter(t => t.status !== 'draft' && paidCount(t) > 0)
    .map(t => {
      const riders = paidCount(t);
      const releaseDate = addDays(t.end_date, 3);
      return {
        tripId: t.id,
        title: t.title,
        startDate: t.start_date,
        endDate: t.end_date,
        riders,
        amountPaise: Math.round(riders * t.price_paise * (1 - commissionRate)),
        releaseDate,
        released: releaseDate <= today,
      };
    })
    .sort((a, b) => (a.startDate < b.startDate ? 1 : -1));
}

export function useRenameOrganiser(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (displayName: string) => {
      const { error } = await supabase
        .from('organisers')
        .update({ display_name: displayName })
        .eq('profile_id', userId);
      if (error) {
        throw error;
      }
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: organiserKey(userId) }),
  });
}
