import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { TripRider } from '../api';
import { riderMeta, TripRidersScreen } from '../TripRidersScreen';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/store', () => ({ useAppSelector: () => ({ id: 'arjun' }) }));
jest.mock('@/features/chat/api', () => ({
  useUnreadCounts: () => ({ data: {} }),
}));
jest.mock('@/features/trips/tripDetailsApi', () => ({
  useTrip: () => ({
    data: {
      id: 'trip-1',
      title: 'Spiti Valley Circuit',
      organiser_id: 'org-1',
      organiser: { display_name: 'Himalayan Riders Co.' },
    },
  }),
}));

const rider = (extra: Partial<TripRider>): TripRider => ({
  rider_id: 'r',
  first_name: 'Rider',
  city: 'Pune',
  bike: 'Scram 411',
  paid: true,
  chat_id: null,
  state: 'none',
  request_body: null,
  request_at: null,
  ...extra,
});

const mockRiders: TripRider[] = [
  rider({
    rider_id: 'karan',
    first_name: 'Karan',
    city: 'Chandigarh',
    state: 'received',
    chat_id: 'dm-k',
    request_body: 'Meet at Zirakpur on the 5th?',
    request_at: '2026-12-17T09:00:00Z',
  }),
  rider({
    rider_id: 'ananya',
    first_name: 'Ananya',
    state: 'chat',
    chat_id: 'dm-a',
  }),
  rider({ rider_id: 'vikram', first_name: 'Vikram' }),
  rider({
    rider_id: 'pooja',
    first_name: 'Pooja',
    state: 'sent',
    chat_id: 'dm-p',
  }),
  rider({
    rider_id: 'rohan',
    first_name: 'Rohan',
    paid: false,
    state: 'locked',
  }),
];
const mockRespond = jest.fn();
const mockSendRequest = jest.fn();
jest.mock('../api', () => ({
  useTripRiders: () => ({ data: mockRiders, isLoading: false }),
  useInbox: () => ({ data: [] }),
  useChatStatusLive: jest.fn(),
  useOpenDirectChat: () => ({ mutate: jest.fn(), isPending: false }),
  useRespondChatRequest: () => ({ mutate: mockRespond, isPending: false }),
  useSendChatRequest: () => ({
    mutate: mockSendRequest,
    isPending: false,
    reset: jest.fn(),
  }),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const navigate = jest.fn();
const renderRiders = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <TripRidersScreen
        route={{
          key: 'TripRiders',
          name: 'TripRiders',
          params: { tripId: 'trip-1', title: 'Spiti Valley Circuit' },
        }}
        navigation={{ navigate, setOptions: jest.fn() } as never}
      />
    </SafeAreaProvider>,
  );

beforeEach(() => jest.clearAllMocks());

describe('TripRidersScreen', () => {
  jest.setTimeout(20_000);

  it('shows requests, the organiser and fellow riders by state', async () => {
    await renderRiders();
    expect(
      screen.getByText('Spiti Valley Circuit · 6 riders incl. you'),
    ).toBeTruthy();
    expect(screen.getByText('MESSAGE REQUESTS')).toBeTruthy();
    expect(screen.getByText('Meet at Zirakpur on the 5th?')).toBeTruthy();
    expect(
      screen.getByText("Karan can't message you again until you accept."),
    ).toBeTruthy();
    expect(screen.getByText('Himalayan Riders Co.')).toBeTruthy();
    expect(screen.getByText('Chatting')).toBeTruthy();
    expect(screen.getByText('Request sent, waiting for reply')).toBeTruthy();
    expect(
      screen.getByText('Payment pending: can chat once paid'),
    ).toBeTruthy();
    expect(screen.getByLabelText("Can't message until payment")).toBeTruthy();
  });

  it('accepts a request and opens the chat', async () => {
    await renderRiders();
    await fireEvent.press(screen.getByText('Accept & reply'));
    expect(mockRespond).toHaveBeenCalledWith(
      { chatId: 'dm-k', accept: true, tripId: 'trip-1' },
      expect.anything(),
    );
    mockRespond.mock.calls[0][1].onSuccess();
    expect(navigate).toHaveBeenCalledWith('DirectChat', {
      chatId: 'dm-k',
      name: 'Karan',
      tripTitle: 'Spiti Valley Circuit',
    });
  });

  it('sends a first message as a request', async () => {
    await renderRiders();
    await fireEvent.press(screen.getByLabelText('Send chat request to Vikram'));
    expect(screen.getByText('Message Vikram')).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText('Your first message'),
      'Ride together from Manali?',
    );
    await fireEvent.press(screen.getByText('Send request'));
    expect(mockSendRequest).toHaveBeenCalledWith(
      { otherId: 'vikram', body: 'Ride together from Manali?' },
      expect.anything(),
    );
  });

  it('opens an accepted chat', async () => {
    await renderRiders();
    await fireEvent.press(screen.getByLabelText('Chat with Ananya'));
    expect(navigate).toHaveBeenCalledWith('DirectChat', {
      chatId: 'dm-a',
      name: 'Ananya',
      tripTitle: 'Spiti Valley Circuit',
    });
  });

  it('formats city and bike', () => {
    expect(riderMeta({ city: 'Pune', bike: null })).toBe('Pune');
    expect(riderMeta({ city: 'Goa', bike: 'Scram 411' })).toBe(
      'Goa · Scram 411',
    );
  });
});
