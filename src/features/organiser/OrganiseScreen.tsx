import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/Button';
import { Badge, SegmentedTabs, StatTile } from '@/components/Controls';
import { toIsoDate } from '@/components/DateField';
import { Screen } from '@/components/Screen';
import { selectUser } from '@/features/auth/authSlice';
import { useUnreadCounts } from '@/features/chat/api';
import { UnreadBadge } from '@/features/chat/ChatEntry';
import { MessagesButton } from '@/features/messages/MessagesButton';
import { formatTripDates } from '@/lib/format';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  bookedCount,
  organiserStats,
  pendingCount,
  tripTab,
  useMyOrganiser,
  useOrganisedTrips,
  type OrganisedTrip,
  type TripTab,
} from './api';

const EMPTY: Record<TripTab, string> = {
  live: 'No live trips. Create one, or publish a draft.',
  drafts: 'No drafts. Trips you save without publishing show up here.',
  past: 'Trips you have run will show up here.',
};

/** Organiser home: their trips, split into Live, Drafts and Past. */
export function OrganiseScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<SignedInStackParamList>>();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: organiser } = useMyOrganiser(userId);
  const { data: trips = [], isLoading, refetch } = useOrganisedTrips(userId);
  const pull = usePullToRefresh(refetch);
  const { data: unread } = useUnreadCounts(userId);
  const [tab, setTab] = useState<TripTab>('live');
  const today = toIsoDate(new Date());
  const stats = organiserStats(trips, today);
  const shown = trips.filter(t => tripTab(t, today) === tab);
  const count = (t: TripTab) =>
    trips.filter(x => tripTab(x, today) === t).length;

  const open = (trip: OrganisedTrip) =>
    trip.status === 'draft'
      ? navigation.navigate('TripForm', { tripId: trip.id })
      : navigation.navigate('ManageTrip', {
          tripId: trip.id,
          title: trip.title,
        });

  return (
    <Screen
      edges={['top']}
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
          tintColor={colors.primary}
        />
      }
      footer={
        <Button
          title="Create trip"
          onPress={() => navigation.navigate('TripForm')}
        />
      }
    >
      <View style={styles.titleRow}>
        <View>
          <Text style={typography.caption}>
            {organiser?.display_name ?? 'Organiser'}
          </Text>
          <Text
            style={[typography.title, styles.title]}
            accessibilityRole="header"
          >
            Your trips
          </Text>
        </View>
        <MessagesButton />
      </View>

      <View style={styles.stats}>
        <StatTile value={String(stats.liveTrips)} label="Live trips" />
        <StatTile value={String(stats.seatsBooked)} label="Seats booked" />
        <StatTile value={String(stats.newRequests)} label="New requests" />
      </View>

      {organiser && organiser.kyc_status !== 'approved' ? (
        <View style={styles.notice}>
          <Text style={typography.bodyStrong}>
            {organiser.kyc_status === 'rejected'
              ? 'Verification was not approved'
              : 'Verification in progress'}
          </Text>
          <Text style={typography.caption}>
            We check every organiser (PAN, bank account and GST if registered)
            before their first trip goes live. Meanwhile you can create trips
            and save them as drafts.
          </Text>
        </View>
      ) : null}

      <SegmentedTabs
        tabs={[
          { value: 'live', label: `Live (${count('live')})` },
          { value: 'drafts', label: `Drafts (${count('drafts')})` },
          { value: 'past', label: `Past (${count('past')})` },
        ]}
        value={tab}
        onChange={setTab}
      />

      <View style={styles.list}>
        {isLoading ? <ActivityIndicator color={colors.primary} /> : null}
        {!isLoading && !shown.length ? (
          <Text style={[typography.caption, styles.empty]}>{EMPTY[tab]}</Text>
        ) : null}
        {shown.map(trip => (
          <OrganiserTripCard
            key={trip.id}
            trip={trip}
            tab={tab}
            unread={unread?.[trip.id]}
            onPress={() => open(trip)}
          />
        ))}
      </View>
    </Screen>
  );
}

const BADGE: Record<TripTab, { label: string; tone: 'live' | 'muted' }> = {
  live: { label: 'Live', tone: 'live' },
  drafts: { label: 'Draft', tone: 'muted' },
  past: { label: 'Completed', tone: 'muted' },
};

export function OrganiserTripCard({
  trip,
  tab,
  unread,
  onPress,
}: {
  trip: OrganisedTrip;
  tab: TripTab;
  /** Unread chat messages on this trip. */
  unread?: number;
  onPress: () => void;
}) {
  const booked = bookedCount(trip);
  const pending = pendingCount(trip);
  const pct = Math.min(
    100,
    Math.round((booked / Math.max(trip.seats, 1)) * 100),
  );
  const badge =
    trip.status === 'cancelled'
      ? { label: 'Cancelled', tone: 'muted' as const }
      : trip.status === 'full' && tab === 'live'
      ? { label: 'Bookings closed', tone: 'muted' as const }
      : BADGE[tab];
  const detail =
    tab === 'drafts'
      ? 'Not published'
      : `${booked} of ${trip.seats} seats filled`;
  const side =
    tab === 'live'
      ? pending
        ? `${pending} request${pending === 1 ? '' : 's'}`
        : 'No requests'
      : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${trip.title}, ${badge.label}, ${detail}${
        unread ? `, ${unread} unread messages` : ''
      }`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <Badge label={badge.label} tone={badge.tone} />
        <View style={styles.cardTopRight}>
          <UnreadBadge count={unread} />
          <Text style={typography.caption}>
            {formatTripDates(trip.start_date, trip.end_date)}
          </Text>
        </View>
      </View>
      <Text style={styles.cardTitle}>{trip.title}</Text>
      <View style={styles.cardTop}>
        <Text style={typography.caption}>{detail}</Text>
        {side ? (
          <Text style={[styles.side, pending > 0 && styles.sideActive]}>
            {side}
          </Text>
        ) : null}
      </View>
      {tab !== 'drafts' ? (
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${pct}%` }]} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTopRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { marginTop: 2, marginBottom: spacing.md },
  stats: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  notice: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: 14,
    gap: 4,
    marginBottom: spacing.md,
  },
  list: { gap: 12, marginTop: spacing.md },
  empty: { textAlign: 'center', paddingVertical: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  pressed: { opacity: 0.8 },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    fontFamily: fonts.headingSemibold,
    fontSize: 18,
    color: colors.text,
  },
  side: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  sideActive: { color: colors.primaryDark, fontFamily: fonts.semibold },
  bar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.divider,
    overflow: 'hidden',
  },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
});
