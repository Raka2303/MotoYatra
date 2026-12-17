import type { RegistrationStatus } from '@/lib/database.types';
import { colors } from '@/theme';

/** The status pill on a rider's trip: label and colours. */
export const BADGE: Record<
  RegistrationStatus,
  { label: string; bg: string; fg: string }
> = {
  paid: { label: 'Paid · Confirmed', bg: '#DDF3EF', fg: colors.verified },
  approved: {
    label: 'Approved · Pay to confirm',
    bg: colors.primaryTint,
    fg: colors.primaryDark,
  },
  requested: {
    label: 'Request sent',
    bg: colors.primaryTint,
    fg: colors.primaryDark,
  },
  waitlisted: { label: 'Waitlisted', bg: colors.divider, fg: colors.textBody },
  rejected: { label: 'Not accepted', bg: colors.divider, fg: colors.textBody },
  cancelled: { label: 'Cancelled', bg: colors.divider, fg: colors.textBody },
  refunded: { label: 'Refunded', bg: colors.divider, fg: colors.textBody },
};

export function startsIn(days: number): string {
  if (days > 1) {
    return `Starts in ${days} days`;
  }
  if (days === 1) {
    return 'Starts tomorrow';
  }
  return days === 0 ? 'Starts today' : 'On the road';
}
