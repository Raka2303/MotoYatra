import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { selectUser } from '@/features/auth/authSlice';
import type { TripStatus } from '@/lib/database.types';
import { formatTripDates } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  pendingCount,
  useMyOrganiser,
  useOrganisedTrips,
  type OrganisedTrip,
} from './api';

const STATUS: Record<TripStatus, string> = {
  draft: 'Draft',
  published: 'Open for booking',
  full: 'Full',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function OrganiseScreen() {
  const insets = useSafeAreaInsets();
  const navigation =
    useNavigation<NativeStackNavigationProp<SignedInStackParamList>>();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: organiser } = useMyOrganiser(userId);
  const {
    data: trips = [],
    isLoading,
    refetch,
    isRefetching,
  } = useOrganisedTrips(userId);
  const waiting = trips.reduce((sum, t) => sum + pendingCount(t), 0);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => {
            refetch();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.titleBlock}>
        <Text style={typography.caption}>{organiser?.display_name}</Text>
        <Text style={typography.title} accessibilityRole="header">
          Organise
        </Text>
      </View>

      {organiser && organiser.kyc_status !== 'approved' ? (
        <View style={styles.notice}>
          <Text style={typography.bodyStrong}>
            {organiser.kyc_status === 'rejected'
              ? 'Verification not approved'
              : 'Verification pending'}
          </Text>
          <Text style={typography.caption}>
            We check every organiser before their trips go live. You can prepare
            trips as drafts meanwhile.
          </Text>
        </View>
      ) : null}

      {waiting > 0 ? (
        <Text style={typography.heading}>
          {waiting} {waiting === 1 ? 'request' : 'requests'} waiting for you
        </Text>
      ) : null}

      {isLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : trips.length ? (
        trips.map(trip => (
          <OrganisedTripCard
            key={trip.id}
            trip={trip}
            onPress={() =>
              navigation.navigate('TripRequests', {
                tripId: trip.id,
                title: trip.title,
              })
            }
          />
        ))
      ) : (
        <View style={styles.empty}>
          <Text style={typography.bodyStrong}>No trips yet</Text>
          <Text style={typography.caption}>
            Creating trips from the app is coming next.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

function OrganisedTripCard({
  trip,
  onPress,
}: {
  trip: OrganisedTrip;
  onPress: () => void;
}) {
  const pending = pendingCount(trip);
  const filled = trip.seats - trip.seats_left;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${trip.title}. ${pending} requests waiting. ${filled} of ${trip.seats} seats filled.`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <Text style={styles.status}>{STATUS[trip.status]}</Text>
        {pending ? <Text style={styles.pending}>{pending} waiting</Text> : null}
      </View>
      <Text style={styles.cardTitle}>{trip.title}</Text>
      <Text style={typography.caption}>
        {formatTripDates(trip.start_date, trip.end_date)} · {filled} of{' '}
        {trip.seats} seats filled
      </Text>
      <View style={styles.bar}>
        <View
          style={[
            styles.barFill,
            { width: `${Math.min(100, (filled / trip.seats) * 100)}%` },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: 14,
  },
  titleBlock: { gap: 2 },
  notice: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: 18,
    gap: 6,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  pressed: { opacity: 0.85 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  status: { fontSize: 13, fontFamily: fonts.semibold, color: colors.textMuted },
  pending: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.primary,
    color: colors.primaryText,
    fontSize: 12,
    fontFamily: fonts.semibold,
  },
  cardTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    color: colors.text,
  },
  bar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.divider,
    marginTop: 6,
    overflow: 'hidden',
  },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#0F766E' },
  empty: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: 18,
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C9C3D6',
  },
});
