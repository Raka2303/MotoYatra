import React from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/components/Controls';
import { toIsoDate } from '@/components/DateField';
import { Screen } from '@/components/Screen';
import { selectUser } from '@/features/auth/authSlice';
import { formatPrice, formatTripDates } from '@/lib/format';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useAppSelector } from '@/store';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { payoutRows, useMyOrganiser, useOrganisedTrips } from './api';

function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** Money from paid riders, held until 3 days after each trip ends. */
export function PayoutsScreen() {
  const userId = useAppSelector(selectUser)?.id ?? '';
  const { data: organiser } = useMyOrganiser(userId);
  const { data: trips = [], refetch } = useOrganisedTrips(userId);
  const pull = usePullToRefresh(refetch);
  const today = toIsoDate(new Date());
  const commission = organiser?.commission_rate ?? 0.05;
  const rows = payoutRows(trips, commission, today);
  const year = today.slice(0, 4);
  const held = rows
    .filter(r => !r.released)
    .reduce((n, r) => n + r.amountPaise, 0);
  const paidThisYear = rows
    .filter(r => r.released && r.releaseDate.startsWith(year))
    .reduce((n, r) => n + r.amountPaise, 0);
  const next = rows
    .filter(r => !r.released)
    .sort((a, b) => (a.releaseDate < b.releaseDate ? -1 : 1))[0];

  return (
    <Screen
      edges={['top']}
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.onRefresh}
          tintColor={colors.primary}
        />
      }
    >
      <Text style={[typography.title, styles.title]} accessibilityRole="header">
        Payouts
      </Text>

      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Held for upcoming trips</Text>
        <Text style={styles.heroValue}>{formatPrice(held)}</Text>
        <Text style={styles.heroNote}>
          Released to your bank 3 days after each trip ends
        </Text>
      </View>

      <View style={styles.tiles}>
        <View style={styles.tile}>
          <Text style={typography.label}>Paid out this year</Text>
          <Text style={styles.tileValue}>{formatPrice(paidThisYear)}</Text>
        </View>
        <View style={styles.tile}>
          <Text style={typography.label}>Next payout</Text>
          <Text style={styles.tileValue}>
            {next ? shortDate(next.releaseDate) : '–'}
          </Text>
        </View>
      </View>

      <View style={styles.bank}>
        <Text style={typography.bodyStrong}>Bank account</Text>
        <Text style={typography.caption}>
          {organiser?.payout_account_id
            ? 'Linked and verified through Razorpay.'
            : 'Not linked yet. You link your bank account when online payments are switched on.'}
        </Text>
      </View>

      <Text style={[typography.heading, styles.section]}>By trip</Text>
      {!rows.length ? (
        <Text style={[typography.caption, styles.empty]}>
          Payouts appear here once riders pay for your trips.
        </Text>
      ) : null}
      {rows.map(r => (
        <View key={r.tripId} style={styles.row}>
          <View style={styles.flex}>
            <Text style={typography.bodyStrong}>{r.title}</Text>
            <Text style={typography.caption}>
              {formatTripDates(r.startDate, r.endDate)} · {r.riders}{' '}
              {r.riders === 1 ? 'rider' : 'riders'}
            </Text>
          </View>
          <View style={styles.amount}>
            <Text style={typography.bodyStrong}>
              {formatPrice(r.amountPaise)}
            </Text>
            <Badge
              label={r.released ? `Due ${shortDate(r.releaseDate)}` : 'Held'}
              tone={r.released ? 'live' : 'accent'}
            />
          </View>
        </View>
      ))}
      <Text style={[typography.caption, styles.footnote]}>
        Amounts are after MotoYatra's {Math.round(commission * 100)}% fee.
        Refunds for cancelled seats are taken out before payout.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: spacing.md },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: 22,
    padding: 18,
    gap: 4,
    marginBottom: spacing.md,
  },
  heroLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.onDarkMuted,
  },
  heroValue: {
    fontFamily: fonts.headingBold,
    fontSize: 32,
    color: colors.onDark,
  },
  heroNote: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.onDarkFaint,
  },
  tiles: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    gap: 4,
  },
  tileValue: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    color: colors.text,
  },
  bank: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    gap: 4,
  },
  section: { marginTop: spacing.lg, marginBottom: spacing.sm },
  empty: { paddingVertical: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: spacing.sm,
  },
  flex: { flex: 1, gap: 2 },
  amount: { alignItems: 'flex-end', gap: 4 },
  footnote: { marginTop: spacing.sm, marginBottom: spacing.lg },
});
