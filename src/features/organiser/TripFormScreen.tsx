import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/Button';
import { ChipGroup, MultiChipGroup } from '@/components/ChipGroup';
import { Stepper, SwitchRow } from '@/components/Controls';
import { DateField, fromIsoDate, toIsoDate } from '@/components/DateField';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { selectUser } from '@/features/auth/authSlice';
import type { TripDifficulty, TripStatus } from '@/lib/database.types';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { useMyOrganiser, useSaveTripMutation, useTripForEdit } from './api';
import {
  CANCELLATION_OPTIONS,
  INCLUSION_OPTIONS,
  MAX_SEATS,
  MIN_SEATS,
  REGIONS,
  STEPS,
  emptyTripForm,
  firstStepWithError,
  payoutPerRider,
  tripToForm,
  validateTrip,
  type Step,
  type TripErrors,
  type TripFormValues,
} from './tripForm';

type Props = NativeStackScreenProps<SignedInStackParamList, 'TripForm'>;

const DIFFICULTIES: { value: TripDifficulty; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'advanced', label: 'Advanced' },
];

/**
 * Create a trip in three steps (Basics, Itinerary, Price & publish).
 * With a tripId it continues a draft; with a tripId and a step it edits
 * just that part of a live trip (opened from Edit trip).
 */
