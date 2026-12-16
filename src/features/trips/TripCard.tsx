import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TripCardData, TripDifficulty } from '@/lib/database.types';
import { formatPrice, formatTripDates, formatTripLength } from '@/lib/format';
import { colors, fonts, radius } from '@/theme';
import { TripBanner } from './TripBanner';

export const DIFFICULTY: Record<TripDifficulty, string> = {
  easy: 'Easy',
  moderate: 'Moderate',
  advanced: 'Advanced',
};

export function seatsLabel(
  trip: Pick<TripCardData, 'status' | 'seats' | 'seats_left'>,
): string {
  if (trip.status === 'full' || trip.seats_left <= 0) {
    return 'Full';
  }
  return `${trip.seats_left} of ${trip.seats} seats left`;
}

export function TripCard({
  trip,
  onPress,
}: {
  trip: TripCardData;
  onPress?: () => void;
}) {
  const length = formatTripLength(trip.start_date, trip.end_date);
  const dates = formatTripDates(trip.start_date, trip.end_date);
  const seats = seatsLabel(trip);
  const route = trip.route_summary ?? `From ${trip.start_city}`;
  const price = formatPrice(trip.price_paise);
  const difficulty = DIFFICULTY[trip.difficulty];

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      onPress={onPress}
      accessibilityLabel={`${trip.title}. ${route}. ${dates}, ${length}. ${difficulty}. ${price}. ${seats}.`}
    >
      <TripBanner
        seed={trip.region ?? trip.id}
        peaks={trip.region === 'Himalaya'}
      >
        <Text style={[styles.pill, styles.pillLeft]}>{length}</Text>
        <Text style={[styles.pill, styles.pillRight]}>{seats}</Text>
      </TripBanner>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>
            {trip.title}
          </Text>
          <Text style={styles.price}>{price}</Text>
        </View>
        <Text style={styles.route} numberOfLines={1}>
          {route}
        </Text>
        <View style={styles.meta}>
          <Text style={styles.metaText}>{dates}</Text>
          <Text style={styles.metaText}>·</Text>
          <Text style={styles.metaText}>{difficulty}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.85 },
  pill: {
    position: 'absolute',
    top: 12,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    fontSize: 12,
    fontFamily: fonts.semibold,
  },
  pillLeft: { left: 12, backgroundColor: colors.surface, color: colors.ink },
  pillRight: { right: 12, backgroundColor: colors.ink, color: colors.onDark },
  body: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, gap: 6 },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 12,
  },
  title: {
    flex: 1,
    fontFamily: fonts.headingSemibold,
    fontSize: 18,
    color: colors.text,
  },
  price: { fontFamily: fonts.headingBold, fontSize: 17, color: colors.primary },
  route: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  meta: { flexDirection: 'row', gap: 14, paddingTop: 4 },
  metaText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textBody },
});
