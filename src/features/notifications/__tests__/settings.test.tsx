import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Linking } from 'react-native';
import { NotificationSettingsScreen } from '../NotificationSettingsScreen';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/store', () => ({
  useAppSelector: () => ({ id: 'user-1' }),
}));

const mockSetPref = jest.fn();
let mockPrefs: Record<string, boolean> | undefined;
jest.mock('../api', () => ({
  DEFAULT_PREFS: {
    trip_updates: true,
    payment_reminders: true,
    announcements: true,
    group_messages: true,
    private_messages: true,
  },
  useNotificationPrefsQuery: () => ({ data: mockPrefs }),
  useSetNotificationPrefMutation: () =>
    require('@/testing/rtk').mockMutation(mockSetPref),
}));

const mockHasPermission = jest.fn(async () => true);
jest.mock('../push', () => ({
  push: {
    isAvailable: () => true,
    hasPermission: () => mockHasPermission(),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockPrefs = undefined;
  mockHasPermission.mockResolvedValue(true);
});

describe('NotificationSettingsScreen', () => {
  it('shows every setting, on by default', async () => {
    await render(<NotificationSettingsScreen />);
    await act(async () => {});
    for (const label of [
      'Trip updates',
      'Payment reminders',
      'Announcements',
      'Group chat messages',
      'Private messages & chat requests',
    ]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByTestId('pref-group_messages').props.value).toBe(true);
    expect(screen.queryByTestId('phone-off-card')).toBeNull();
  });

  it('shows saved settings and saves a change', async () => {
    mockPrefs = {
      trip_updates: true,
      payment_reminders: true,
      announcements: true,
      group_messages: false,
      private_messages: true,
    };
    await render(<NotificationSettingsScreen />);
    await act(async () => {});
    expect(screen.getByTestId('pref-group_messages').props.value).toBe(false);
    await fireEvent.press(screen.getByLabelText('Group chat messages'));
    expect(mockSetPref).toHaveBeenCalledWith({
      userId: 'user-1',
      key: 'group_messages',
      value: true,
    });
  });

  it('warns when the phone blocks notifications and opens settings', async () => {
    mockHasPermission.mockResolvedValue(false);
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<NotificationSettingsScreen />);
    await act(async () => {});
    expect(
      screen.getByText('Notifications are off on this phone'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText('Open settings'));
    expect(open).toHaveBeenCalled();
  });
});
