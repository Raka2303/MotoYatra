import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import type { InboxChat } from '@/features/messages/api';
import { TripChatsScreen } from '../TripChatsScreen';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/store', () => ({ useAppSelector: () => ({ id: 'org-1' }) }));
jest.mock('@/features/chat/api', () => ({
  useUnreadCounts: () => ({ data: { 'trip-1': 4 } }),
}));

const chat = (extra: Partial<InboxChat>): InboxChat => ({
  chat_id: 'dm-1',
  trip_id: 'trip-1',
  trip_title: 'Spiti Valley Circuit',
  other_id: 'priya',
  other_name: 'Priya Nair',
  last_body: 'Is the rental bike available?',
  last_sender_id: 'priya',
  last_at: '2026-12-17T09:00:00Z',
  unread: 1,
  can_send: true,
  blocked_by_me: false,
  request: 'none',
  ...extra,
});

jest.mock('@/features/messages/api', () => ({
  useInbox: () => ({
    data: [
      chat({}),
      chat({ chat_id: 'dm-2', trip_id: 'trip-2', other_name: 'Rohan' }),
    ],
    isLoading: false,
    isRefetching: false,
    refetch: jest.fn(),
  }),
  useInboxLive: jest.fn(),
}));

const navigate = jest.fn();
const renderScreen = () =>
  render(
    <TripChatsScreen
      route={{
        key: 'TripChats',
        name: 'TripChats',
        params: { tripId: 'trip-1', title: 'Spiti Valley Circuit' },
      }}
      navigation={{ navigate } as never}
    />,
  );

describe('TripChatsScreen', () => {
  jest.setTimeout(20_000);

  it('puts the group chat first and lists only this trip’s private chats', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Group chat, 4 unread')).toBeTruthy();
    expect(screen.getByText('Priya Nair')).toBeTruthy();
    expect(screen.queryByText('Rohan')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Group chat, 4 unread'));
    expect(navigate).toHaveBeenCalledWith('Chat', {
      tripId: 'trip-1',
      title: 'Spiti Valley Circuit',
    });

    await fireEvent.press(screen.getByText('Priya Nair'));
    expect(navigate).toHaveBeenCalledWith('DirectChat', {
      chatId: 'dm-1',
      name: 'Priya Nair',
      tripTitle: 'Spiti Valley Circuit',
    });
  });
});