export function TripFormScreen({ route, navigation }: Props) {
  const tripId = route.params?.tripId;
  const onlyStep = route.params?.step;
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: organiser } = useMyOrganiser(userId);
  const { data: existing, isLoading } = useTripForEdit(tripId);
  const [saveTrip, save] = useSaveTripMutation();
  const [values, setValues] = useState<TripFormValues>(emptyTripForm);
  const [errors, setErrors] = useState<TripErrors>({});
  const [step, setStep] = useState<Step>(onlyStep ?? 1);

  useEffect(() => {
    if (existing) {
      setValues(tripToForm(existing.trip, existing.privateDetails));
    }
  }, [existing]);

  const currentStatus: TripStatus = existing?.trip.status ?? 'draft';
  const isDraft = currentStatus === 'draft';
  const verified = organiser?.kyc_status === 'approved';
  const today = toIsoDate(new Date());
  const commission = organiser?.commission_rate ?? 0.05;
  const payout = payoutPerRider(values.priceRupees, commission);

  const set = <K extends keyof TripFormValues>(
    key: K,
    value: TripFormValues[K],
  ) => setValues(v => ({ ...v, [key]: value }));

  function submit(status: TripStatus) {
    const { errors: next, payload } = validateTrip(
      values,
      status,
      today,
      existing?.bookedSeats ?? 0,
    );
    setErrors(next);
    if (!payload) {
      const bad = firstStepWithError(next);
      if (bad && !onlyStep) {
        setStep(bad);
      }
      return;
    }
    saveTrip({ userId, tripId, payload, status })
      .unwrap()
      .then(id => {
        if (status === 'draft' || tripId) {
          navigation.goBack();
        } else {
          navigation.replace('ManageTrip', {
            tripId: id,
            title: payload.trip.title,
          });
        }
      })
      .catch(() => undefined); // shown at the bottom of the form
  }

  useLayoutEffect(() => {
    navigation.setOptions({
      title: onlyStep
        ? STEPS[onlyStep - 1]
        : tripId
        ? 'Finish your trip'
        : 'Create a trip',
      headerRight: isDraft
        ? () => (
            <Pressable
              accessibilityRole="button"
              onPress={() => submit('draft')}
              disabled={save.isLoading}
              hitSlop={8}
            >
              <Text style={styles.headerAction}>Save draft</Text>
            </Pressable>
          )
        : undefined,
    });
  });

  if (tripId && isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const updateDay = (i: number, key: 'title' | 'note', text: string) =>
    set(
      'itinerary',
      values.itinerary.map((d, j) => (j === i ? { ...d, [key]: text } : d)),
    );
  const inclusionOptions = [
    ...INCLUSION_OPTIONS,
    ...values.inclusions.filter(i => !INCLUSION_OPTIONS.includes(i)),
  ];

  const footer =
    onlyStep || !isDraft ? (
      <Button
        title="Save changes"
        onPress={() => submit(currentStatus)}
        loading={save.isLoading}
      />
    ) : (
      <View style={styles.footerRow}>
        {step > 1 ? (
          <Button
            title="Back"
            variant="secondary"
            style={styles.flex}
            onPress={() => setStep((step - 1) as Step)}
          />
        ) : null}
        {step < 3 ? (
          <Button
            title={step === 1 ? 'Next: itinerary' : 'Next: price'}
            style={styles.flex2}
            onPress={() => setStep((step + 1) as Step)}
          />
        ) : (
          <Button
            title="Publish trip"
            style={styles.flex2}
            onPress={() => submit('published')}
            loading={save.isLoading}
            disabled={!verified}
          />
        )}
      </View>
    );

  const showStep = (s: Step) =>
    onlyStep ? onlyStep === s : step === s || !isDraft;

  return (
    <Screen edges={['bottom']} footer={footer}>
      {!onlyStep && isDraft ? (
        <View style={styles.steps} accessibilityRole="tablist">
          {STEPS.map((label, i) => {
            const n = (i + 1) as Step;
            return (
              <Pressable
                key={label}
                accessibilityRole="tab"
                accessibilityState={{ selected: n === step }}
                onPress={() => setStep(n)}
                style={styles.stepItem}
              >
                <View style={[styles.stepBar, n <= step && styles.stepBarOn]} />
                <Text
                  style={[styles.stepLabel, n === step && styles.stepLabelOn]}
                >
                  {n}. {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {showStep(1) ? (
        <>
          <TextField
            label="Trip name"
            placeholder="Spiti Valley Circuit"
            value={values.title}
            onChangeText={t => set('title', t)}
            error={errors.title}
            maxLength={120}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField
                label="Start point"
                placeholder="Manali"
                value={values.startCity}
                onChangeText={t => set('startCity', t)}
                error={errors.startCity}
              />
            </View>
            <View style={styles.flex}>
              <TextField
                label="End point"
                placeholder="Shimla"
                value={values.endPoint}
                onChangeText={t => set('endPoint', t)}
                maxLength={80}
              />
            </View>
          </View>
          <View style={styles.row}>
            <DateField
              label="Start date"
              value={values.startDate}
              minimumDate={new Date()}
              onChange={d => {
                set('startDate', d);
                if (!values.endDate || values.endDate < d) {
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
          <ChipGroup
            label="Difficulty"
            options={DIFFICULTIES}
            value={values.difficulty}
            onChange={d => set('difficulty', d)}
            error={errors.difficulty}
          />
          <ChipGroup
            label="Region (riders filter by this)"
            options={REGIONS.map(r => ({ value: r, label: r }))}
            value={values.region}
            onChange={r => set('region', r)}
            error={errors.region}
          />
          <Stepper
            label="Total seats"
            hint="Riders, not counting pillions"
            value={values.seats}
            min={Math.max(MIN_SEATS, existing?.bookedSeats ?? 0)}
            max={MAX_SEATS}
            onChange={n => set('seats', n)}
            error={errors.seats}
          />
          <TextField
            label="About this trip"
            placeholder="Nine days through Spiti's high passes and villages, with a backup vehicle and mechanic all the way."
            value={values.summary}
            onChangeText={t => set('summary', t)}
            multiline
            style={styles.multiline}
          />
        </>
      ) : null}

      {showStep(2) ? (
        <>
          <Text style={styles.section}>Itinerary</Text>
          <Text style={[typography.caption, styles.hint]}>
            Add each day's route. Riders see this on the trip page.
          </Text>
          {errors.itinerary ? (
            <Text style={styles.error}>{errors.itinerary}</Text>
          ) : null}
          {values.itinerary.map((d, i) => (
            <View key={i} style={styles.dayCard}>
              <View style={styles.dayHead}>
                <Text style={styles.dayBadge}>{d.day || `D${i + 1}`}</Text>
                {values.itinerary.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove day ${i + 1}`}
                    onPress={() =>
                      set(
                        'itinerary',
                        values.itinerary
                          .filter((_, j) => j !== i)
                          .map((x, j) => ({ ...x, day: `D${j + 1}` })),
                      )
                    }
                    hitSlop={8}
                  >
                    <Text style={styles.removeText}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
              <TextField
                label="Route"
                placeholder="Manali → Kaza"
                value={d.title}
                onChangeText={t => updateDay(i, 'title', t)}
              />
              <TextField
                label="Note"
                placeholder="200 km via Kunzum La"
                value={d.note ?? ''}
                onChangeText={t => updateDay(i, 'note', t)}
              />
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              set('itinerary', [
                ...values.itinerary,
                { day: `D${values.itinerary.length + 1}`, title: '', note: '' },
              ])
            }
            style={styles.addDay}
          >
            <Text style={styles.addText}>+ Add day</Text>
          </Pressable>

          <Text style={styles.section}>For confirmed riders only</Text>
          <Text style={[typography.caption, styles.hint]}>
            Only riders who have paid can see these.
          </Text>
          <TextField
            label="Meeting point"
            placeholder="Mall Road, Manali, 7 AM"
            value={values.meetingPoint}
            onChangeText={t => set('meetingPoint', t)}
          />
          <TextField
            label="Contact for riders"
            placeholder="Road captain: +91 …"
            value={values.contactInfo}
            onChangeText={t => set('contactInfo', t)}
          />
          <TextField
            label="Packing list"
            placeholder="Riding gear, rain cover, warm layers…"
            value={values.packingList}
            onChangeText={t => set('packingList', t)}
            multiline
            style={styles.multiline}
          />
        </>
      ) : null}

      {showStep(3) ? (
        <>
          <TextField
            label="Price per rider, own bike (₹)"
            keyboardType="number-pad"
            placeholder="38500"
            value={values.priceRupees}
            onChangeText={t => set('priceRupees', t)}
            error={errors.priceRupees}
            maxLength={9}
          />
          <SwitchRow
            label="Offer rental bikes"
            note={
              values.rentalOffered && values.rentalPriceRupees
                ? `Riders can add a bike for ₹${Number(
                    values.rentalPriceRupees,
                  ).toLocaleString('en-IN')}`
                : 'Let riders without a bike join'
            }
            value={values.rentalOffered}
            onChange={v => set('rentalOffered', v)}
          />
          {values.rentalOffered ? (
            <TextField
              label="Rental bike price (₹)"
              keyboardType="number-pad"
              placeholder="12000"
              value={values.rentalPriceRupees}
              onChangeText={t => set('rentalPriceRupees', t)}
              error={errors.rentalPriceRupees}
              maxLength={8}
            />
          ) : null}
          <MultiChipGroup
            label="What's included"
            options={inclusionOptions}
            value={values.inclusions}
            onChange={v => set('inclusions', v)}
          />
          <ChipGroup
            label="Cancellation policy"
            options={CANCELLATION_OPTIONS.map(o => ({
              value: o.value,
              label: o.label,
            }))}
            value={values.cancellationPolicy}
            onChange={v => set('cancellationPolicy', v)}
          />
          <SwitchRow
            label="Approve riders automatically"
            note="Otherwise you review each request."
            value={values.autoApprove}
            onChange={v => set('autoApprove', v)}
          />
          {payout !== null ? (
            <View style={styles.feeNote}>
              <Text style={typography.body}>
                You receive ₹{payout.toLocaleString('en-IN')} per rider after
                MotoYatra's {Math.round(commission * 100)}% fee. Payouts reach
                your bank 3 days after the trip ends.
              </Text>
            </View>
          ) : null}
          {isDraft && !verified ? (
            <Text style={[typography.caption, styles.hint]}>
              You can publish once your organiser account is verified. Save it
              as a draft for now.
            </Text>
          ) : null}
        </>
      ) : null}

      {save.error ? (
        <Text style={styles.error}>{save.error.message}</Text>
      ) : null}
      {Object.keys(errors).length ? (
        <Text style={styles.error}>Fix the highlighted fields.</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerAction: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.primary,
  },
  steps: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  stepItem: { flex: 1, gap: 6 },
  stepBar: { height: 4, borderRadius: 2, backgroundColor: colors.borderSoft },
  stepBarOn: { backgroundColor: colors.primary },
  stepLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textMuted,
  },
  stepLabelOn: { color: colors.primaryDark, fontFamily: fonts.semibold },
  section: {
    ...typography.heading,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  hint: { marginBottom: spacing.md },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  flex2: { flex: 2 },
  footerRow: { flexDirection: 'row', gap: 12 },
  multiline: { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' },
  dayCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    padding: 14,
    paddingBottom: 4,
    marginBottom: 12,
  },
  dayHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  dayBadge: {
    fontFamily: fonts.headingBold,
    fontSize: 14,
    color: colors.primaryDark,
    backgroundColor: colors.primaryTint,
    borderRadius: 8,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  addDay: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    marginBottom: spacing.lg,
  },
  addText: { fontSize: 15, fontFamily: fonts.semibold, color: colors.primary },
  removeText: {
    fontSize: 14,
    fontFamily: fonts.semibold,
    color: colors.danger,
  },
  feeNote: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: spacing.md,
  },
  error: {
    color: colors.danger,
    fontFamily: fonts.regular,
    fontSize: 13,
    marginBottom: spacing.md,
  },
});
