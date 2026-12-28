import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Badge, SegmentedTabs, SwitchRow } from '@/components/Controls';
import { selectUser } from '@/features/auth/authSlice';
import { useUnreadCounts } from '@/features/chat/api';
import { ChatIconButton } from '@/features/chat/ChatEntry';
import { useInbox, useOpenDirectChatMutation } from '@/features/messages/api';
import { useTripQuery } from '@/features/trips/tripDetailsApi';
import type { ApiError } from '@/store/api';
import type { TripStatus } from '@/lib/database.types';
import { formatTripDates, initials, timeAgo } from '@/lib/format';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  groupRequests,
  useMyOrganiser,
  useSetTripStatusMutation,
  useRespondToRequestMutation,
  useSetAutoApproveMutation,
  useTripRequestsQuery,
  type Decision,
  type TripRequest,
} from './api';

type Props = NativeStackScreenProps<SignedInStackParamList, 'ManageTrip'>;

type Action = {
  decision: Decision;
  label: string;
  kind: 'primary' | 'secondary' | 'danger';
};

const ACTIONS: Record<'waiting' | 'approved' | 'waitlisted', Action[]> = {
  waiting: [
    { decision: 'rejected', label: 'Decline', kind: 'danger' },
    { decision: 'waitlisted', label: 'Waitlist', kind: 'secondary' },
    { decision: 'approved', label: 'Approve', kind: 'primary' },
  ],
  approved: [
    { decision: 'waitlisted', label: 'Move to waitlist', kind: 'secondary' },
  ],
  waitlisted: [
    { decision: 'approved', label: 'Approve', kind: 'primary' },
    { decision: 'rejected', label: 'Decline', kind: 'danger' },
  ],
};

