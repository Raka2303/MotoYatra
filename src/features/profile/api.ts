import { skipToken } from '@reduxjs/toolkit/query';
import type { Profile, UserRole } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { api, run } from '@/store/api';

export type ProfileInput = Pick<
  Profile,
  | 'name'
  | 'city'
  | 'bike_make'
  | 'bike_model'
  | 'bike_cc'
  | 'emergency_contact_name'
  | 'emergency_contact_phone'
>;

export type SignUpInput = ProfileInput & {
  role: UserRole;
  /** Required for organisers: the club or company name riders see. */
  organiserName?: string;
};

const profileApi = api.injectEndpoints({
  endpoints: build => ({
    myProfile: build.query<Profile | null, string>({
      queryFn: userId =>
        run(async () => {
          const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .maybeSingle<Profile>();
          if (error) {
            throw error;
          }
          return data;
        }),
      providesTags: ['Profile'],
    }),

    /** Updates an existing profile. The role can't be changed here. */
    saveProfile: build.mutation<
      Profile,
      { userId: string; input: Partial<ProfileInput> }
    >({
      queryFn: ({ userId, input }) =>
        run(async () => {
          const { data, error } = await supabase
            .from('profiles')
            .update(input)
            .eq('id', userId)
            .select()
            .single<Profile>();
          if (error) {
            throw error;
          }
          return data;
        }),
      async onQueryStarted({ userId }, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(profileApi.util.upsertQueryData('myProfile', userId, data));
      },
    }),

    /** First-time setup: creates the profile with its role, and the organiser record for organisers. */
    completeSignUp: build.mutation<
      Profile,
      { userId: string; phone: string | undefined; input: SignUpInput }
    >({
      queryFn: ({ userId, phone, input: { organiserName, ...input } }) =>
        run(async () => {
          const { data, error } = await supabase
            .from('profiles')
            .insert({ id: userId, phone: phone ?? null, ...input })
            .select()
            .single<Profile>();
          if (error) {
            throw error;
          }
          if (input.role === 'organiser') {
            const { error: orgError } = await supabase
              .from('organisers')
              .insert({
                profile_id: userId,
                display_name: organiserName ?? input.name,
              });
            if (orgError) {
              throw orgError;
            }
          }
          return data;
        }),
      async onQueryStarted({ userId }, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(profileApi.util.upsertQueryData('myProfile', userId, data));
      },
      invalidatesTags: ['Organiser'],
    }),
  }),
});

export const {
  useMyProfileQuery,
  useSaveProfileMutation,
  useCompleteSignUpMutation,
} = profileApi;

export function useMyProfile(userId: string) {
  return useMyProfileQuery(userId || skipToken);
}
