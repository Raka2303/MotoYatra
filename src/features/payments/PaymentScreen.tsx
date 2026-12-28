import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { selectUser } from '@/features/auth/authSlice';
import { CANCELLATION_OPTIONS } from '@/features/organiser/tripForm';
import { useMyProfile } from '@/features/profile/api';
import {
  useMyRegistration,
  useTripQuery,
} from '@/features/trips/tripDetailsApi';
import { formatDateTime, formatPrice, formatTripDates } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { confirmPayment, createOrder, useRefreshBooking } from './api';
import { CheckoutCancelled, openCheckout } from './checkout';

type Props = NativeStackScreenProps<SignedInStackParamList, 'Payment'>;

export const WAIVER_TEXT =
  "I ride at my own risk. I have a valid driving licence, insurance and a roadworthy bike, and I'll follow the organiser's safety instructions.";

type Stage = 'idle' | 'ordering' | 'checkout' | 'confirming';

const STAGE_LABEL: Record<Stage, string> = {
  idle: '',
  ordering: 'Starting payment…',
  checkout: 'Waiting for Razorpay…',
  confirming: 'Confirming your payment…',
};

/** Review and pay: price, seat deadline, cancellation policy and the rider waiver. */
export function PaymentScreen({ route, navigation }: Props) {
  const { tripId } = route.params;
  const user = useAppSelector(selectUser);
  const userId = user?.id ?? '';
  const { data: trip } = useTripQuery(tripId);
  const { data: registration } = useMyRegistration(tripId, userId);
  const { data: profile } = useMyProfile(userId);
  const refresh = useRefreshBooking(tripId);
  const [accepted, setAccepted] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState<string | null>(null);

  if (!trip || !registration) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const due = registration.payment_due_at
    ? new Date(registration.payment_due_at)
    : null;
  const policy =
    CANCELLATION_OPTIONS.find(o => o.value === trip.cancellation_policy) ??
    CANCELLATION_OPTIONS[0];

  async function pay() {
    setError(null);
    try {
      setStage('ordering');
      const order = await createOrder(registration!.id);
      setStage('checkout');
      const result = await openCheckout(order, {
        name: profile?.name,
        contact: profile?.phone ?? undefined,
      });
      setStage('confirming');
      const confirmed = await confirmPayment(
        order.orderId,
        result.paymentId,
        result.signature,
      );
      refresh();
      navigation.replace('Receipt', {
        tripId,
        registrationId: confirmed.registrationId,
        notice: confirmed.status === 'refunded' ? confirmed.message : undefined,
      });
    } catch (e) {
      setStage('idle');
      if (e instanceof CheckoutCancelled) {
        setError(
          due
            ? `Payment cancelled. Your seat is still held until ${formatDateTime(
                due,
              )}.`
            : 'Payment cancelled.',
        );
      } else {
        setError((e as Error).message);
      }
    }
  }

  const busy = stage !== 'idle';

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          title={
            busy ? STAGE_LABEL[stage] : `Pay ${formatPrice(trip.price_paise)}`
          }
          onPress={pay}
          disabled={!accepted || registration.status !== 'approved'}
          loading={busy}
        />
      }
    >
      <Text style={typography.heading}>{trip.title}</Text>
      <Text style={[typography.caption, styles.gap]}>
        {formatTripDates(trip.start_date, trip.end_date)} · from{' '}
        {trip.start_city}
      </Text>

      <View style={styles.card}>
        <Row label="Seat, own bike" value={formatPrice(trip.price_paise)} />
        <View style={styles.divider} />
        <Row label="Total" value={formatPrice(trip.price_paise)} strong />
        <Text style={typography.caption}>
          UPI, cards and netbanking through Razorpay.
        </Text>
      </View>

      {due ? (
        <View style={styles.notice}>
          <Text style={typography.body}>
            Your seat is held until {formatDateTime(due)}.
          </Text>
        </View>
      ) : null}

      <Text style={styles.section}>Cancellation policy</Text>
      <Text style={[typography.body, styles.gap]}>
        {policy.label}. If the organiser cancels the trip, you get a full
        refund.
      </Text>

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: accepted }}
        onPress={() => setAccepted(a => !a)}
        style={styles.waiver}
      >
        <View style={[styles.box, accepted && styles.boxOn]}>
          {accepted ? <Text style={styles.tick}>✓</Text> : null}
        </View>
        <Text style={[typography.body, styles.flex]}>{WAIVER_TEXT}</Text>
      </Pressable>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {registration.status !== 'approved' ? (
        <Text style={styles.error}>
          This booking can't be paid for right now.
        </Text>
      ) : null}
    </Screen>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={strong ? typography.bodyStrong : typography.body}>
        {label}
      </Text>
      <Text style={strong ? styles.total : typography.body}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  gap: { marginBottom: spacing.md },
  flex: { flex: 1 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
  },
  total: { fontFamily: fonts.headingBold, fontSize: 20, color: colors.text },
  notice: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: 14,
    marginTop: spacing.md,
  },
  section: {
    ...typography.heading,
    fontSize: 16,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  waiver: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: colors.primaryText, fontFamily: fonts.semibold, fontSize: 14 },
  error: {
    color: colors.danger,
    fontFamily: fonts.regular,
    fontSize: 13,
    marginTop: spacing.md,
  },
});
