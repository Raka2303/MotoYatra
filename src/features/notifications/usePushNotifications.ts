import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { navigationRef } from '@/navigation/navigationRef';
import { useAppDispatch } from '@/store';
import { api } from '@/store/api';
import { useRegisterDeviceTokenMutation } from './api';
import { bannerShown } from './notificationsSlice';
import { push, type PushData } from './push';
import { isViewing, screenForNotification, staleTags } from './routes';

/** Opens the screen a notification points to. False if navigation isn't ready yet. */
export function openNotification(data: PushData): boolean {
  if (!navigationRef.isReady()) {
    return false;
  }
  const screens = navigationRef.getRootState()?.routeNames ?? [];
  const target = screenForNotification(data, screens);
  if (target) {
    (navigationRef.navigate as (name: string, params?: object) => void)(
      target.name,
      target.params,
    );
  }
  return true;
}

/** Opens a notification once navigation is ready (on a cold start it may not be yet). */
function openWhenReady(data: PushData, tries = 20) {
  if (!openNotification(data) && tries > 0) {
    setTimeout(() => openWhenReady(data, tries - 1), 250);
  }
}

/**
 * While signed in: asks to show notifications, links this phone to the
 * account, shows a banner for notifications that arrive while the app is
 * open, and opens the right screen when one is tapped.
 */
export function usePushNotifications(userId: string) {
  const dispatch = useAppDispatch();
  const [registerToken] = useRegisterDeviceTokenMutation();
  const registered = useRef<string | null>(null);

  useEffect(() => {
    if (!push.isAvailable()) {
      return;
    }
    let active = true;
    const register = (token: string) => {
      if (token !== registered.current) {
        registered.current = token;
        registerToken(token);
      }
    };
    (async () => {
      if (!(await push.requestPermission()) || !active) {
        return;
      }
      const token = await push.getToken();
      if (token && active) {
        register(token);
      }
    })().catch(() => {
      // No Google Play services, offline, ...: carry on without push.
    });

    const stop = [
      push.onTokenRefresh(token => register(token)),
      push.onForegroundMessage(message => {
        dispatch(api.util.invalidateTags(staleTags(message.data)));
        if (!isViewing(message.data, navigationRef.getCurrentRoute())) {
          dispatch(bannerShown(message));
        }
      }),
      push.onOpened(message => openWhenReady(message.data)),
    ];
    // Back from the phone's settings with notifications now allowed: register.
    const appState = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        return;
      }
      push
        .hasPermission()
        .then(allowed => (allowed ? push.getToken() : null))
        .then(token => {
          if (token && active) {
            register(token);
          }
        })
        .catch(() => {});
    });
    push
      .initialMessage()
      .then(message => {
        if (message && active) {
          openWhenReady(message.data);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      stop.forEach(unsubscribe => unsubscribe());
      appState.remove();
    };
  }, [userId, dispatch, registerToken]);
}
