import { skipToken } from '@reduxjs/toolkit/query';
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
import { api, run } from '@/store/api';
import type { TripPayload } from './tripForm';

export type OrganisedTrip = TripCardData & {
  registrations: Pick<Registration, 'status'>[];
};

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

export type Decision = Extract<
  RegistrationStatus,
  'approved' | 'waitlisted' | 'rejected'
>;

export type TripForEdit = {
  trip: Trip;
  privateDetails: TripPrivateDetails | null;
  bookedSeats: number;
  paidSeats: number;
};

const organiserApi = api.injectEndpoints({
  endpoints: build => ({
    myOrganiser: build.query<Organiser | null, string>({
      queryFn: userId =>
        run(async () => {
          const { data, error } = await supabase
            .from('organisers')
            .select('*')
            .eq('profile_id', userId)
            .maybeSingle();
          if (error) {
            throw error;
          }
          return data as Organiser | null;
        }),
      providesTags: ['Organiser'],
    }),

    becomeOrganiser: build.mutation<
      Organiser,
      { userId: string; displayName: string }
    >({
      queryFn: ({ userId, displayName }) =>
        run(async () => {
          const { data, error } = await supabase
            .from('organisers')
            .insert({ profile_id: userId, display_name: displayName })
            .select()
            .single();
          if (error) {
            throw error;
          }
          return data as Organiser;
        }),
      invalidatesTags: ['Organiser'],
    }),

    renameOrganiser: build.mutation<
      void,
      { userId: string; displayName: string }
    >({
      queryFn: ({ userId, displayName }) =>
        run(async () => {
          const { error } = await supabase
            .from('organisers')
            .update({ display_name: displayName })
            .eq('profile_id', userId);
          if (error) {
            throw error;
          }
        }),
      invalidatesTags: ['Organiser'],
    }),

    organisedTrips: build.query<OrganisedTrip[], string>({
      queryFn: userId =>
        run(async () => {
          const { data, error } = await supabase
            .from('trips')
            .select('*, seats_left, registrations(status)')
            .eq('organiser_id', userId)
            .order('start_date', { ascending: true });
          if (error) {
            throw error;
          }
          return (data ?? []) as unknown as OrganisedTrip[];
        }),
      providesTags: ['OrganisedTrips'],
    }),

    tripRequests: build.query<TripRequest[], string>({
      queryFn: tripId =>
        run(async () => {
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
        }),
      providesTags: (_r, _e, tripId) => [{ type: 'TripRequests', id: tripId }],
    }),

    respondToRequest: build.mutation<
      void,
      { tripId: string; registrationId: string; decision: Decision }
    >({
      queryFn: ({ registrationId, decision }) =>
        run(async () => {
          const { error } = await supabase.rpc('respond_to_request', {
            p_registration_id: registrationId,
            p_decision: decision,
          });
          if (error) {
            throw error;
          }
        }),
      invalidatesTags: (_r, _e, { tripId }) => [
        { type: 'TripRequests', id: tripId },
        { type: 'Trip', id: tripId },
        'OrganisedTrips',
        'Trips',
      ],
    }),

    setAutoApprove: build.mutation<
      void,
      { tripId: string; autoApprove: boolean }
    >({
      queryFn: ({ tripId, autoApprove }) =>
        run(async () => {
          const { error } = await supabase
            .from('trips')
            .update({ auto_approve: autoApprove })
            .eq('id', tripId);
          if (error) {
            throw error;
          }
        }),
      invalidatesTags: (_r, _e, { tripId }) => [
        { type: 'Trip', id: tripId },
        'OrganisedTrips',
      ],
    }),

    tripForEdit: build.query<TripForEdit, string>({
      queryFn: tripId =>
        run(async () => {
          const [trip, priv] = await Promise.all([
            supabase
              .from('trips')
              .select('*, registrations(status)')
              .eq('id', tripId)
              .single(),
            supabase
              .from('trip_private_details')
              .select('*')
              .eq('trip_id', tripId)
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
        }),
      providesTags: (_r, _e, tripId) => [{ type: 'TripEdit', id: tripId }],
    }),

    saveTrip: build.mutation<
      string,
      {
        userId: string;
        tripId?: string;
        payload: TripPayload;
        status: TripStatus;
      }
    >({
      queryFn: ({ userId, tripId, payload, status }) =>
        run(async () => {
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
        }),
      invalidatesTags: id =>
        id
          ? [
              { type: 'TripEdit', id },
              { type: 'Trip', id },
              'OrganisedTrips',
              'Trips',
            ]
          : [],
    }),

    setTripStatus: build.mutation<
      string,
      { tripId: string; status: TripStatus }
    >({
      queryFn: ({ tripId, status }) =>
        run(async () => {
          const { error } = await supabase
            .from('trips')
            .update({ status })
            .eq('id', tripId);
          if (error) {
            throw error;
          }
          return tripId;
        }),
      invalidatesTags: (_r, _e, { tripId }) => [
        { type: 'Trip', id: tripId },
        { type: 'TripEdit', id: tripId },
        'OrganisedTrips',
        'Trips',
      ],
    }),

    /** Switches the app between rider and organiser screens. */
    switchMode: build.mutation<void, { userId: string; role: UserRole }>({
      queryFn: ({ userId, role }) =>
        run(async () => {
          const { error } = await supabase
            .from('profiles')
            .update({ role })
            .eq('id', userId);
          if (error) {
            throw error;
          }
        }),
      invalidatesTags: ['Profile'],
    }),
  }),
});

export const {
  useMyOrganiserQuery,
  useBecomeOrganiserMutation,
  useRenameOrganiserMutation,
  useOrganisedTripsQuery,
  useTripRequestsQuery,
  useRespondToRequestMutation,
  useSetAutoApproveMutation,
  useTripForEditQuery,
  useSaveTripMutation,
  useSetTripStatusMutation,
  useSwitchModeMutation,
} = organiserApi;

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

export function useMyOrganiser(userId: string) {
  return useMyOrganiserQuery(userId || skipToken);
}

export function useOrganisedTrips(userId: string) {
  return useOrganisedTripsQuery(userId || skipToken);
}

export function useTripForEdit(tripId: string | undefined) {
  return useTripForEditQuery(tripId ?? skipToken);
}
