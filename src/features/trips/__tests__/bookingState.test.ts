import { bookingState } from '../bookingState';

it('offers to book when the rider has no registration', () => {
  expect(bookingState(null, 5, false)).toMatchObject({
    label: 'Book a seat',
    canRequest: true,
  });
});

it('still lets a rider ask for a seat on a full trip', () => {
  expect(bookingState(null, 0, false)).toMatchObject({
    label: 'Request a seat',
    canRequest: true,
  });
});

it.each([
  ['requested', 'Request sent'],
  ['approved', 'Approved'],
  ['waitlisted', 'On the waitlist'],
  ['paid', "You're in"],
] as const)('shows %s registrations without a new request', (status, label) => {
  expect(bookingState({ status }, 5, false)).toMatchObject({
    label,
    canRequest: false,
  });
});

it('lets a rider ask again after cancelling', () => {
  expect(bookingState({ status: 'cancelled' }, 5, false).canRequest).toBe(true);
});

it("doesn't let organisers book their own trip", () => {
  expect(bookingState(null, 5, true)).toMatchObject({
    label: 'You organise this trip',
    canRequest: false,
  });
});
