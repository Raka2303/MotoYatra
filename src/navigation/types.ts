import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Phone: undefined;
  Otp: { phone: string };
};

export type MainTabParamList = {
  // Rider app
  Discover: undefined;
  MyTrips: undefined;
  // Organiser app
  Organise: undefined;
  Payouts: undefined;
  // Both (the organiser app shows the organiser profile)
  Profile: undefined;
};

export type SignedInStackParamList = {
  Tabs: NavigatorScreenParams<MainTabParamList> | undefined;
  EditProfile: undefined;
  TripDetails: { tripId: string };
  ManageTrip: { tripId: string; title: string };
  /** Create a trip, continue a draft, or (with step) edit one section of a trip. */
  TripForm: { tripId?: string; step?: 1 | 2 | 3 } | undefined;
  EditTrip: { tripId: string };
  Payment: { tripId: string };
  /** notice: shown instead of the success message, e.g. when the payment was refunded. */
  Receipt: { tripId: string; registrationId: string; notice?: string };
  /** announce: organiser tapped "New announcement", so start in announcement mode. */
  Chat: { tripId: string; title: string; announce?: boolean };
  /** Organiser: a trip's group chat (pinned first) and its private chats. */
  TripChats: { tripId: string; title: string };
  /** The Messages inbox: one-to-one chats. */
  Messages: undefined;
  DirectChat: { chatId: string; name: string; tripTitle: string };
  /**
   * Rider: a trip at a glance (status, dates, organiser) and the other riders
   * going, with message requests. Opened from Discover and My trips.
   */
  YourTrip: { tripId: string; title: string };
  /** Profile → Notifications: what to get on this phone. */
  NotificationSettings: undefined;
};
