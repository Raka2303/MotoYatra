import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import {
  selectAuthInitialised,
  selectSession,
} from '@/features/auth/authSlice';
import { OtpScreen } from '@/features/auth/OtpScreen';
import { PhoneScreen } from '@/features/auth/PhoneScreen';
import { ChatScreen } from '@/features/chat/ChatScreen';
import { InAppBanner } from '@/features/notifications/InAppBanner';
import { NotificationSettingsScreen } from '@/features/notifications/NotificationSettingsScreen';
import { usePushNotifications } from '@/features/notifications/usePushNotifications';
import { DirectChatScreen } from '@/features/messages/DirectChatScreen';
import { InboxScreen } from '@/features/messages/InboxScreen';
import { TripChatsScreen } from '@/features/organiser/TripChatsScreen';
import { useMyOrganiser } from '@/features/organiser/api';
import { BecomeOrganiserScreen } from '@/features/organiser/BecomeOrganiserScreen';
import { EditTripScreen } from '@/features/organiser/EditTripScreen';
import { ManageTripScreen } from '@/features/organiser/ManageTripScreen';
import { OrganiseScreen } from '@/features/organiser/OrganiseScreen';
import { OrganiserProfileScreen } from '@/features/organiser/OrganiserProfileScreen';
import { PayoutsScreen } from '@/features/organiser/PayoutsScreen';
import { TripFormScreen } from '@/features/organiser/TripFormScreen';
import { PaymentScreen } from '@/features/payments/PaymentScreen';
import { ReceiptScreen } from '@/features/payments/ReceiptScreen';
import { useMyProfile } from '@/features/profile/api';
import { ProfileFormScreen } from '@/features/profile/ProfileFormScreen';
import { ProfileScreen } from '@/features/profile/ProfileScreen';
import { DiscoverScreen } from '@/features/trips/DiscoverScreen';
import { YourTripScreen } from '@/features/trips/YourTripScreen';
import { MyTripsScreen } from '@/features/trips/MyTripsScreen';
import { TripDetailsScreen } from '@/features/trips/TripDetailsScreen';
import type { UserRole } from '@/lib/database.types';
import { useAppSelector } from '@/store';
import { colors, fonts } from '@/theme';
import type {
  AuthStackParamList,
  MainTabParamList,
  SignedInStackParamList,
} from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const SignedInStack = createNativeStackNavigator<SignedInStackParamList>();
const SetupStack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator<MainTabParamList>();

const stackHeader = {
  headerShadowVisible: false,
  headerStyle: { backgroundColor: colors.background },
  headerTintColor: colors.text,
  headerTitleStyle: { fontFamily: fonts.headingSemibold, fontSize: 18 },
  headerBackButtonDisplayMode: 'minimal' as const,
  contentStyle: { backgroundColor: colors.background },
};

const TAB_ICONS: Record<keyof MainTabParamList, IconName> = {
  Discover: 'compass',
  MyTrips: 'calendar',
  Organise: 'flag',
  Payouts: 'wallet',
  Profile: 'user',
};

function tabIcon(name: keyof MainTabParamList) {
  return ({ color }: { color: string }) => (
    <Icon name={TAB_ICONS[name]} color={color} />
  );
}

function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

const tabOptions = ({
  route,
}: {
  route: { name: keyof MainTabParamList };
}) => ({
  headerShown: false,
  tabBarActiveTintColor: colors.primary,
  tabBarInactiveTintColor: colors.textMuted,
  tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
  tabBarStyle: {
    backgroundColor: colors.surface,
    borderTopColor: colors.borderSoft,
  },
  tabBarIcon: tabIcon(route.name),
});

/** Riders: find trips, see their bookings, profile. */
function RiderTabs() {
  return (
    <Tabs.Navigator screenOptions={tabOptions}>
      <Tabs.Screen name="Discover" component={DiscoverScreen} />
      <Tabs.Screen
        name="MyTrips"
        component={MyTripsScreen}
        options={{ title: 'My trips' }}
      />
      <Tabs.Screen name="Profile" component={ProfileScreen} />
    </Tabs.Navigator>
  );
}

/** Organisers: their trips (create, manage, approve riders) and profile. */
function OrganiserTabs() {
  return (
    <Tabs.Navigator screenOptions={tabOptions}>
      <Tabs.Screen
        name="Organise"
        component={OrganiseScreen}
        options={{ title: 'Trips' }}
      />
      <Tabs.Screen name="Payouts" component={PayoutsScreen} />
      <Tabs.Screen name="Profile" component={OrganiserProfileScreen} />
    </Tabs.Navigator>
  );
}

