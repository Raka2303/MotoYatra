/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest'),
);

jest.mock('react-native-config', () => ({
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_ANON_KEY: 'test-anon-key',
  APP_ENV: 'test',
}));

jest.mock('react-native-svg', () => {
  const React = require('react');
  const Stub = ({ children }) => React.createElement('Svg', null, children);
  return new Proxy(
    { __esModule: true, default: Stub },
    { get: (target, key) => target[key] ?? Stub },
  );
});

jest.mock('@react-native-community/datetimepicker', () => {
  const React = require('react');
  const Picker = () => React.createElement('DateTimePicker');
  return {
    __esModule: true,
    default: Picker,
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

jest.mock('react-native-razorpay', () => ({
  __esModule: true,
  default: { open: jest.fn() },
}));

// Firebase isn't configured in tests: push is unavailable unless a test mocks it.
jest.mock('@react-native-firebase/app', () => ({ getApps: () => [] }));
jest.mock('@react-native-firebase/messaging', () => ({
  AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 },
  getMessaging: jest.fn(),
  getToken: jest.fn(),
  deleteToken: jest.fn(),
  onMessage: jest.fn(() => () => {}),
  onNotificationOpenedApp: jest.fn(() => () => {}),
  onTokenRefresh: jest.fn(() => () => {}),
  getInitialNotification: jest.fn(async () => null),
  requestPermission: jest.fn(),
  setBackgroundMessageHandler: jest.fn(),
}));
