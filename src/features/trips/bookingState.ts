import type { Registration } from '@/lib/database.types';
import { formatDateTime, formatPrice } from '@/lib/format';

export type BookingState = {
  label: string;
  /** Shown under the price bar when there's something to explain. */
  note: string | null;
  canRequest: boolean;
  /** Approved and inside the 24-hour window: the button opens payment. */
  canPay?: boolean;
};

/** What the trip page's main button says, from the rider's registration. */
export function bookingState(
  registration:
    | (Pick<Registration, 'status'> &
        Partial<Pick<Registration, 'payment_due_at'>>)
    | null
    | undefined,
  seatsLeft: number,
  isOrganiser: boolean,
  pricePaise = 0,
  now: Date = new Date(),
): BookingState {
  if (isOrganiser) {
    return { label: 'You organise this trip', note: null, canRequest: false };
  }
  switch (registration?.status) {
    case 'requested':
      return {
        label: 'Request sent',
        note: 'The organiser will review your request.',
        canRequest: false,
      };
    case 'approved': {
      const due = registration.payment_due_at
        ? new Date(registration.payment_due_at)
        : null;
      if (due && due <= now) {
        return {
          label: seatsLeft > 0 ? 'Ask again' : 'Request a seat',
          note: 'Your 24 hours to pay ran out, so the seat was released.',
          canRequest: true,
        };
      }
      return {
        label: `Pay ${formatPrice(pricePaise)}`,
        note: due
          ? `You're approved. Your seat is held until ${formatDateTime(due)}.`
          : "You're approved. Pay to confirm your seat.",
        canRequest: false,
        canPay: true,
      };
    }
    case 'waitlisted':
      return {
        label: 'On the waitlist',
        note: "We'll let you know if a seat opens up.",
        canRequest: false,
      };
    case 'paid':
      return { label: "You're in", note: null, canRequest: false };
    case 'refunded':
      return { label: 'Refunded', note: null, canRequest: false };
    default:
      // No registration, or a cancelled / rejected one: the rider can ask again.
      if (seatsLeft <= 0) {
        return {
          label: 'Request a seat',
          note: 'This trip is full right now. The organiser can add you to the waitlist.',
          canRequest: true,
        };
      }
      return {
        label: 'Book a seat',
        note: 'The organiser approves each rider before payment.',
        canRequest: true,
      };
  }
}
