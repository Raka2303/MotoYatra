import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/Button';
import { ListRow, Stepper, SwitchRow } from '@/components/Controls';
import { DateField, fromIsoDate, toIsoDate } from '@/components/DateField';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { selectUser } from '@/features/auth/authSlice';
import { useCancelTripMutation } from '@/features/payments/api';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  useSaveTripMutation,
  useSetTripStatusMutation,
  useTripForEdit,
} from './api';
import {
  CANCELLATION_OPTIONS,
  MAX_SEATS,
  MIN_SEATS,
  emptyTripForm,
  tripToForm,
  validateTrip,
  type TripErrors,
  type TripFormValues,
} from './tripForm';

type Props = NativeStackScreenProps<SignedInStackParamList, 'EditTrip'>;

/** Quick edits to a published trip, with links to the full sections. */
export function EditTripScreen({ route, navigation }: Props) {
  const { tripId } = route.params;
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: existing, isLoading } = useTripForEdit(tripId);
  const [saveTrip, save] = useSaveTripMutation();
  const [setTripStatus, setStatus] = useSetTripStatusMutation();
  const [cancelTripNow, cancel] = useCancelTripMutation();
  const [values, setValues] = useState<TripFormValues>(emptyTripForm);
  const [errors, setErrors] = useState<TripErrors>({});

  useEffect(() => {
    if (existing) {
      setValues(tripToForm(existing.trip, existing.privateDetails));
    }
  }, [existing]);

  if (isLoading || !existing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const { trip, bookedSeats, paidSeats } = existing;
  const set = <K extends keyof TripFormValues>(
    key: K,
    value: TripFormValues[K],
  ) => setValues(v => ({ ...v, [key]: value }));
  const today = toIsoDate(new Date());
  const canToggleBookings =
    trip.status === 'published' || trip.status === 'full';
  const editSection = (step: 1 | 2 | 3) =>
    navigation.navigate('TripForm', { tripId, step });

  function submit() {
    const { errors: next, payload } = validateTrip(
      values,
      trip.status,
      today,
      bookedSeats,
    );
    setErrors(next);
    if (payload) {
      saveTrip({ userId, tripId, payload, status: trip.status })
        .unwrap()
        .then(() => navigation.goBack())
        .catch(() => undefined); // shown below the form
    }
  }

  function cancelTrip() {
    Alert.alert(
      'Cancel this trip?',
      paidSeats > 0
        ? `All ${paidSeats} paid ${
            paidSeats === 1 ? 'rider gets' : 'riders get'
          } a full refund, and open requests are closed. This can’t be undone.`
        : 'Riders who asked to join will see it as cancelled. This can’t be undone.',
      [
        { text: 'Keep trip', style: 'cancel' },
        {
          text: 'Cancel trip',
          style: 'destructive',
          onPress: () =>
            cancelTripNow(tripId)
              .unwrap()
              .then(() => navigation.popToTop())
              .catch(() => undefined), // shown under the button
        },
      ],
    );
  }

  const policy = CANCELLATION_OPTIONS.find(
    o => o.value === values.cancellationPolicy,
  );

  return (
    <Screen
      edges={['bottom']}
      footer={
        <Button
          title="Save changes"
          onPress={submit}
          loading={save.isLoading}
        />
      }
    >
      <Text style={[typography.heading, styles.heading]}>{trip.title}</Text>
      {bookedSeats > 0 ? (
        <View style={styles.notice}>
          <Text style={typography.body}>
            {bookedSeats} {bookedSeats === 1 ? 'rider has' : 'riders have'}{' '}
            booked. If you change the dates or price, let them know first.
          </Text>
        </View>
      ) : null}

      <TextField
        label="Trip name"
        value={values.title}
        onChangeText={t => set('title', t)}
        error={errors.title}
        maxLength={120}
      />
      <View style={styles.row}>
        <DateField
          label="Start date"
          value={values.startDate}
          minimumDate={new Date()}
          onChange={d => {
            set('startDate', d);
            if (values.endDate < d) {
              set('endDate', d);
            }
          }}
          error={errors.startDate}
        />
        <DateField
          label="End date"
          value={values.endDate}
          minimumDate={fromIsoDate(values.startDate) ?? new Date()}
          onChange={d => set('endDate', d)}
          error={errors.endDate}
        />
      </View>
      <TextField
        label="Price per rider (₹)"
        keyboardType="number-pad"
        value={values.priceRupees}
        onChangeText={t => set('priceRupees', t)}
        error={errors.priceRupees}
        maxLength={9}
      />
      <Stepper
        label="Total seats"
        hint={
          bookedSeats > 0
            ? `Seats can't go below the ${bookedSeats} already booked.`
            : undefined
        }
        value={values.seats}
        min={Math.max(MIN_SEATS, bookedSeats)}
        max={MAX_SEATS}
        onChange={n => set('seats', n)}
        error={errors.seats}
      />

      <View style={styles.rows}>
        <ListRow
          label="Route, region and about"
          value={
            values.endPoint
              ? `${values.startCity} → ${values.endPoint}`
              : values.startCity
          }
          onPress={() => editSection(1)}
        />
        <ListRow
          label="Itinerary"
          value={`${values.itinerary.filter(d => d.title).length} days`}
          onPress={() => editSection(2)}
        />
        <ListRow
          label="What’s included"
          value={`${values.inclusions.length} items`}
          onPress={() => editSection(3)}
        />
        <ListRow
          label="Rental bikes"
          value={
            values.rentalOffered
              ? `On · ₹${Number(values.rentalPriceRupees || 0).toLocaleString(
                  'en-IN',
                )}`
              : 'Off'
          }
          onPress={() => editSection(3)}
        />
        <ListRow
          label="Cancellation policy"
          value={policy?.short}
          onPress={() => editSection(3)}
        />
      </View>

      {canToggleBookings ? (
        <SwitchRow
          label="Accepting new riders"
          note={
            trip.status === 'published'
              ? 'Riders can ask to join'
              : 'Bookings are closed'
          }
          value={trip.status === 'published'}
          disabled={setStatus.isLoading}
          onChange={open =>
            setTripStatus({ tripId, status: open ? 'published' : 'full' })
          }
        />
      ) : null}
      {setStatus.error ? (
        <Text style={styles.error}>{setStatus.error.message}</Text>
      ) : null}
      {save.error ? (
        <Text style={styles.error}>{save.error.message}</Text>
      ) : null}

      {trip.status !== 'cancelled' && trip.status !== 'completed' ? (
        <View style={styles.danger}>
          <Pressable
            accessibilityRole="button"
            onPress={cancelTrip}
            disabled={cancel.isLoading}
            style={styles.dangerButton}
          >
            <Text style={styles.dangerText}>
              {cancel.isLoading
                ? 'Cancelling and refunding…'
                : 'Cancel this trip'}
            </Text>
          </Pressable>
          <Text style={typography.caption}>
            {paidSeats === 0
              ? 'No one has paid yet, so there is nothing to refund.'
              : 'All riders get a full refund if you cancel.'}
          </Text>
          {cancel.error ? (
            <Text style={styles.error}>{cancel.error.message}</Text>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { marginBottom: spacing.sm },
  notice: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: spacing.md,
  },
  row: { flexDirection: 'row', gap: 12 },
  rows: {
    borderRadius: radius.md,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  danger: { gap: 6, marginTop: spacing.sm, marginBottom: spacing.lg },
  dangerButton: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.danger,
  },
  error: {
    color: colors.danger,
    fontFamily: fonts.regular,
    fontSize: 13,
    marginBottom: spacing.md,
  },
});
