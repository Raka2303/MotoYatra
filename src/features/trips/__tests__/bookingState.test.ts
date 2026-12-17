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

it('asks an approved rider to pay while the seat is held', () => {
  const state = bookingState(
    { status: 'approved', payment_due_at: '2027-01-11T10:00:00Z' },
    5,
    false,
    3_850_000,
    new Date('2027-01-10T10:00:00Z'),
  );
  expect(state).toMatchObject({
    label: 'Pay ₹38,500',
    canPay: true,
    canRequest: false,
  });
  expect(state.note).toBe(
    "You're approved. Your seat is held until 11 Jan, 3:30 pm.",
  );
});

it('lets the rider ask again once the payment window has closed', () => {
  expect(
    bookingState(
      { status: 'approved', payment_due_at: '2027-01-11T10:00:00Z' },
      5,
      false,
      3_850_000,
      new Date('2027-01-12T10:00:00Z'),
    ),
  ).toMatchObject({ label: 'Ask again', canRequest: true });
});
