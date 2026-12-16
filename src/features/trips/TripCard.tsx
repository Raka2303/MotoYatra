import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Trip } from '@/lib/database.types';
import { formatDateRange, formatPrice } from '@/lib/format';
import { colors, radius, spacing, typography } from '@/theme';

export function TripCard({ trip }: { trip: Trip }) {
  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`${trip.title}, from ${trip.start_city}`}
    >
      <Text style={typography.heading}>{trip.title}</Text>
      <Text style={styles.meta}>
        From {trip.start_city} ·{' '}
        {formatDateRange(trip.start_date, trip.end_date)}
      </Text>
      <View style={styles.row}>
        <Text style={styles.price}>{formatPrice(trip.price_paise)}</Text>
        {trip.status === 'full' ? (
          <Text style={styles.badge}>Full</Text>
        ) : trip.min_cc ? (
          <Text style={typography.caption}>{trip.min_cc} cc and above</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  meta: { ...typography.caption, marginTop: spacing.xs },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  price: { fontSize: 16, fontWeight: '700', color: colors.text },
  badge: { color: colors.danger, fontWeight: '600' },
});
