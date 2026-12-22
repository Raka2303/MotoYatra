import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useTripQuery } from '@/features/trips/tripDetailsApi';
import { formatDateTime, formatPrice, formatTripDates } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { usePaymentQuery } from './api';

type Props = NativeStackScreenProps<SignedInStackParamList, 'Receipt'>;

export function ReceiptScreen({ route, navigation }: Props) {
  const { tripId, registrationId, notice } = route.params;
  const { data: trip } = useTripQuery(tripId);
  const { data: payment, isLoading } = usePaymentQuery(registrationId);

  if (isLoading || !trip) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const refunded = payment ? payment.refund_amount_paise : 0;
  const paidOn = payment ? new Date(payment.updated_at) : null;

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          title={notice ? 'Back to the trip' : 'See trip details'}
          onPress={() => navigation.popTo('TripDetails', { tripId })}
        />
      }
    >
      <View style={styles.hero}>
        <View style={[styles.badge, notice ? styles.badgeMuted : null]}>
          <Text style={styles.badgeText}>{notice ? '!' : '✓'}</Text>
        </View>
        <Text style={typography.title}>
          {notice ? 'Payment refunded' : "You're in!"}
        </Text>
        <Text style={[typography.body, styles.centerText]}>
          {notice ??
            `Your seat on ${trip.title} is confirmed. The itinerary, meeting point and contacts are now unlocked.`}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Receipt</Text>
        <Line label="Trip" value={trip.title} />
        <Line
          label="Dates"
          value={formatTripDates(trip.start_date, trip.end_date)}
        />
        <Line
          label="Amount paid"
          value={payment ? formatPrice(payment.amount_paise) : '–'}
        />
        {refunded > 0 ? (
          <Line label="Refunded" value={formatPrice(refunded)} />
        ) : null}
        <Line label="Paid on" value={paidOn ? formatDateTime(paidOn) : '–'} />
        <Line label="Payment ID" value={payment?.provider_payment_id ?? '–'} />
      </View>
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={typography.caption}>{label}</Text>
      <Text style={[typography.bodyStrong, styles.value]} selectable>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  hero: { alignItems: 'center', gap: spacing.sm, marginVertical: spacing.lg },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.verified,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeMuted: { backgroundColor: colors.primaryDark },
  badgeText: {
    color: colors.onDark,
    fontFamily: fonts.headingBold,
    fontSize: 30,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 12,
  },
  cardTitle: { ...typography.heading, fontSize: 16 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  value: { flexShrink: 1, textAlign: 'right' },
});
