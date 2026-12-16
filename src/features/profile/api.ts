import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Profile } from '@/lib/database.types';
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

export function useSaveProfile(userId: string, phone: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ProfileInput) => {
      const { data, error } = await supabase
        .from('profiles')
        .upsert({ id: userId, phone: phone ?? null, ...input })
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
