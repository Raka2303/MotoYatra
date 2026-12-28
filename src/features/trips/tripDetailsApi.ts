import { skipToken } from '@reduxjs/toolkit/query';
import type {
  Registration,
  TripCardData,
  TripPrivateDetails,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { api, run } from '@/store/api';

export type TripDetails = TripCardData & {
  organiser: { display_name: string; kyc_status: string } | null;
};

const tripDetailsApi = api.injectEndpoints({
  endpoints: build => ({
    trip: build.query<TripDetails, string>({
      queryFn: tripId =>
        run(async () => {
          const { data, error } = await supabase
            .from('trips')
            .select(
              '*, seats_left, organiser:organisers(display_name, kyc_status)',
            )
            .eq('id', tripId)
            .single();
          if (error) {
            throw error;
          }
          return data as unknown as TripDetails;
        }),
      providesTags: (_r, _e, tripId) => [{ type: 'Trip', id: tripId }],
    }),

    myRegistration: build.query<
      Registration | null,
      { tripId: string; userId: string }
    >({
      queryFn: ({ tripId, userId }) =>
        run(async () => {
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
        }),
      providesTags: (_r, _e, { tripId }) => [
        { type: 'Registration', id: tripId },
      ],
    }),

    /** Returns the private details only when the database allows it (organiser or paid rider). */
    privateDetails: build.query<TripPrivateDetails | null, string>({
      queryFn: tripId =>
        run(async () => {
          const { data, error } = await supabase
            .from('trip_private_details')
            .select('*')
            .eq('trip_id', tripId)
            .maybeSingle();
          if (error) {
            throw error;
          }
          return data as TripPrivateDetails | null;
        }),
      providesTags: (_r, _e, tripId) => [
        { type: 'PrivateDetails', id: tripId },
      ],
    }),

    requestToJoin: build.mutation<Registration, string>({
      queryFn: tripId =>
        run(async () => {
          const { data, error } = await supabase.rpc('request_to_join', {
            p_trip_id: tripId,
          });
          if (error) {
            throw error;
          }
          return data as Registration;
        }),
      invalidatesTags: (_r, _e, tripId) => [
        { type: 'Registration', id: tripId },
        { type: 'Trip', id: tripId },
        'Trips',
        'MyTrips',
      ],
    }),
  }),
});

export const {
  useTripQuery,
  useMyRegistrationQuery,
  usePrivateDetailsQuery,
  useRequestToJoinMutation,
} = tripDetailsApi;

export function useMyRegistration(tripId: string, userId: string) {
  return useMyRegistrationQuery(userId ? { tripId, userId } : skipToken);
}

/** Only fetched when `enabled` (the organiser or a paid rider). */
export function usePrivateDetails(tripId: string, enabled: boolean) {
  return usePrivateDetailsQuery(enabled ? tripId : skipToken);
}
