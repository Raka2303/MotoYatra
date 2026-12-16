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
import { BecomeOrganiserScreen } from '@/features/organiser/BecomeOrganiserScreen';
import { useMyOrganiser } from '@/features/organiser/api';
import { OrganiseScreen } from '@/features/organiser/OrganiseScreen';
import { TripRequestsScreen } from '@/features/organiser/TripRequestsScreen';
import { useMyProfile } from '@/features/profile/api';
import { ProfileFormScreen } from '@/features/profile/ProfileFormScreen';
import { ProfileScreen } from '@/features/profile/ProfileScreen';
import { DiscoverScreen } from '@/features/trips/DiscoverScreen';
import { MyTripsScreen } from '@/features/trips/MyTripsScreen';
import { TripDetailsScreen } from '@/features/trips/TripDetailsScreen';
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
  Profile: 'user',
};

function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

function tabIcon(name: keyof MainTabParamList) {
  return ({ color }: { color: string }) => (
    <Icon name={TAB_ICONS[name]} color={color} />
  );
}

function MainTabs() {
  const userId = useAppSelector(selectSession)?.user.id ?? '';
  const { data: organiser } = useMyOrganiser(userId);
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.borderSoft,
        },
        tabBarIcon: tabIcon(route.name),
      })}
    >
      <Tabs.Screen name="Discover" component={DiscoverScreen} />
      <Tabs.Screen
        name="MyTrips"
        component={MyTripsScreen}
        options={{ title: 'My trips' }}
      />
      {organiser ? (
        <Tabs.Screen name="Organise" component={OrganiseScreen} />
      ) : null}
      <Tabs.Screen name="Profile" component={ProfileScreen} />
    </Tabs.Navigator>
  );
}

function SignedIn({ userId }: { userId: string }) {
  const { data: profile, isLoading } = useMyProfile(userId);
  if (isLoading) {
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
  return (
    <SignedInStack.Navigator screenOptions={stackHeader}>
      <SignedInStack.Screen
        name="Tabs"
        component={MainTabs}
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
        name="TripRequests"
        component={TripRequestsScreen}
        options={({ route }) => ({ title: route.params.title })}
      />
      <SignedInStack.Screen
        name="BecomeOrganiser"
        component={BecomeOrganiserScreen}
        options={{ title: 'Become an organiser' }}
      />
    </SignedInStack.Navigator>
  );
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