/** Push notifications and the in-app banner, while the main app is showing. */
function PushNotifications({ userId }: { userId: string }) {
  usePushNotifications(userId);
  return <InAppBanner />;
}

function SignedInApp({ role, userId }: { role: UserRole; userId: string }) {
  return (
    <View style={styles.fill}>
      <SignedInStack.Navigator screenOptions={stackHeader}>
        <SignedInStack.Screen
          name="Tabs"
          component={role === 'organiser' ? OrganiserTabs : RiderTabs}
          options={{ headerShown: false }}
        />
        <SignedInStack.Screen
          name="EditProfile"
          component={ProfileFormScreen}
          options={{ title: 'Edit profile' }}
        />
        <SignedInStack.Screen
          name="TripDetails"
          component={TripDetailsScreen}
          options={{ headerShown: false }}
        />
        <SignedInStack.Screen
          name="Payment"
          component={PaymentScreen}
          options={{ title: 'Confirm and pay' }}
        />
        <SignedInStack.Screen
          name="Receipt"
          component={ReceiptScreen}
          options={{
            title: 'Receipt',
            headerBackVisible: false,
            gestureEnabled: false,
          }}
        />
        <SignedInStack.Screen
          name="Chat"
          component={ChatScreen}
          options={({ route }) => ({ title: route.params.title })}
        />
        <SignedInStack.Screen
          name="Messages"
          component={InboxScreen}
          options={{ title: 'Messages' }}
        />
        <SignedInStack.Screen
          name="DirectChat"
          component={DirectChatScreen}
          options={({ route }) => ({ title: route.params.name })}
        />
        <SignedInStack.Screen
          name="NotificationSettings"
          component={NotificationSettingsScreen}
          options={{ title: 'Notifications' }}
        />
        <SignedInStack.Screen
          name="YourTrip"
          component={YourTripScreen}
          options={({ route }) => ({ title: route.params.title })}
        />
        {role === 'organiser' ? (
          <>
            <SignedInStack.Screen
              name="ManageTrip"
              component={ManageTripScreen}
              options={({ route }) => ({ title: route.params.title })}
            />
            <SignedInStack.Screen
              name="TripChats"
              component={TripChatsScreen}
              options={{ title: 'Trip chats' }}
            />
            <SignedInStack.Screen
              name="TripForm"
              component={TripFormScreen}
              options={{ title: 'Create a trip' }}
            />
            <SignedInStack.Screen
              name="EditTrip"
              component={EditTripScreen}
              options={{ title: 'Edit trip' }}
            />
          </>
        ) : null}
      </SignedInStack.Navigator>
      <PushNotifications userId={userId} />
    </View>
  );
}

function SignedIn({ userId }: { userId: string }) {
  const { data: profile, isLoading } = useMyProfile(userId);
  const isOrganiser = profile?.role === 'organiser';
  const { data: organiser, isLoading: organiserLoading } = useMyOrganiser(
    isOrganiser ? userId : '',
  );

  if (isLoading || (isOrganiser && organiserLoading)) {
    return <Loading />;
  }
  if (!profile) {
    return (
      <SetupStack.Navigator
        screenOptions={{ ...stackHeader, headerShown: false }}
      >
        <SetupStack.Screen name="ProfileSetup" component={ProfileFormScreen} />
      </SetupStack.Navigator>
    );
  }
  if (isOrganiser && !organiser) {
    // First time in organiser mode (or the organiser record didn't get created): set it up.
    return (
      <SetupStack.Navigator screenOptions={stackHeader}>
        <SetupStack.Screen
          name="FinishOrganiser"
          component={BecomeOrganiserScreen}
          options={{ title: 'Organiser setup' }}
        />
      </SetupStack.Navigator>
    );
  }
  return <SignedInApp role={profile.role} userId={userId} />;
}

export function RootNavigator() {
  const session = useAppSelector(selectSession);
  const initialised = useAppSelector(selectAuthInitialised);
  if (!initialised) {
    return <Loading />;
  }
  if (!session) {
    return (
      <AuthStack.Navigator screenOptions={stackHeader}>
        <AuthStack.Screen
          name="Phone"
          component={PhoneScreen}
          options={{ headerShown: false }}
        />
        <AuthStack.Screen
          name="Otp"
          component={OtpScreen}
          options={{ title: '' }}
        />
      </AuthStack.Navigator>
    );
  }
  return <SignedIn userId={session.user.id} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
