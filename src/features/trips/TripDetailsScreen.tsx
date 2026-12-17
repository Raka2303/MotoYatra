import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Button } from '@/components/Button';
import { selectUser } from '@/features/auth/authSlice';
import { chatAccess, useUnreadCounts } from '@/features/chat/api';
import { ChatEntry } from '@/features/chat/ChatEntry';
import { useOpenDirectChat } from '@/features/messages/api';
import { useCancelBooking, useRefundQuote } from '@/features/payments/api';
import { formatPrice, formatTripDates, initials } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { bookingState } from './bookingState';
import { TripBanner } from './TripBanner';
import { DIFFICULTY } from './TripCard';
import {
  useMyRegistration,
  usePrivateDetails,
  useRequestToJoin,
  useTrip,
} from './tripDetailsApi';

type Props = NativeStackScreenProps<SignedInStackParamList, 'TripDetails'>;

const numberFormat = new Intl.NumberFormat('en-IN');

export function TripDetailsScreen({ route, navigation }: Props) {
  const { tripId } = route.params;
  const insets = useSafeAreaInsets();
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: trip, isLoading, isError, error, refetch } = useTrip(tripId);
  const { data: registration } = useMyRegistration(tripId, userId);
  const isOrganiser = trip?.organiser_id === userId;
  const isMember = isOrganiser || registration?.status === 'paid';
  const { data: privateDetails } = usePrivateDetails(tripId, isMember);
  const requestToJoin = useRequestToJoin(tripId, userId);
  const { data: refundQuote } = useRefundQuote(
    registration?.id,
    registration?.status === 'paid',
  );
  const cancelBooking = useCancelBooking(tripId, userId);
  const { data: unread } = useUnreadCounts(userId);
  const openDirect = useOpenDirectChat();

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (isError || !trip) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>
          Couldn't load this trip. {error?.message}
        </Text>
        <Button title="Try again" onPress={() => refetch()} />
        <Button
          title="Back to trips"
          variant="secondary"
          onPress={() => navigation.goBack()}
        />
      </View>
    );
  }

  // Older local databases may not have these columns yet; treat them as empty.
  const outline = trip.itinerary_outline ?? [];
  const inclusions = trip.inclusions ?? [];
  const booking = bookingState(
    registration,
    trip.seats_left,
    isOrganiser,
    trip.price_paise,
  );
  const isPaid = registration?.status === 'paid';
  const chat = chatAccess(isOrganiser, registration ?? null);
  const canMessageOrganiser =
    !isOrganiser &&
    !!registration &&
    ['requested', 'approved', 'waitlisted', 'paid'].includes(
      registration.status,
    );

  function messageOrganiser() {
    openDirect.mutate(
      { tripId, otherId: trip!.organiser_id },
      {
        onSuccess: chatId =>
          navigation.navigate('DirectChat', {
            chatId,
            name: trip!.organiser?.display_name ?? 'Organiser',
            tripTitle: trip!.title,
          }),
        onError: e => Alert.alert('Message organiser', e.message),
      },
    );
  }

  function askToCancel() {
    const back = refundQuote ?? 0;
    Alert.alert(
      'Cancel your seat?',
      back > 0
        ? `You'll get ${formatPrice(
            back,
          )} back under this trip's cancellation policy.`
        : "Under this trip's cancellation policy you won't get a refund now.",
      [
        { text: 'Keep my seat', style: 'cancel' },
        {
          text: 'Cancel seat',
          style: 'destructive',
          onPress: () => cancelBooking.mutate(registration!.id),
        },
      ],
    );
  }
  const eyebrow = [trip.region, DIFFICULTY[trip.difficulty]]
    .filter(Boolean)
    .join(' · ')
    .toUpperCase();
  const organiserName = trip.organiser?.display_name ?? 'Trip organiser';
  const verified = trip.organiser?.kyc_status === 'approved';

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 140 + insets.bottom }}
      >
        <TripBanner
          seed={trip.region ?? trip.id}
          peaks={trip.region === 'Himalaya'}
          height={260}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to trips"
            onPress={() => navigation.goBack()}
            style={[styles.back, { top: insets.top + 8 }]}
          >
            <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
              <Path
                d="m15 18-6-6 6-6"
                fill="none"
                stroke={colors.ink}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
        </TripBanner>

        <View style={styles.body}>
          <View style={styles.titleBlock}>
            {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
            <Text style={typography.title} accessibilityRole="header">
              {trip.title}
            </Text>
            <Text style={styles.route}>
              {trip.route_summary ?? `From ${trip.start_city}`}
            </Text>
          </View>

          <View style={styles.facts}>
            <Fact
              label="Dates"
              value={formatTripDates(trip.start_date, trip.end_date)}
            />
            <Fact
              label="Distance"
              value={
                trip.distance_km
                  ? `${numberFormat.format(trip.distance_km)} km`
                  : '–'
              }
            />
            <Fact
              label="Seats left"
              value={
                trip.seats_left > 0
                  ? `${trip.seats_left} of ${trip.seats}`
                  : 'Full'
              }
            />
          </View>

          {chat !== 'none' ? (
            <ChatEntry
              title={chat === 'full' ? 'Trip chat' : 'Announcements'}
              note={
                chat === 'full'
                  ? 'Talk to the organiser and your group'
                  : 'Updates from the organiser before you pay'
              }
              unread={unread?.[tripId]}
              onPress={() =>
                navigation.navigate('Chat', { tripId, title: trip.title })
              }
            />
          ) : null}

          <View style={styles.organiser}>
            <View style={styles.organiserAvatar}>
              <Text style={styles.organiserInitials}>
                {initials(organiserName)}
              </Text>
            </View>
            <View style={styles.organiserText}>
              <Text style={typography.bodyStrong}>{organiserName}</Text>
              <Text style={typography.caption}>
                Trip organiser{verified ? ' · Verified' : ''}
              </Text>
            </View>
            {verified ? (
              <Svg
                width={20}
                height={20}
                viewBox="0 0 24 24"
                accessibilityLabel="Verified organiser"
                accessibilityRole="image"
              >
                <Path
                  d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <Path
                  d="m9 12 2 2 4-4"
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            ) : null}
            {canMessageOrganiser ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Message ${organiserName}`}
                onPress={messageOrganiser}
                disabled={openDirect.isPending}
                hitSlop={8}
                style={styles.messageButton}
              >
                <Text style={styles.link}>Message</Text>
              </Pressable>
            ) : null}
          </View>

          {trip.public_summary ? (
            <Text style={styles.summary}>{trip.public_summary}</Text>
          ) : null}

          {outline.length ? (
            <View style={styles.section}>
              <Text style={typography.heading}>Itinerary</Text>
              {outline.map((d, i) => (
                <View key={`${d.day}-${i}`} style={styles.day}>
                  <View style={styles.dayRail}>
                    <Text style={styles.dayBadge}>{d.day}</Text>
                    <View style={styles.dayLine} />
                  </View>
                  <View style={styles.dayText}>
                    <Text style={typography.bodyStrong}>{d.title}</Text>
                    {d.note ? (
                      <Text style={typography.caption}>{d.note}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {inclusions.length ? (
            <View style={styles.section}>
              <Text style={typography.heading}>What's included</Text>
              <View style={styles.tags}>
                {inclusions.map(item => (
                  <Text key={item} style={styles.tag}>
                    {item}
                  </Text>
                ))}
              </View>
            </View>
          ) : null}

          {isMember && privateDetails ? (
            <View style={[styles.section, styles.privateCard]}>
              <Text style={typography.heading}>For confirmed riders</Text>
              {privateDetails.meeting_point_name ? (
                <Detail
                  label="Meeting point"
                  value={privateDetails.meeting_point_name}
                />
              ) : null}
              {privateDetails.contact_info ? (
                <Detail
                  label="Organiser contact"
                  value={privateDetails.contact_info}
                />
              ) : null}
              {privateDetails.packing_list ? (
                <Detail
                  label="Packing list"
                  value={privateDetails.packing_list}
                />
              ) : null}
              {privateDetails.itinerary ? (
                <Detail
                  label="Full itinerary"
                  value={privateDetails.itinerary}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View
        style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 14) + 8 }]}
      >
        <View style={styles.barRow}>
          <View>
            <Text style={styles.price}>{formatPrice(trip.price_paise)}</Text>
            <Text style={typography.label}>per rider, own bike</Text>
          </View>
          <Button
            title={booking.label}
            onPress={() =>
              booking.canPay
                ? navigation.navigate('Payment', { tripId })
                : requestToJoin.mutate()
            }
            disabled={!booking.canRequest && !booking.canPay}
            loading={requestToJoin.isPending}
            style={styles.barButton}
          />
        </View>
        {requestToJoin.error ? (
          <Text style={styles.error}>{requestToJoin.error.message}</Text>
        ) : booking.note ? (
          <Text style={styles.note}>{booking.note}</Text>
        ) : null}
        {isPaid ? (
          <View style={styles.paidLinks}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                navigation.navigate('Receipt', {
                  tripId,
                  registrationId: registration!.id,
                })
              }
              hitSlop={8}
            >
              <Text style={styles.link}>View receipt</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={askToCancel}
              disabled={cancelBooking.isPending}
              hitSlop={8}
            >
              <Text style={styles.cancelLink}>
                {cancelBooking.isPending ? 'Cancelling…' : 'Cancel my seat'}
              </Text>
            </Pressable>
          </View>
        ) : null}
        {cancelBooking.error ? (
          <Text style={styles.error}>{cancelBooking.error.message}</Text>
        ) : null}
        {cancelBooking.data ? (
          <Text style={styles.note}>
            Seat cancelled.{' '}
            {cancelBooking.data.refundPaise > 0
              ? `${formatPrice(
                  cancelBooking.data.refundPaise,
                )} will reach your account in 5 to 7 working days.`
              : ''}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={typography.label}>{label}</Text>
      <Text style={typography.bodyStrong}>{value}</Text>
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={typography.label}>{label}</Text>
      <Text style={typography.body}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  message: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  back: {
    position: 'absolute',
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: 22 },
  titleBlock: { gap: 6 },
  eyebrow: { fontSize: 13, fontFamily: fonts.semibold, color: '#0F766E' },
  route: { fontSize: 14, fontFamily: fonts.regular, color: colors.textMuted },
  facts: { flexDirection: 'row', gap: spacing.sm },
  fact: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: 12,
    gap: 2,
  },
  organiser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderRadius: 16,
  },
  organiserAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  organiserInitials: {
    color: colors.onDark,
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  organiserText: { flex: 1, gap: 2 },
  summary: { ...typography.body, color: colors.textBody, lineHeight: 22 },
  section: { gap: 12 },
  day: { flexDirection: 'row', gap: 12 },
  dayRail: { width: 44, alignItems: 'center' },
  dayBadge: {
    minWidth: 40,
    height: 28,
    paddingHorizontal: 4,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: colors.primaryTint,
    color: colors.primaryDark,
    fontSize: 12,
    fontFamily: fonts.semibold,
    textAlign: 'center',
    lineHeight: 28,
  },
  dayLine: {
    flex: 1,
    width: 2,
    minHeight: 12,
    backgroundColor: colors.borderSoft,
  },
  dayText: { flex: 1, gap: 2, paddingBottom: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.background,
    fontSize: 13,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  privateCard: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  detail: { gap: 2 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
    gap: 6,
  },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  barButton: { flex: 1 },
  price: { fontFamily: fonts.headingBold, fontSize: 22, color: colors.text },
  note: { ...typography.caption, textAlign: 'center' },
  paidLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
    marginTop: 6,
  },
  messageButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
  },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary },
  cancelLink: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.danger,
  },
  error: {
    color: colors.danger,
    fontFamily: fonts.regular,
    fontSize: 13,
    textAlign: 'center',
  },
});
