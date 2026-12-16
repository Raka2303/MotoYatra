import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Phone: undefined;
  Otp: { phone: string };
};

export type MainTabParamList = {
  Discover: undefined;
  MyTrips: undefined;
  Organise: undefined;
  Profile: undefined;
};

export type SignedInStackParamList = {
  Tabs: NavigatorScreenParams<MainTabParamList> | undefined;
  EditProfile: undefined;
  TripDetails: { tripId: string };
  TripRequests: { tripId: string; title: string };
  BecomeOrganiser: undefined;
};
