import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { selectUser } from '@/features/auth/authSlice';
import { useTrip } from '@/features/trips/tripDetailsApi';
import { initials, timeAgo } from '@/lib/format';
import type { SignedInStackParamList } from '@/navigation/types';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import {
  groupRequests,
  useRespondToRequest,
  useSetAutoApprove,
  useTripRequests,
  type Decision,
  type TripRequest,
} from './api';

type Props = NativeStackScreenProps<SignedInStackParamList, 'TripRequests'>;

type Action = {
  decision: Decision;
  label: string;
  kind: 'primary' | 'secondary' | 'danger';
};

const ACTIONS: Record<'waiting' | 'approved' | 'waitlisted', Action[]> = {
  waiting: [
    { decision: 'approved', label: 'Approve', kind: 'primary' },
    { decision: 'waitlisted', label: 'Waitlist', kind: 'secondary' },
    { decision: 'rejected', label: 'Decline', kind: 'danger' },
  ],
  approved: [
    { decision: 'waitlisted', label: 'Move to waitlist', kind: 'secondary' },
  ],
  waitlisted: [
    { decision: 'approved', label: 'Approve', kind: 'primary' },
    { decision: 'rejected', label: 'Decline', kind: 'danger' },
  ],
};

export function TripRequestsScreen({ route }: Props) {
  const { tripId } = route.params;
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: trip } = useTrip(tripId);
  const {
    data: requests = [],
    isLoading,
    refetch,
    isRefetching,
  } = useTripRequests(tripId);
  const respond = useRespondToRequest(tripId, userId);
  const setAutoApprove = useSetAutoApprove(tripId, userId);
  const groups = groupRequests(requests);
  const full = !!trip && trip.seats_left <= 0;

  const act = (request: TripRequest, action: Action) =>
    respond.mutate({ registrationId: request.id, decision: action.decision });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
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
      {trip ? (
        <View style={styles.summary}>
          <View style={styles.summaryRow}>
            <Stat
              value={`${trip.seats - trip.seats_left} / ${trip.seats}`}
              label="Seats filled"
            />
            <Stat value={String(groups.paid.length)} label="Paid" />
            <Stat value={String(groups.waiting.length)} label="Waiting" />
          </View>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={typography.bodyStrong}>Approve automatically</Text>
              <Text style={typography.caption}>
                New riders get a seat straight away while seats are left.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Approve riders automatically"
              value={trip.auto_approve}
              onValueChange={value => setAutoApprove.mutate(value)}
              disabled={setAutoApprove.isPending}
              trackColor={{ true: colors.primary, false: colors.borderStrong }}
              thumbColor={colors.surface}
            />
          </View>
        </View>
      ) : null}

      {respond.error ? (
        <Text style={styles.error}>{respond.error.message}</Text>
      ) : null}
      {setAutoApprove.error ? (
        <Text style={styles.error}>{setAutoApprove.error.message}</Text>
      ) : null}

      {isLoading ? <ActivityIndicator color={colors.primary} /> : null}

      <Section
        title="Waiting for you"
        items={groups.waiting}
        empty="No new requests."
      >
        {r => (
          <RequestCard
            key={r.id}
            request={r}
            minCc={trip?.min_cc ?? null}
            actions={ACTIONS.waiting.filter(
              a => !(full && a.decision === 'approved'),
            )}
            onAction={a => act(r, a)}
            busy={respond.isPending}
            note={full ? 'The trip is full. Waitlist or decline.' : null}
          />
        )}
      </Section>
      <Section title="Approved, waiting for payment" items={groups.approved}>
        {r => (
          <RequestCard
            key={r.id}
            request={r}
            minCc={trip?.min_cc ?? null}
            actions={ACTIONS.approved}
            onAction={a => act(r, a)}
            busy={respond.isPending}
          />
        )}
      </Section>
      <Section title="Paid and confirmed" items={groups.paid}>
        {r => (
          <RequestCard
            key={r.id}
            request={r}
            minCc={trip?.min_cc ?? null}
            actions={[]}
            onAction={() => {}}
            busy={false}
          />
        )}
      </Section>
      <Section title="Waitlist" items={groups.waitlisted}>
        {r => (
          <RequestCard
            key={r.id}
            request={r}
            minCc={trip?.min_cc ?? null}
            actions={ACTIONS.waitlisted.filter(
              a => !(full && a.decision === 'approved'),
            )}
            onAction={a => act(r, a)}
            busy={respond.isPending}
          />
        )}
      </Section>
      <Section title="Declined or cancelled" items={groups.closed}>
        {r => (
          <RequestCard
            key={r.id}
            request={r}
            minCc={trip?.min_cc ?? null}
            actions={[]}
            onAction={() => {}}
            busy={false}
          />
        )}
      </Section>
    </ScrollView>
  );
}

function Section({
  title,
  items,
  empty,
  children,
}: {
  title: string;
  items: TripRequest[];
  empty?: string;
  children: (r: TripRequest) => React.ReactNode;
}) {
  if (!items.length && !empty) {
    return null;
  }
  return (
    <View style={styles.section}>
      <Text style={typography.heading}>
        {title} {items.length ? `(${items.length})` : ''}
      </Text>
      {items.length ? (
        items.map(children)
      ) : (
        <Text style={typography.caption}>{empty}</Text>
      )}
    </View>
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
};

export function RequestCard({
  request,
  minCc,
  actions,
  onAction,
  busy,
  note,
}: CardProps) {
  const rider = request.rider;
  const name = rider?.name ?? 'Rider';
  const bike = [rider?.bike_make, rider?.bike_model].filter(Boolean).join(' ');
  const cc = rider?.bike_cc;
  const underCc = !!minCc && (!cc || cc < minCc);
  return (
    <View style={styles.card}>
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
        <Text style={typography.caption}>{rider.phone}</Text>
      ) : null}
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
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, gap: 18 },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: spacing.md,
  },
  summaryRow: { flexDirection: 'row', gap: spacing.sm },
  stat: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: 12,
    gap: 2,
  },
  statValue: {
    fontFamily: fonts.headingBold,
    fontSize: 18,
    color: colors.text,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchText: { flex: 1, gap: 2 },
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
