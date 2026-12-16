const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatPrice(paise: number): string {
  return rupees.format(paise / 100);
}

const shortDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
});

export function formatDateRange(start: string, end: string): string {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  const days = Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1;
  const range =
    start === end
      ? shortDate.format(s)
      : `${shortDate.format(s)} – ${shortDate.format(e)}`;
  return `${range} · ${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Turns a 10-digit Indian mobile number into E.164 (+91XXXXXXXXXX), or null. */
export function toIndianE164(input: string): string | null {
  const digits = input.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}
