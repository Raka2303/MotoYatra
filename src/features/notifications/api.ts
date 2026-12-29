import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { api, run } from '@/store/api';
import { push } from './push';

export type NotificationPrefs = {
  trip_updates: boolean;
  payment_reminders: boolean;
  announcements: boolean;
  group_messages: boolean;
  private_messages: boolean;
};

/** Everything is on until the person changes it. */
export const DEFAULT_PREFS: NotificationPrefs = {
  trip_updates: true,
  payment_reminders: true,
  announcements: true,
  group_messages: true,
  private_messages: true,
};

const PREF_COLUMNS =
  'trip_updates, payment_reminders, announcements, group_messages, private_messages';

const notificationsApi = api.injectEndpoints({
  endpoints: build => ({
    /** The signed-in person's notification settings. */
    notificationPrefs: build.query<NotificationPrefs, string>({
      queryFn: userId =>
        run(async () => {
          const { data, error } = await supabase
            .from('notification_prefs')
            .select(PREF_COLUMNS)
            .eq('profile_id', userId)
            .maybeSingle();
          if (error) {
            throw error;
          }
          return { ...DEFAULT_PREFS, ...(data ?? {}) };
        }),
      providesTags: ['NotificationPrefs'],
    }),
    /** Turns one setting on or off. The switch moves at once and flips back if saving fails. */
    setNotificationPref: build.mutation<
      null,
      { userId: string; key: keyof NotificationPrefs; value: boolean }
    >({
      queryFn: ({ userId, key, value }) =>
        run(async () => {
          const { error } = await supabase
            .from('notification_prefs')
            .upsert({ profile_id: userId, [key]: value });
          if (error) {
            throw error;
          }
          return null;
        }),
      async onQueryStarted(
        { userId, key, value },
        { dispatch, queryFulfilled },
      ) {
        const patch = dispatch(
          notificationsApi.util.updateQueryData(
            'notificationPrefs',
            userId,
            prefs => {
              prefs[key] = value;
            },
          ),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),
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

export const {
  useRegisterDeviceTokenMutation,
  useNotificationPrefsQuery,
  useSetNotificationPrefMutation,
} = notificationsApi;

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
