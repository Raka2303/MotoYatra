import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { TripRider } from '@/features/messages/api';
import { riderMeta, YourTripScreen } from '../YourTripScreen';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/store', () => ({ useAppSelector: () => ({ id: 'arjun' }) }));
const mockOpenGroupChat = jest.fn();
jest.mock('@/features/chat/useOpenGroupChat', () => ({
  useOpenGroupChat: () => mockOpenGroupChat,
}));
jest.mock('@/features/chat/api', () => ({
  ...jest.requireActual('@/features/chat/api'),
  useUnreadCounts: () => ({ data: {} }),
}));
let mockRegistration: { status: string; payment_due_at: null } | null = null;
jest.mock('../tripDetailsApi', () => ({
  useTripQuery: () => ({
    data: {
      id: 'trip-1',
      title: 'Spiti Valley Circuit',
      route_summary: 'Manali → Kaza → Shimla',
      start_date: '2027-06-06',
      end_date: '2027-06-14',
      distance_km: 1250,
      seats: 14,
      seats_left: 5,
      organiser_id: 'org-1',
      organiser: { display_name: 'Himalayan Riders Co.' },
    },
    isLoading: false,
  }),
  useMyRegistration: () => ({ data: mockRegistration, isLoading: false }),
  usePrivateDetails: () => ({
    data:
      mockRegistration?.status === 'paid'
        ? { meeting_point_name: 'Mall Road, Manali' }
        : null,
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
jest.mock('@/features/messages/api', () => ({
  useTripRiders: (_tripId: string, enabled: boolean) => ({
    data: enabled ? mockRiders : undefined,
    isLoading: false,
  }),
  useInbox: () => ({ data: [] }),
  useChatStatusLive: jest.fn(),
  useOpenDirectChatMutation: () =>
    require('@/testing/rtk').mockMutation(jest.fn()),
  useRespondChatRequestMutation: () =>
    require('@/testing/rtk').mockMutation(mockRespond),
  useSendChatRequestMutation: () =>
    require('@/testing/rtk').mockMutation(mockSendRequest),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const navigate = jest.fn();
const renderRiders = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <YourTripScreen
        route={{
          key: 'YourTrip',
          name: 'YourTrip',
          params: { tripId: 'trip-1', title: 'Spiti Valley Circuit' },
        }}
        navigation={{ navigate, setOptions: jest.fn() } as never}
      />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockRegistration = { status: 'paid', payment_due_at: null };
});

describe('YourTripScreen', () => {
  jest.setTimeout(20_000);

  it('shows requests, the organiser and fellow riders by state', async () => {
    await renderRiders();
    expect(screen.getByText('Paid · Confirmed')).toBeTruthy();
    expect(screen.getByText('6–14 Jun')).toBeTruthy();
    expect(screen.getByText('1,250 km')).toBeTruthy();
    expect(screen.getByText('6 going')).toBeTruthy();
    expect(screen.getByText(/Meet-up: Mall Road, Manali/)).toBeTruthy();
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
    expect(mockRespond).toHaveBeenCalledWith({
      chatId: 'dm-k',
      accept: true,
      tripId: 'trip-1',
    });
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('DirectChat', {
        chatId: 'dm-k',
        name: 'Karan',
        tripTitle: 'Spiti Valley Circuit',
      }),
    );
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
    expect(mockSendRequest).toHaveBeenCalledWith({
      tripId: 'trip-1',
      otherId: 'vikram',
      body: 'Ride together from Manali?',
    });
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

  it('opens the full trip details', async () => {
    await renderRiders();
    await fireEvent.press(screen.getByText('Full itinerary & trip details'));
    expect(navigate).toHaveBeenCalledWith('TripDetails', { tripId: 'trip-1' });
  });

  it('shows a trip the rider has not joined, without the rider list', async () => {
    mockRegistration = null;
    await renderRiders();
    expect(screen.getByText('9 going')).toBeTruthy();
    expect(screen.getByText('Trip details & book a seat')).toBeTruthy();
    expect(screen.getByText(/9 riders are going/)).toBeTruthy();
    expect(screen.queryByText('Ananya')).toBeNull();
    expect(screen.queryByLabelText('Message the organiser')).toBeNull();
    expect(screen.queryByText(/Meet-up/)).toBeNull();
  });

  it('lets a rider who asked to join message the organiser only', async () => {
    mockRegistration = { status: 'requested', payment_due_at: null };
    await renderRiders();
    expect(screen.getByText('Request sent')).toBeTruthy();
    expect(screen.getByLabelText('Message the organiser')).toBeTruthy();
    expect(screen.queryByText('Ananya')).toBeNull();
  });

  it('formats city and bike', () => {
    expect(riderMeta({ city: 'Pune', bike: null })).toBe('Pune');
    expect(riderMeta({ city: 'Goa', bike: 'Scram 411' })).toBe(
      'Goa · Scram 411',
    );
  });
});
