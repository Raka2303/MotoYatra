import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { InAppBanner } from '../InAppBanner';
import {
  bannerHidden,
  bannerShown,
  notificationsReducer,
} from '../notificationsSlice';
import type { PushMessage } from '../push';
import { usePushNotifications } from '../usePushNotifications';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const mockRegister = jest.fn();
jest.mock('../api', () => ({
  useRegisterDeviceTokenMutation: () =>
    require('@/testing/rtk').mockMutation(mockRegister),
}));

const mockNavigate = jest.fn();
let mockRoute: { name: string; params?: object } | undefined;
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => true,
    getRootState: () => ({ routeNames: ['Tabs', 'Chat', 'Payment'] }),
    getCurrentRoute: () => mockRoute,
    navigate: (...args: unknown[]) => mockNavigate(...args),
  },
}));

const listeners: {
  foreground?: (m: PushMessage) => void;
  opened?: (m: PushMessage) => void;
} = {};
const mockPush = {
  isAvailable: jest.fn(() => true),
  requestPermission: jest.fn(async () => true),
  getToken: jest.fn(async () => 'phone-token'),
  onTokenRefresh: jest.fn(() => () => {}),
  onForegroundMessage: jest.fn((l: (m: PushMessage) => void) => {
    listeners.foreground = l;
    return () => {};
  }),
  onOpened: jest.fn((l: (m: PushMessage) => void) => {
    listeners.opened = l;
    return () => {};
  }),
  initialMessage: jest.fn(async (): Promise<PushMessage | null> => null),
};
jest.mock('../push', () => ({
  get push() {
    return mockPush;
  },
}));

function makeStore() {
  return configureStore({
    reducer: {
      notifications: notificationsReducer,
      // The hook invalidates cached data; a stub api slice is enough here.
      api: (state = {}) => state,
    },
  });
}

function Harness() {
  usePushNotifications('user-1');
  return <InAppBanner />;
}

async function renderHarness(store = makeStore()) {
  await render(
    <Provider store={store}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 800 },
          insets: { top: 40, left: 0, right: 0, bottom: 0 },
        }}
      >
        <Harness />
      </SafeAreaProvider>
    </Provider>,
  );
  return store;
}

const chatMessage: PushMessage = {
  title: 'Spiti loop',
  body: 'Priya: Fuel stop at Kaza',
  data: { type: 'group_message', tripId: 't1', tripTitle: 'Spiti loop' },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRoute = { name: 'Tabs' };
});

describe('push notifications', () => {
  it('asks permission and links this phone to the account', async () => {
    await renderHarness();
    await act(async () => {});
    expect(mockPush.requestPermission).toHaveBeenCalled();
    expect(mockRegister).toHaveBeenCalledWith('phone-token');
  });

  it('does not register when notifications are not allowed', async () => {
    mockPush.requestPermission.mockResolvedValueOnce(false);
    await renderHarness();
    await act(async () => {});
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it('shows a banner for a message that arrives while the app is open', async () => {
    await renderHarness();
    await act(async () => listeners.foreground?.(chatMessage));
    expect(screen.getByText('Priya: Fuel stop at Kaza')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('in-app-banner'));
    expect(mockNavigate).toHaveBeenCalledWith('Chat', {
      tripId: 't1',
      title: 'Spiti loop',
    });
    expect(screen.queryByTestId('in-app-banner')).toBeNull();
  });

  it('shows no banner when that chat is already open', async () => {
    mockRoute = { name: 'Chat', params: { tripId: 't1' } };
    await renderHarness();
    await act(async () => listeners.foreground?.(chatMessage));
    expect(screen.queryByTestId('in-app-banner')).toBeNull();
  });

  it('opens the right screen when a notification is tapped', async () => {
    await renderHarness();
    await act(async () =>
      listeners.opened?.({
        title: 'Your seat is waiting',
        body: 'Pay soon',
        data: { type: 'payment_reminder', tripId: 't9' },
      }),
    );
    expect(mockNavigate).toHaveBeenCalledWith('Payment', { tripId: 't9' });
  });

  it('opens the notification that launched the app', async () => {
    mockPush.initialMessage.mockResolvedValueOnce(chatMessage);
    await renderHarness();
    await act(async () => {});
    expect(mockNavigate).toHaveBeenCalledWith('Chat', {
      tripId: 't1',
      title: 'Spiti loop',
    });
  });

  it('does nothing without Firebase', async () => {
    mockPush.isAvailable.mockReturnValueOnce(false);
    await renderHarness();
    await act(async () => {});
    expect(mockPush.requestPermission).not.toHaveBeenCalled();
  });
});

describe('banner state', () => {
  it('hides only the banner that timed out', () => {
    let state = notificationsReducer(undefined, bannerShown(chatMessage));
    const first = state.banner!.id;
    state = notificationsReducer(state, bannerShown(chatMessage));
    state = notificationsReducer(state, bannerHidden(first));
    expect(state.banner).not.toBeNull();
    state = notificationsReducer(state, bannerHidden(state.banner!.id));
    expect(state.banner).toBeNull();
  });
});
