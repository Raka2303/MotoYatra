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
};
