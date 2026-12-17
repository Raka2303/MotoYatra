import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Profile, UserRole } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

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

export const profileKey = (userId: string) => ['profile', userId] as const;

export function useMyProfile(userId: string) {
  return useQuery({
    queryKey: profileKey(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle<Profile>();
      if (error) {
        throw error;
      }
      return data;
    },
  });
}

/** Updates an existing profile. The role can't be changed here. */
export function useSaveProfile(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<ProfileInput>) => {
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
    },
    onSuccess: data => queryClient.setQueryData(profileKey(userId), data),
  });
}

export type SignUpInput = ProfileInput & {
  role: UserRole;
  /** Required for organisers: the club or company name riders see. */
  organiserName?: string;
};

/** First-time setup: creates the profile with its role, and the organiser record for organisers. */
export function useCompleteSignUp(userId: string, phone: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ organiserName, ...input }: SignUpInput) => {
      const { data, error } = await supabase
        .from('profiles')
        .insert({ id: userId, phone: phone ?? null, ...input })
        .select()
        .single<Profile>();
      if (error) {
        throw error;
      }
      if (input.role === 'organiser') {
        const { error: orgError } = await supabase.from('organisers').insert({
          profile_id: userId,
          display_name: organiserName ?? input.name,
        });
        if (orgError) {
          throw orgError;
        }
      }
      return data;
    },
    onSuccess: data => {
      queryClient.invalidateQueries({ queryKey: ['organiser', userId] });
      queryClient.setQueryData(profileKey(userId), data);
    },
  });
}
