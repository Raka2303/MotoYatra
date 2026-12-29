import type { SignedInStackParamList } from '@/navigation/types';
import type { api } from '@/store/api';
import type { PushData } from './push';

type Tags = Parameters<typeof api.util.invalidateTags>[0];

type Target = {
  [K in keyof SignedInStackParamList]: {
    name: K;
    params: SignedInStackParamList[K];
  };
}[keyof SignedInStackParamList];

/**
 * The screen a notification opens. Organiser screens fall back to the
 * rider's "Your trip" screen when the app is in rider mode (and the other
 * way round, to the trip's group chat), so a tap always lands somewhere
 * useful.
 */
export function screenForNotification(
  data: PushData,
  screens: readonly string[],
): Target | null {
  const tripId = data.tripId;
  const title = data.tripTitle ?? '';
  const has = (name: keyof SignedInStackParamList) => screens.includes(name);
  const yourTrip = (): Target | null =>
    tripId
      ? has('YourTrip')
        ? { name: 'YourTrip', params: { tripId, title } }
        : null
      : null;

  switch (data.type) {
    case 'join_request':
    case 'rider_paid':
    case 'seat_cancelled':
      if (tripId && has('ManageTrip')) {
        return { name: 'ManageTrip', params: { tripId, title } };
      }
      return yourTrip();
    case 'request_approved':
    case 'payment_reminder':
      return tripId ? { name: 'Payment', params: { tripId } } : null;
    case 'request_declined':
    case 'waitlisted':
    case 'booking_confirmed':
    case 'trip_cancelled':
    case 'refund':
      return yourTrip();
    case 'group_message':
    case 'announcement':
      return tripId ? { name: 'Chat', params: { tripId, title } } : null;
    case 'direct_message':
    case 'chat_request':
    case 'chat_accepted':
      return data.chatId
        ? {
            name: 'DirectChat',
            params: {
              chatId: data.chatId,
              name: data.name ?? '',
              tripTitle: title,
            },
          }
        : null;
    default:
      return null;
  }
}

/** True when the person is already looking at the chat this message is for. */
export function isViewing(
  data: PushData,
  route: { name: string; params?: object } | undefined,
): boolean {
  if (!route) {
    return false;
  }
  const params = (route.params ?? {}) as Record<string, unknown>;
  if (data.type === 'group_message' || data.type === 'announcement') {
    return route.name === 'Chat' && params.tripId === data.tripId;
  }
  if (['direct_message', 'chat_request', 'chat_accepted'].includes(data.type)) {
    return route.name === 'DirectChat' && params.chatId === data.chatId;
  }
  return false;
}

/** Cached data a notification makes stale, so open screens refresh. */
export function staleTags(data: PushData): Tags {
  switch (data.type) {
    case 'join_request':
    case 'rider_paid':
    case 'seat_cancelled':
      return ['TripRequests', 'OrganisedTrips', 'TripRiders', 'Trip'];
    case 'request_approved':
    case 'request_declined':
    case 'waitlisted':
    case 'booking_confirmed':
    case 'trip_cancelled':
    case 'refund':
    case 'payment_reminder':
      return ['MyTrips', 'Registration', 'Payment', 'Trip', 'PrivateDetails'];
    case 'group_message':
    case 'announcement':
      return ['Unread'];
    case 'direct_message':
    case 'chat_request':
    case 'chat_accepted':
      return ['Inbox', 'TripRiders'];
    default:
      return [];
  }
}
