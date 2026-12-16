import { formatDateRange, formatPrice, toIndianE164 } from '../format';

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

describe('formatDateRange', () => {
  it('shows the range and day count', () => {
    expect(formatDateRange('2027-06-10', '2027-06-18')).toBe(
      '10 Jun – 18 Jun · 9 days',
    );
  });
  it('handles a one-day ride', () => {
    expect(formatDateRange('2027-06-10', '2027-06-10')).toBe('10 Jun · 1 day');
  });
});
