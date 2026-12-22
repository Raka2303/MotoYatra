import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ChatMessage } from '@/lib/database.types';
import { chatDayLabel, formatTime } from '@/lib/format';
import { chatAccess, groupChatPrompt, mergeMessages } from '../api';
import { ChatScreen, chatRows } from '../ChatScreen';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const mockUser = { id: 'rider-1' };
jest.mock('@/store', () => ({ useAppSelector: () => mockUser }));

let mockRegistration: { status: string; payment_due_at: string | null } | null;
jest.mock('@/features/trips/tripDetailsApi', () => ({
  useTripQuery: () => ({
    data: {
      id: 'trip-1',
      title: 'Spiti Valley Circuit',
      organiser_id: 'org-1',
      organiser: { display_name: 'Himalayan Riders' },
    },
  }),
  useMyRegistration: () => ({ data: mockRegistration, isLoading: false }),
}));

const mockOpen = jest.fn();
jest.mock('@/features/messages/api', () => ({
  useOpenDirectChatMutation: () =>
    require('@/testing/rtk').mockMutation(mockOpen),
}));

const mockSend = jest.fn();
let mockMessages: ChatMessage[] = [];
jest.mock('../api', () => {
  const actual = jest.requireActual('../api');
  return {
    ...actual,
    useChatMessagesQuery: () => ({ data: mockMessages, isLoading: false }),
    useSenderNames: () => ({ data: { 'rider-2': 'Arjun' } }),
    useMarkChatRead: jest.fn(),
    useSendMessageMutation: () =>
      require('@/testing/rtk').mockMutation(mockSend),
  };
});

const msg = (
  id: number,
  created_at: string,
  extra: Partial<ChatMessage> = {},
): ChatMessage => ({
  id,
  trip_id: 'trip-1',
  sender_id: 'rider-2',
  body: `Message ${id}`,
  kind: 'chat',
  created_at,
  ...extra,
});

const route = (announce?: boolean) => ({
  key: 'Chat',
  name: 'Chat' as const,
  params: { tripId: 'trip-1', title: 'Spiti Valley Circuit', announce },
});
const mockNavigate = jest.fn();
const navigation = { navigate: mockNavigate } as never;
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const renderChat = (announce?: boolean) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ChatScreen route={route(announce)} navigation={navigation} />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockUser.id = 'rider-1';
  mockRegistration = { status: 'paid', payment_due_at: null };
  mockMessages = [];
});

describe('chat helpers', () => {
  it('merges new messages in time order without duplicates', () => {
    const a = msg(1, '2026-12-17T10:00:00Z');
    const b = msg(2, '2026-12-17T10:05:00Z');
    const c = msg(3, '2026-12-17T10:02:00Z');
    const list = mergeMessages([a, b], [b, c]);
    expect(list.map(m => m.id)).toEqual([1, 3, 2]);
    expect(mergeMessages(list, [a])).toBe(list);
  });

  it('gives the group chat to the organiser and paid riders only', () => {
    expect(chatAccess(true, null)).toBe('full');
    expect(chatAccess(false, { status: 'paid' })).toBe('full');
    expect(chatAccess(false, { status: 'approved' })).toBe('none');
    expect(chatAccess(false, { status: 'requested' })).toBe('none');
    expect(chatAccess(false, null)).toBe('none');
  });

  it('prompts unpaid riders with their next booking step', () => {
    expect(groupChatPrompt({ status: 'approved' }).action).toEqual({
      label: 'Pay now',
      to: 'payment',
    });
    expect(groupChatPrompt({ status: 'requested' }).action).toBeUndefined();
    expect(groupChatPrompt({ status: 'waitlisted' }).action).toBeUndefined();
    expect(groupChatPrompt(null).action).toEqual({
      label: 'Book a seat',
      to: 'details',
    });
    expect(groupChatPrompt({ status: 'cancelled' }).action?.to).toBe('details');
  });

  it('labels days in India time and lists newest first', () => {
    const now = new Date('2026-12-17T10:00:00Z');
    expect(chatDayLabel('2026-12-17T01:00:00Z', now)).toBe('Today');
    // 20:00 UTC on the 16th is 1:30 am on the 17th in India.
    expect(chatDayLabel('2026-12-16T20:00:00Z', now)).toBe('Today');
    expect(chatDayLabel('2026-12-16T10:00:00Z', now)).toBe('Yesterday');
    expect(chatDayLabel('2026-12-10T10:00:00Z', now)).toBe('10 Dec');
    expect(formatTime('2026-12-17T10:00:00Z')).toBe('3:30 pm');

    const rows = chatRows(
      [msg(1, '2026-12-16T10:00:00Z'), msg(2, '2026-12-17T09:00:00Z')],
      now,
    );
    expect(rows.map(r => (r.type === 'day' ? r.label : r.message.id))).toEqual([
      2,
      'Today',
      1,
      'Yesterday',
    ]);
  });
});

describe('ChatScreen', () => {
  // The first render compiles the screen, which can be slow on CI.
  jest.setTimeout(20_000);

  it('lets a paid rider send a chat message', async () => {
    mockMessages = [
      msg(1, '2026-12-17T09:00:00Z', {
        sender_id: 'org-1',
        kind: 'announcement',
        body: 'Meet at 6 am',
      }),
      msg(2, '2026-12-17T09:05:00Z', { body: 'See you there' }),
    ];
    await renderChat();
    expect(screen.getByLabelText('Pinned announcement')).toBeTruthy();
    expect(screen.getByText('Arjun')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Message'), ' Hi all ');
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(mockSend).toHaveBeenCalledWith({
      tripId: 'trip-1',
      body: 'Hi all',
      kind: 'chat',
    });
    expect(
      screen.queryByText('Send as an announcement to all riders'),
    ).toBeNull();
  });

  it('opens a private chat when you tap a name', async () => {
    mockMessages = [msg(2, '2026-12-17T09:05:00Z', { body: 'See you there' })];
    mockOpen.mockReturnValue('dm-1');
    await renderChat();
    await fireEvent.press(screen.getByLabelText('Message Arjun privately'));
    expect(mockOpen).toHaveBeenCalledWith({
      tripId: 'trip-1',
      otherId: 'rider-2',
    });
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('DirectChat', {
        chatId: 'dm-1',
        name: 'Arjun',
        tripTitle: 'Spiti Valley Circuit',
      }),
    );
  });

  it('starts the organiser in announcement mode from "New announcement"', async () => {
    mockUser.id = 'org-1';
    mockRegistration = null;
    await renderChat(true);
    await fireEvent.changeText(
      screen.getByLabelText('Message'),
      'Pay by Friday',
    );
    await fireEvent.press(screen.getByLabelText('Send announcement'));
    expect(mockSend).toHaveBeenCalledWith({
      tripId: 'trip-1',
      body: 'Pay by Friday',
      kind: 'announcement',
    });
  });

  it('keeps riders who have not paid out, even approved ones', async () => {
    mockRegistration = {
      status: 'approved',
      payment_due_at: new Date(Date.now() + 3_600_000).toISOString(),
    };
    await renderChat();
    expect(screen.getByText(/riders who have paid for this trip/)).toBeTruthy();
    expect(screen.queryByLabelText('Message')).toBeNull();
  });
});
