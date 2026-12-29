import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { toIsoDate } from '@/components/DateField';
import { signOut } from '@/features/auth/api';
import { selectUser } from '@/features/auth/authSlice';
import { useMyProfile } from '@/features/profile/api';
import { Row, Stat, profileStyles } from '@/features/profile/ProfileScreen';
import type { KycStatus } from '@/lib/database.types';
import { initials } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, spacing } from '@/theme';
import {
  paidCount,
  tripTab,
  useMyOrganiser,
  useOrganisedTrips,
  useSwitchModeMutation,
} from './api';

const KYC: Record<KycStatus, { label: string; tone: string }> = {
  approved: { label: 'Verified', tone: colors.verified },
  pending: { label: 'In review', tone: colors.primaryDark },
  rejected: { label: 'Not approved', tone: colors.danger },
};

export function OrganiserProfileScreen() {
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<NativeStackNavigationProp<SignedInStackParamList>>();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: profile } = useMyProfile(userId);
  const { data: organiser } = useMyOrganiser(userId);
  const { data: trips = [] } = useOrganisedTrips(userId);
  const [switchModeTo, switchMode] = useSwitchModeMutation();

  if (!profile || !organiser) {
    return null;
  }

  const today = toIsoDate(new Date());
  const past = trips.filter(
    t => t.status !== 'cancelled' && tripTab(t, today) === 'past',
  );
  const hosted = past.reduce((n, t) => n + paidCount(t), 0);
  const live = trips.filter(t => tripTab(t, today) === 'live').length;
  const kyc = KYC[organiser.kyc_status];
  const subtitle = [
    profile.city,
    `Organising since ${new Date(organiser.created_at).getFullYear()}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ScrollView
      style={profileStyles.screen}
      contentContainerStyle={[
        profileStyles.content,
        { paddingTop: insets.top + 12 },
      ]}
    >
      <Text style={styles.title} accessibilityRole="header">
        Organiser profile
      </Text>

      <View style={profileStyles.hero}>
        <View style={profileStyles.heroTop}>
          <View style={profileStyles.avatar}>
            <Text style={profileStyles.avatarText}>
              {initials(organiser.display_name)}
            </Text>
          </View>
          <View style={profileStyles.heroText}>
            <Text style={profileStyles.heroName}>{organiser.display_name}</Text>
            <Text style={profileStyles.heroSub}>{subtitle}</Text>
            <Text
              style={[
                styles.kyc,
                organiser.kyc_status === 'approved' && styles.kycOk,
              ]}
            >
              {organiser.kyc_status === 'approved'
                ? '✓ Verified organiser'
                : `Verification: ${kyc.label.toLowerCase()}`}
            </Text>
          </View>
        </View>
        <View style={profileStyles.stats}>
          <Stat value={String(past.length)} label="Trips run" />
          <Stat value={String(hosted)} label="Riders hosted" />
          <Stat value={String(live)} label="Live trips" />
        </View>
      </View>

      <Text style={styles.section}>VERIFICATION</Text>
      <View style={profileStyles.rows}>
        <Row
          label="PAN, bank account and GST"
          status={kyc.label}
          tone={kyc.tone}
          onPress={() => {}}
        />
        <Row
          label="Payout account"
          status={organiser.payout_account_id ? 'Linked' : 'Not linked yet'}
          tone={
            organiser.payout_account_id ? colors.verified : colors.primaryDark
          }
          onPress={() => navigation.navigate('Tabs', { screen: 'Payouts' })}
          last
        />
      </View>

      <Text style={styles.section}>SETTINGS</Text>
      <View style={profileStyles.rows}>
        <Row
          label="Edit profile and organiser name"
          onPress={() => navigation.navigate('EditProfile')}
        />
        <Row
          label="Notifications"
          onPress={() => navigation.navigate('NotificationSettings')}
        />
        <Row
          label="Switch to rider mode"
          status={switchMode.isLoading ? 'Switching…' : undefined}
          tone={colors.primaryDark}
          onPress={() => switchModeTo({ userId, role: 'rider' })}
          last
        />
      </View>
      {switchMode.error ? (
        <Text style={profileStyles.error}>{switchMode.error.message}</Text>
      ) : null}

      <Button title="Log out" variant="danger" onPress={signOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.headingBold,
    fontSize: 28,
    letterSpacing: -0.5,
    color: colors.text,
  },
  kyc: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    marginTop: 2,
    color: colors.onDarkMuted,
  },
  kycOk: { color: '#7FE0D2' },
  section: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: colors.textMuted,
    marginBottom: -spacing.sm,
  },
});
