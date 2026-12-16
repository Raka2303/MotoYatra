import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { selectUser } from '@/features/auth/authSlice';
import type { RegistrationStatus } from '@/lib/database.types';
import { formatTripDates } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { daysUntil, splitMyTrips, useMyTrips, type MyTrip } from './myTripsApi';

const BADGE: Record<
  RegistrationStatus,
  { label: string; bg: string; fg: string }
> = {
  paid: { label: 'Paid · Confirmed', bg: '#DDF3EF', fg: colors.verified },
  approved: {
    label: 'Approved · Pay to confirm',
    bg: colors.primaryTint,
    fg: colors.primaryDark,
  },
  requested: {
    label: 'Request sent',
    bg: colors.primaryTint,
    fg: colors.primaryDark,
  },
  waitlisted: { label: 'Waitlisted', bg: colors.divider, fg: colors.textBody },
  rejected: { label: 'Not accepted', bg: colors.divider, fg: colors.textBody },
  cancelled: { label: 'Cancelled', bg: colors.divider, fg: colors.textBody },
  refunded: { label: 'Refunded', bg: colors.divider, fg: colors.textBody },
};

function startsIn(days: number): string {
  if (days > 1) {
    return `Starts in ${days} days`;
  }
  if (days === 1) {
    return 'Starts tomorrow';
  }
  return days === 0 ? 'Starts today' : 'On the road';
}

function TripRow({
  item,
  past,
  onPress,
}: {
  item: MyTrip;
  past: boolean;
  onPress: () => void;
}) {
  const badge =
    past && item.status === 'paid'
      ? { label: 'Completed', bg: colors.divider, fg: colors.textBody }
      : BADGE[item.status];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <Text
          style={[styles.badge, { backgroundColor: badge.bg, color: badge.fg }]}
        >
          {badge.label}
        </Text>
        {!past ? (
          <Text style={typography.caption}>
            {startsIn(daysUntil(item.trip.start_date))}
          </Text>
        ) : null}
      </View>
      <Text style={styles.tripTitle}>{item.trip.title}</Text>
      <Text style={typography.caption}>
        {formatTripDates(item.trip.start_date, item.trip.end_date)} · From{' '}
        {item.trip.start_city}
      </Text>
    </Pressable>
  );
}

export function MyTripsScreen() {
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<NativeStackNavigationProp<SignedInStackParamList>>();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data = [], isLoading } = useMyTrips(userId);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const { upcoming, past } = splitMyTrips(data);
  const list = tab === 'upcoming' ? upcoming : past;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
      <View style={styles.header}>
        <Text style={typography.title} accessibilityRole="header">
          My trips
        </Text>
        <View style={styles.segment}>
          {(['upcoming', 'past'] as const).map(key => {
            const selected = key === tab;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setTab(key)}
                style={[
                  styles.segmentButton,
                  selected && styles.segmentSelected,
                ]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    selected && styles.segmentLabelSelected,
                  ]}
                >
                  {key === 'upcoming' ? 'Upcoming' : 'Past'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {list.map(item => (
            <TripRow
              key={item.id}
              item={item}
              past={tab === 'past'}
              onPress={() =>
                navigation.navigate('TripDetails', { tripId: item.trip.id })
              }
            />
          ))}
          {tab === 'past' && !past.length ? (
            <Text style={styles.empty}>
              Trips you've ridden will show up here.
            </Text>
          ) : null}
          {tab === 'upcoming' ? (
            <View style={styles.promo}>
              <Text style={typography.bodyStrong}>
                {upcoming.length
                  ? 'Looking for your next ride?'
                  : 'No trips booked yet'}
              </Text>
              <Text style={typography.caption}>
                Group rides across India are open for booking.
              </Text>
              <Pressable
                accessibilityRole="link"
                onPress={() =>
                  navigation.navigate('Tabs', { screen: 'Discover' })
                }
                style={styles.promoLink}
              >
                <Text style={styles.promoLinkText}>Discover trips →</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingBottom: 12, gap: 14 },
  segment: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    backgroundColor: colors.borderSoft,
    borderRadius: radius.md,
  },
  segmentButton: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSelected: { backgroundColor: colors.surface },
  segmentLabel: { fontSize: 14, fontFamily: fonts.medium, color: colors.text },
  segmentLabelSelected: { fontFamily: fonts.semibold },
  loading: { marginTop: spacing.xl },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: 4,
    paddingBottom: spacing.lg,
    gap: 14,
  },
  pressed: { opacity: 0.85 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: 18,
    gap: 6,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  badge: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    fontSize: 12,
    fontFamily: fonts.semibold,
  },
  tripTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    color: colors.text,
  },
  empty: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
  promo: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: 18,
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C9C3D6',
  },
  promoLink: {
    marginTop: 6,
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  promoLinkText: {
    fontSize: 14,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
});
