import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { api, run } from '@/store/api';
import { push } from './push';

const notificationsApi = api.injectEndpoints({
  endpoints: build => ({
    /** Links this phone to the signed-in account, so it gets their notifications. */
    registerDeviceToken: build.mutation<null, string>({
      queryFn: token =>
        run(async () => {
          const { error } = await supabase.rpc('register_device_token', {
            p_token: token,
            p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
          });
          if (error) {
            throw error;
          }
          return null;
        }),
    }),
  }),
});

export const { useRegisterDeviceTokenMutation } = notificationsApi;

/**
 * Before signing out: stop sending this account's notifications to this
 * phone. Never blocks signing out.
 */
export async function forgetThisDevice(): Promise<void> {
  try {
    const token = push.isAvailable() ? await push.getToken() : null;
    if (token) {
      await supabase.rpc('unregister_device_token', { p_token: token });
      await push.deleteToken();
    }
  } catch {
    // Offline or no Firebase: the server drops dead tokens on its own.
  }
}
