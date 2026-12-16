import type { Registration } from '@/lib/database.types';

export type BookingState = {
  label: string;
  /** Shown under the price bar when there's something to explain. */
  note: string | null;
  canRequest: boolean;
};

/** What the trip page's main button says, from the rider's registration. */
export function bookingState(
  registration: Pick<Registration, 'status'> | null | undefined,
  seatsLeft: number,
  isOrganiser: boolean,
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
    case 'approved':
      return {
        label: 'Approved',
        note: 'Payment opens here soon. Your seat is held for you.',
        canRequest: false,
      };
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
