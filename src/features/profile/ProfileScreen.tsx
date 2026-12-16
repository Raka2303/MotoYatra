import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { signOut } from '@/features/auth/api';
import { selectUser } from '@/features/auth/authSlice';
import { useMyOrganiser } from '@/features/organiser/api';
import { splitMyTrips, useMyTrips } from '@/features/trips/myTripsApi';
import { initials } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { useMyProfile } from './api';

export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<NativeStackNavigationProp<SignedInStackParamList>>();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: profile } = useMyProfile(userId);
  const { data: myTrips = [] } = useMyTrips(userId);
  const { data: organiser } = useMyOrganiser(userId);

  if (!profile) {
    return null;
  }

  const { upcoming } = splitMyTrips(myTrips);
  const ridden =
    myTrips.filter(t => t.status === 'paid').length -
    upcoming.filter(t => t.status === 'paid').length;
  const bike = [profile.bike_make, profile.bike_model]
    .filter(Boolean)
    .join(' ');
  const memberSince = new Date(profile.created_at).getFullYear();
  const subtitle = [profile.city, `Member since ${memberSince}`]
    .filter(Boolean)
    .join(' · ');
  const hasEmergency = !!profile.emergency_contact_phone;
  const editProfile = () => navigation.navigate('EditProfile');

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
    >
      <Text style={typography.title} accessibilityRole="header">
        Profile
      </Text>

      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(profile.name)}</Text>
          </View>
          <View style={styles.heroText}>
            <Text style={styles.heroName}>{profile.name}</Text>
            <Text style={styles.heroSub}>{subtitle}</Text>
          </View>
        </View>
        <View style={styles.stats}>
          <Stat value={String(Math.max(ridden, 0))} label="Trips ridden" />
          <Stat value={String(upcoming.length)} label="Upcoming" />
          <Stat
            value={profile.bike_cc ? String(profile.bike_cc) : '–'}
            label="Bike cc"
          />
        </View>
      </View>

      <View style={styles.bikeCard}>
        <View style={styles.bikeIcon}>
          <Icon
            name="motorcycle"
            size={26}
            color={colors.primaryDark}
            strokeWidth={1.8}
          />
        </View>
        <View style={styles.bikeText}>
          <Text style={typography.label}>My motorcycle</Text>
          <Text style={typography.bodyStrong}>{bike || 'Add your bike'}</Text>
          {profile.bike_cc ? (
            <Text style={typography.label}>{profile.bike_cc} cc</Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit motorcycle"
          onPress={editProfile}
          style={styles.editButton}
        >
          <Text style={styles.editLabel}>Edit</Text>
        </Pressable>
      </View>

      <View style={styles.rows}>
        <Row
          label="Emergency contact"
          status={hasEmergency ? 'Added' : 'Add now'}
          tone={hasEmergency ? colors.verified : colors.primaryDark}
          onPress={editProfile}
        />
        <Row label="Edit profile" onPress={editProfile} />
        {organiser ? (
          <Row
            label="Organiser dashboard"
            status={
              organiser.kyc_status === 'approved' ? 'Verified' : 'Pending'
            }
            tone={
              organiser.kyc_status === 'approved'
                ? colors.verified
                : colors.primaryDark
            }
            onPress={() => navigation.navigate('Tabs', { screen: 'Organise' })}
            last
          />
        ) : (
          <Row
            label="Become a trip organiser"
            onPress={() => navigation.navigate('BecomeOrganiser')}
            last
          />
        )}
      </View>

      <Button title="Log out" variant="danger" onPress={signOut} />
    </ScrollView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

type RowProps = {
  label: string;
  status?: string;
  tone?: string;
  onPress: () => void;
  last?: boolean;
};

function Row({ label, status, tone, onPress, last }: RowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.row, !last && styles.rowDivider]}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      {status ? (
        <Text style={[styles.rowStatus, { color: tone }]}>{status}</Text>
      ) : null}
      <Icon name="chevron-right" size={16} color={colors.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: 22,
    padding: 18,
    gap: spacing.md,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    color: colors.onDark,
  },
  heroText: { flex: 1, gap: 2 },
  heroName: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    color: colors.onDark,
  },
  heroSub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.onDarkMuted,
  },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: {
    flex: 1,
    backgroundColor: colors.inkSoft,
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  statValue: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
    color: colors.onDark,
  },
  statLabel: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.onDarkFaint,
  },
  bikeCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bikeIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bikeText: { flex: 1, gap: 2 },
  editButton: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    justifyContent: 'center',
  },
  editLabel: { fontSize: 13, fontFamily: fonts.semibold, color: colors.text },
  rows: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: spacing.md,
  },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontFamily: fonts.medium,
    color: colors.text,
  },
  rowStatus: { fontSize: 13, fontFamily: fonts.semibold },
});
