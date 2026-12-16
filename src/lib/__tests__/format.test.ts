import {
  formatPrice,
  formatTripDates,
  formatTripLength,
  initials,
  toIndianE164,
} from '../format';

describe('toIndianE164', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['98765 43210', '+919876543210'],
    ['+91 98765-43210', '+919876543210'],
    ['09876543210', '+919876543210'],
  ])('normalises %s', (input, expected) => {
    expect(toIndianE164(input)).toBe(expected);
  });

  it.each(['12345', '5876543210', '98765432101', ''])('rejects %s', input => {
    expect(toIndianE164(input)).toBeNull();
  });
});

describe('formatPrice', () => {
  it('formats paise as rupees', () => {
    expect(formatPrice(2500000)).toBe('₹25,000');
  });
});

describe('formatTripDates', () => {
  it('shortens a range within one month', () => {
    expect(formatTripDates('2027-06-06', '2027-06-14')).toBe('6–14 Jun');
  });
  it('shows both months when the ride crosses one', () => {
    expect(formatTripDates('2027-06-28', '2027-07-03')).toBe('28 Jun – 3 Jul');
  });
  it('handles a one-day ride', () => {
    expect(formatTripDates('2027-06-10', '2027-06-10')).toBe('10 Jun');
  });
});

describe('formatTripLength', () => {
  it('calls a Saturday–Sunday ride a weekend', () => {
    expect(formatTripLength('2027-01-16', '2027-01-17')).toBe('Weekend');
  });
  it('counts days otherwise', () => {
    expect(formatTripLength('2027-06-06', '2027-06-14')).toBe('9 days');
    expect(formatTripLength('2027-06-10', '2027-06-10')).toBe('1 day');
  });
});

describe('initials', () => {
  it('takes the first letters of up to two names', () => {
    expect(initials('Arjun Mehta')).toBe('AM');
    expect(initials('rakesh')).toBe('R');
  });
});