export function ManageTripScreen({ route, navigation }: Props) {
  const { tripId } = route.params;
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: trip } = useTripQuery(tripId);
  const {
    data: requests = [],
    isLoading,
    refetch,
  } = useTripRequestsQuery(tripId);
  const pull = usePullToRefresh(refetch);
  const { data: organiser } = useMyOrganiser(userId);
  const [respondToRequest, respond] = useRespondToRequestMutation();
  const [setTripStatus, setStatus] = useSetTripStatusMutation();
  const [setAutoApprove, autoApprove] = useSetAutoApproveMutation();
  const [tab, setTab] = useState<'requests' | 'riders'>('requests');
  const groups = groupRequests(requests);
  const full = !!trip && trip.seats_left <= 0;
  const riders = [...groups.approved, ...groups.paid];
  const verified = organiser?.kyc_status === 'approved';
  const { data: unread } = useUnreadCounts(userId);
  const hasChat = !!trip && trip.status !== 'draft';
  const { data: inbox } = useInbox(userId);
  const chatUnread =
    (unread?.[tripId] ?? 0) +
    (inbox ?? [])
      .filter(c => c.trip_id === tripId)
      .reduce((sum, c) => sum + c.unread, 0);

  // The trip's chats (group chat first, then private chats) open from the
  // header's top-right corner.
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: hasChat
        ? () => (
            <ChatIconButton
              label="Trip chats"
              unread={chatUnread}
              size={36}
              onPress={() =>
                navigation.navigate('TripChats', {
                  tripId,
                  title: trip?.title ?? route.params.title,
                })
              }
            />
          )
        : undefined,
    });
  }, [
    navigation,
    hasChat,
    chatUnread,
    tripId,
    trip?.title,
    route.params.title,
  ]);

  const [openDirect] = useOpenDirectChatMutation();
  const message = (request: TripRequest) => {
    const riderId = request.rider?.id;
    if (!riderId) {
      return;
    }
    openDirect({ tripId, otherId: riderId })
      .unwrap()
      .then(chatId =>
        navigation.navigate('DirectChat', {
          chatId,
          name: request.rider?.name ?? 'Rider',
          tripTitle: trip?.title ?? '',
        }),
      )
      .catch((e: ApiError) => Alert.alert('Message', e.message));
  };

  const act = (request: TripRequest, action: Action) =>
    respondToRequest({
      tripId,
      registrationId: request.id,
      decision: action.decision,
    });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
          tintColor={colors.primary}
        />
      }
    >
      {trip ? (
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.flex}>
              <Text style={typography.heading}>{trip.title}</Text>
              <Text style={typography.caption}>
                {formatTripDates(trip.start_date, trip.end_date)} ·{' '}
                {STATUS_LABEL[trip.status]}
              </Text>
            </View>
            <SmallButton
              label="Edit"
              onPress={() =>
                trip.status === 'draft'
                  ? navigation.navigate('TripForm', { tripId })
                  : navigation.navigate('EditTrip', { tripId })
              }
            />
          </View>
          <View style={styles.statsRow}>
            <Stat
              value={`${trip.seats - trip.seats_left}/${trip.seats}`}
              label="Seats filled"
            />
            <Stat
              value={formatCompactRupees(groups.paid.length * trip.price_paise)}
              label="Collected"
            />
            <Stat
              value={String(daysToGo(trip.start_date, new Date()))}
              label="Days to go"
            />
          </View>
          <View style={styles.headerActions}>
            <SmallButton
              label="Preview trip page"
              onPress={() => navigation.navigate('TripDetails', { tripId })}
            />
            {statusActions(trip.status, verified, groups.paid.length).map(a => (
              <SmallButton
                key={a.status}
                label={a.label}
                primary={a.primary}
                disabled={setStatus.isLoading}
                onPress={() => setTripStatus({ tripId, status: a.status })}
              />
            ))}
          </View>
          {trip.status === 'draft' && !verified ? (
            <Text style={typography.caption}>
              You can publish once your organiser account is verified.
            </Text>
          ) : null}
          {setStatus.error ? (
            <Text style={styles.error}>{setStatus.error.message}</Text>
          ) : null}
        </View>
      ) : null}

      {trip && hasChat ? (
        <View style={styles.chatBlock}>
          <SmallButton
            label="New announcement"
            primary
            onPress={() =>
              navigation.navigate('Chat', {
                tripId,
                title: trip.title,
                announce: true,
              })
            }
          />
          <Text style={typography.caption}>
            Announcements reach riders who have paid. To reach someone who
            hasn't paid yet, message them from their card.
          </Text>
        </View>
      ) : null}

      <SegmentedTabs
        tabs={[
          { value: 'requests', label: `Requests (${groups.waiting.length})` },
          { value: 'riders', label: `Riders (${riders.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {respond.error ? (
        <Text style={styles.error}>{respond.error.message}</Text>
      ) : null}
      {autoApprove.error ? (
        <Text style={styles.error}>{autoApprove.error.message}</Text>
      ) : null}
      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}

      {tab === 'requests' ? (
        <View style={styles.section}>
          {trip ? (
            <SwitchRow
              label="Approve automatically"
              note="New riders get a seat straight away while seats are left."
              value={trip.auto_approve}
              disabled={autoApprove.isLoading}
              onChange={value => setAutoApprove({ tripId, autoApprove: value })}
            />
          ) : null}
          {!isLoading && !groups.waiting.length ? (
            <Text style={[typography.caption, styles.empty]}>
              No pending requests. New ones will show up here.
            </Text>
          ) : null}
          {groups.waiting.map(r => (
            <RequestCard
              key={r.id}
              request={r}
              minCc={trip?.min_cc ?? null}
              actions={ACTIONS.waiting.filter(a =>
                full ? a.decision !== 'approved' : a.decision !== 'waitlisted',
              )}
              onAction={a => act(r, a)}
              onMessage={() => message(r)}
              busy={respond.isLoading}
              note={full ? 'The trip is full. Waitlist or decline.' : null}
            />
          ))}
          {groups.waiting.length ? (
            <Text style={typography.caption}>
              Approved riders can then pay to confirm their seat.
            </Text>
          ) : null}
          {groups.waitlisted.length ? (
            <Text style={styles.subhead}>
              Waitlist ({groups.waitlisted.length})
            </Text>
          ) : null}
          {groups.waitlisted.map(r => (
            <RequestCard
              key={r.id}
              request={r}
              minCc={trip?.min_cc ?? null}
              actions={ACTIONS.waitlisted.filter(
                a => !(full && a.decision === 'approved'),
              )}
              onAction={a => act(r, a)}
              onMessage={() => message(r)}
              busy={respond.isLoading}
            />
          ))}
        </View>
      ) : (
        <View style={styles.section}>
          {!isLoading && !riders.length ? (
            <Text style={[typography.caption, styles.empty]}>
              No riders yet. Approved and paid riders show up here.
            </Text>
          ) : null}
          {riders.map(r => (
            <RequestCard
              key={r.id}
              request={r}
              minCc={trip?.min_cc ?? null}
              actions={r.status === 'approved' ? ACTIONS.approved : []}
              onAction={a => act(r, a)}
              onMessage={() => message(r)}
              busy={respond.isLoading}
              badge={
                r.status === 'paid'
                  ? { label: 'Paid', tone: 'live' }
                  : { label: 'Awaiting payment', tone: 'accent' }
              }
            />
          ))}
          {groups.closed.length ? (
            <Text style={styles.subhead}>
              Declined or cancelled ({groups.closed.length})
            </Text>
          ) : null}
          {groups.closed.map(r => (
            <RequestCard
              key={r.id}
              request={r}
              minCc={null}
              actions={[]}
              onAction={() => {}}
              busy={false}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const STATUS_LABEL: Record<TripStatus, string> = {
  draft: 'Draft',
  published: 'Live',
  full: 'Bookings closed',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** Whole days from today until the trip starts (0 once it has started). */
export function daysToGo(startDate: string, now: Date): number {
  const start = Date.UTC(
    +startDate.slice(0, 4),
    +startDate.slice(5, 7) - 1,
    +startDate.slice(8, 10),
  );
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((start - today) / 86_400_000));
}

/** ₹3.2L / ₹45K style amounts for the stat tiles. */
export function formatCompactRupees(paise: number): string {
  const r = paise / 100;
  if (r >= 100_000) {
    return `₹${(r / 100_000).toFixed(1).replace(/\.0$/, '')}L`;
  }
  if (r >= 1000) {
    return `₹${(r / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `₹${Math.round(r)}`;
}

type StatusAction = { status: TripStatus; label: string; primary?: boolean };

/** Which status changes the organiser can make from the trip screen. */
export function statusActions(
  status: TripStatus,
  verified: boolean,
  paidCount: number,
): StatusAction[] {
  switch (status) {
    case 'draft':
      return verified
        ? [{ status: 'published', label: 'Publish trip', primary: true }]
        : [];
    case 'published':
      return paidCount === 0 ? [{ status: 'draft', label: 'Unpublish' }] : [];
    default:
      return [];
  }
}

function SmallButton({
  label,
  onPress,
  primary,
  disabled,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.small,
        primary && styles.actionPrimary,
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <Text style={[styles.actionLabel, primary && styles.actionLabelPrimary]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={typography.label}>{label}</Text>
    </View>
  );
}

type CardProps = {
  request: TripRequest;
  minCc: number | null;
  actions: Action[];
  onAction: (action: Action) => void;
  busy: boolean;
  note?: string | null;
  badge?: { label: string; tone: 'live' | 'accent' };
  /** Opens a private chat with the rider. */
  onMessage?: () => void;
};

export function RequestCard({
  request,
  minCc,
  actions,
  onAction,
  busy,
  note,
  badge,
  onMessage,
}: CardProps) {
  const rider = request.rider;
  const name = rider?.name ?? 'Rider';
  const bike = [rider?.bike_make, rider?.bike_model].filter(Boolean).join(' ');
  const cc = rider?.bike_cc;
  const underCc = !!minCc && (!cc || cc < minCc);
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardInfo}>
          <View style={styles.riderRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(name)}</Text>
            </View>
            <View style={styles.riderText}>
              <Text style={typography.bodyStrong}>{name}</Text>
              <Text style={typography.caption}>
                {[rider?.city, `asked ${timeAgo(request.requested_at)}`]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          </View>
          {badge ? (
            <View style={styles.badgeRow}>
              <Badge label={badge.label} tone={badge.tone} />
            </View>
          ) : null}
          <Text style={styles.bike}>
            {bike || 'No bike added'}
            {cc ? ` · ${cc} cc` : ''}
          </Text>
          {underCc ? (
            <Text style={styles.warning}>
              Below this trip's minimum of {minCc} cc
            </Text>
          ) : null}
          {request.status === 'paid' && rider?.phone ? (
            <Text style={typography.caption}>Phone: {rider.phone}</Text>
          ) : null}
          {request.status === 'paid' && rider?.emergency_contact_phone ? (
            <Text style={typography.caption}>
              Emergency: {rider.emergency_contact_name ?? 'Contact'} ·{' '}
              {rider.emergency_contact_phone}
            </Text>
          ) : null}
        </View>
        {onMessage ? (
          <ChatIconButton
            label={`Message ${name}`}
            onPress={onMessage}
            size={52}
          />
        ) : null}
      </View>
      {note ? <Text style={typography.caption}>{note}</Text> : null}
      {actions.length ? (
        <View style={styles.actions}>
          {actions.map(a => (
            <Pressable
              key={a.decision}
              accessibilityRole="button"
              accessibilityLabel={`${a.label} ${name}`}
              disabled={busy}
              onPress={() => onAction(a)}
              style={({ pressed }) => [
                styles.action,
                a.kind === 'primary' && styles.actionPrimary,
                (pressed || busy) && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.actionLabel,
                  a.kind === 'primary' && styles.actionLabelPrimary,
                  a.kind === 'danger' && styles.actionLabelDanger,
                ]}
              >
                {a.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chatBlock: { gap: spacing.sm },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, gap: 18 },
  flex: { flex: 1 },
  header: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: 12,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statsRow: { flexDirection: 'row', gap: spacing.sm },
  empty: { textAlign: 'center', paddingVertical: spacing.lg },
  subhead: { ...typography.heading, fontSize: 16, marginTop: spacing.sm },
  small: {
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  stat: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: 10,
    gap: 2,
  },
  statValue: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
    color: colors.text,
  },
  error: { color: colors.danger, fontFamily: fonts.regular, fontSize: 13 },
  section: { gap: 10 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardInfo: { flex: 1, gap: 8 },
  badgeRow: { flexDirection: 'row' },
  riderRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.headingBold,
    fontSize: 16,
    color: colors.primaryDark,
  },
  riderText: { flex: 1, gap: 2 },
  bike: { fontFamily: fonts.medium, fontSize: 14, color: colors.textBody },
  warning: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
  action: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  actionPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  actionLabel: { fontSize: 14, fontFamily: fonts.semibold, color: colors.text },
  actionLabelPrimary: { color: colors.primaryText },
  actionLabelDanger: { color: colors.danger },
  pressed: { opacity: 0.7 },
});
