import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { totalUnread, type DirectMessage, type InboxChat } from '../api';
import { DirectChatScreen } from '../DirectChatScreen';
import { inboxPreview } from '../InboxScreen';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/store', () => ({ useAppSelector: () => ({ id: 'priya' }) }));

const chat = (extra: Partial<InboxChat> = {}): InboxChat => ({
  chat_id: 'dm-1',
  trip_id: 'trip-1',
  trip_title: 'Spiti Valley Circuit',
  other_id: 'ananya',
  other_name: 'Ananya',
  last_body: 'See you in Manali',
  last_sender_id: 'ananya',
  last_at: '2026-12-17T09:00:00Z',
  unread: 2,
  can_send: true,
  blocked_by_me: false,
  request: 'none',
  ...extra,
});

let mockInbox: InboxChat[] = [];
let mockMessages: DirectMessage[] = [];
const mockSend = jest.fn();
const mockBlock = jest.fn();
const mockRespond = jest.fn();
jest.mock('../api', () => {
  const actual = jest.requireActual('../api');
  return {
    ...actual,
    useInbox: () => ({ data: mockInbox }),
    useDirectMessagesQuery: () => ({ data: mockMessages, isLoading: false }),
    useMarkDirectRead: jest.fn(),
    useSendDirectMutation: () =>
      require('@/testing/rtk').mockMutation(mockSend),
    useSetBlockedMutation: () =>
      require('@/testing/rtk').mockMutation(mockBlock),
    useChatStatusLive: jest.fn(),
    useRespondChatRequestMutation: () =>
      require('@/testing/rtk').mockMutation(mockRespond),
  };
});

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const renderDirect = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DirectChatScreen
        route={{
          key: 'DirectChat',
          name: 'DirectChat',
          params: {
            chatId: 'dm-1',
            name: 'Ananya',
            tripTitle: 'Spiti Valley Circuit',
          },
        }}
        navigation={{} as never}
      />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockInbox = [chat()];
  mockMessages = [];
});

describe('inbox helpers', () => {
  it('previews the last message and adds up unread counts', () => {
    expect(inboxPreview(chat(), 'priya')).toBe('See you in Manali');
    expect(inboxPreview(chat({ last_sender_id: 'priya' }), 'priya')).toBe(
      'You: See you in Manali',
    );
    expect(inboxPreview(chat({ last_body: null }), 'priya')).toBe(
      'No messages yet',
    );
    expect(totalUnread([chat(), chat({ chat_id: 'dm-2', unread: 3 })])).toBe(5);
    expect(totalUnread(undefined)).toBe(0);
    expect(inboxPreview(chat({ request: 'received' }), 'priya')).toBe(
      'Message request: See you in Manali',
    );
    expect(
      inboxPreview(chat({ request: 'sent', last_sender_id: 'priya' }), 'priya'),
    ).toBe('Request sent, waiting for reply');
  });
});

describe('DirectChatScreen', () => {
  // The first render compiles the screen, which can be slow on CI.
  jest.setTimeout(20_000);

  it('sends a private message', async () => {
    mockMessages = [
      {
        id: 1,
        chat_id: 'dm-1',
        sender_id: 'ananya',
        body: 'Riding the Himalayan?',
        created_at: '2026-12-17T09:00:00Z',
      },
    ];
    await renderDirect();
    expect(screen.getByText('Riding the Himalayan?')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Message'), 'Yes! ');
    await fireEvent.press(screen.getByLabelText('Send'));
    expect(mockSend).toHaveBeenCalledWith({ chatId: 'dm-1', body: 'Yes!' });
  });

  it('shows a closed chat without a message box', async () => {
    mockInbox = [chat({ can_send: false })];
    await renderDirect();
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.getByText(/This chat is closed/)).toBeTruthy();
  });

  it('lets you unblock someone you blocked', async () => {
    mockInbox = [chat({ can_send: false, blocked_by_me: true })];
    await renderDirect();
    expect(screen.getByText(/You blocked Ananya/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Unblock'));
    expect(mockBlock).toHaveBeenCalledWith({
      otherId: 'ananya',
      blocked: false,
    });
  });

  it('lets the receiver accept or decline a message request', async () => {
    mockInbox = [chat({ request: 'received', can_send: false })];
    await renderDirect();
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.getByText(/Ananya wants to chat with you/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Accept'));
    expect(mockRespond).toHaveBeenCalledWith({
      chatId: 'dm-1',
      accept: true,
      tripId: 'trip-1',
    });
    await fireEvent.press(screen.getByText('Decline'));
    expect(mockRespond).toHaveBeenLastCalledWith({
      chatId: 'dm-1',
      accept: false,
      tripId: 'trip-1',
    });
  });

  it('tells the sender to wait until the request is accepted', async () => {
    mockInbox = [chat({ request: 'sent', can_send: false })];
    await renderDirect();
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.getByText(/Request sent/)).toBeTruthy();
  });
});
