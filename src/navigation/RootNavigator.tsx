import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import {
  selectAuthInitialised,
  selectSession,
} from '@/features/auth/authSlice';
import { OtpScreen } from '@/features/auth/OtpScreen';
import { PhoneScreen } from '@/features/auth/PhoneScreen';
import { useMyProfile } from '@/features/profile/api';
import { ProfileScreen } from '@/features/profile/ProfileScreen';
import { ProfileSetupScreen } from '@/features/profile/ProfileSetupScreen';
import { TripListScreen } from '@/features/trips/TripListScreen';
import { useAppSelector } from '@/store';
import { colors } from '@/theme';
import type { AuthStackParamList, MainTabParamList } from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const SetupStack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator<MainTabParamList>();

function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

function SignedIn({ userId }: { userId: string }) {
  const { data: profile, isLoading } = useMyProfile(userId);
  if (isLoading) {
    return <Loading />;
  }
  if (!profile) {
    return (
      <SetupStack.Navigator>
        <SetupStack.Screen
          name="ProfileSetup"
          component={ProfileSetupScreen}
          options={{ title: 'Your profile' }}
        />
      </SetupStack.Navigator>
    );
  }
  return (
    <Tabs.Navigator screenOptions={{ tabBarActiveTintColor: colors.primary }}>
      <Tabs.Screen
        name="Trips"
        component={TripListScreen}
        options={{ title: 'Upcoming trips' }}
      />
      <Tabs.Screen name="Profile" component={ProfileScreen} />
    </Tabs.Navigator>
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
      <AuthStack.Navigator>
        <AuthStack.Screen
          name="Phone"
          component={PhoneScreen}
          options={{ title: 'Sign in' }}
        />
        <AuthStack.Screen
          name="Otp"
          component={OtpScreen}
          options={{ title: 'Verify' }}
        />
      </AuthStack.Navigator>
    );
  }
  return <SignedIn userId={session.user.id} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
