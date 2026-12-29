import { getApps } from '@react-native-firebase/app';
import {
  AuthorizationStatus,
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  hasPermission,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';

/** What the server puts in a notification's data (all strings). */
export type PushData = Record<string, string>;

export type PushMessage = {
  title: string;
  body: string;
  data: PushData;
};

/**
 * Firebase messaging, or null when this build has no Firebase config
 * (google-services.json / GoogleService-Info.plist), so the app runs without
 * push instead of crashing.
 */
function messaging() {
  try {
    return getApps().length ? getMessaging() : null;
  } catch {
    return null;
  }
}

type RemoteMessage = Parameters<Parameters<typeof onMessage>[1]>[0];

function toMessage(m: RemoteMessage): PushMessage {
  const data: PushData = {};
  for (const [key, value] of Object.entries(m.data ?? {})) {
    data[key] = typeof value === 'string' ? value : JSON.stringify(value);
  }
  return {
    title: m.notification?.title ?? '',
    body: m.notification?.body ?? '',
    data,
  };
}

export const push = {
  isAvailable: () => messaging() !== null,

  /** Asks to show notifications. True when allowed. */
  async requestPermission(): Promise<boolean> {
    const m = messaging();
    if (!m) {
      return false;
    }
    if (Platform.OS === 'android') {
      if (Number(Platform.Version) < 33) {
        return true;
      }
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      return result === PermissionsAndroid.RESULTS.GRANTED;
    }
    const status = await requestPermission(m);
    return (
      status === AuthorizationStatus.AUTHORIZED ||
      status === AuthorizationStatus.PROVISIONAL
    );
  },

  /** Whether this phone currently lets the app show notifications. */
  async hasPermission(): Promise<boolean> {
    const m = messaging();
    if (!m) {
      return false;
    }
    if (Platform.OS === 'android') {
      if (Number(Platform.Version) < 33) {
        return true;
      }
      return PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
    }
    const status = await hasPermission(m);
    return (
      status === AuthorizationStatus.AUTHORIZED ||
      status === AuthorizationStatus.PROVISIONAL
    );
  },

  async getToken(): Promise<string | null> {
    const m = messaging();
    return m ? getToken(m) : null;
  },

  /** Forget this phone's token, so a new one is issued at the next sign-in. */
  async deleteToken(): Promise<void> {
    const m = messaging();
    if (m) {
      await deleteToken(m);
    }
  },

  onTokenRefresh(listener: (token: string) => void): () => void {
    const m = messaging();
    return m ? onTokenRefresh(m, listener) : () => {};
  },

  /** A notification arrived while the app is open (the system shows nothing). */
  onForegroundMessage(listener: (message: PushMessage) => void): () => void {
    const m = messaging();
    return m ? onMessage(m, remote => listener(toMessage(remote))) : () => {};
  },

  /** The person tapped a notification while the app was in the background. */
  onOpened(listener: (message: PushMessage) => void): () => void {
    const m = messaging();
    return m
      ? onNotificationOpenedApp(m, remote => listener(toMessage(remote)))
      : () => {};
  },

  /** The notification that launched the app from closed, if any. */
  async initialMessage(): Promise<PushMessage | null> {
    const m = messaging();
    const remote = m ? await getInitialNotification(m) : null;
    return remote ? toMessage(remote) : null;
  },

  /**
   * Call once at startup (index.js). The system shows notifications by
   * itself while the app is in the background; this only stops Firebase
   * warning that no handler is set.
   */
  registerBackgroundHandler() {
    const m = messaging();
    if (m) {
      setBackgroundMessageHandler(m, async () => {});
    }
  },
};
