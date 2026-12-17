const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatPrice(paise: number): string {
  return rupees.format(paise / 100);
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "6–14 Jun", "28 Jun – 3 Jul" or "17 Jan" for a one-day ride. */
export function formatTripDates(start: string, end: string): string {
  const s = parseDate(start);
  const e = parseDate(end);
  if (start === end) {
    return `${s.getDate()} ${MONTHS[s.getMonth()]}`;
  }
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
    return `${s.getDate()}–${e.getDate()} ${MONTHS[e.getMonth()]}`;
  }
  return `${s.getDate()} ${MONTHS[s.getMonth()]} – ${e.getDate()} ${
    MONTHS[e.getMonth()]
  }`;
}

export function tripDays(start: string, end: string): number {
  return (
    Math.round(
      (parseDate(end).getTime() - parseDate(start).getTime()) / 86_400_000,
    ) + 1
  );
}

/** "Weekend" for a Saturday–Sunday ride, else "9 days". */
export function formatTripLength(start: string, end: string): string {
  const days = tripDays(start, end);
  if (days === 2 && parseDate(start).getDay() === 6) {
    return 'Weekend';
  }
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Turns a 10-digit Indian mobile number into E.164 (+91XXXXXXXXXX), or null. */
export function toIndianE164(input: string): string | null {
  const digits = input.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function timeAgo(iso: string, now = new Date()): string {
  const minutes = Math.max(
    0,
    Math.round((now.getTime() - new Date(iso).getTime()) / 60_000),
  );
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} h ago`;
  }
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

/** "17 Dec, 4:30 pm" in India time, for payment deadlines and receipts. */
export function formatDateTime(date: Date): string {
  const ist = new Date(date.getTime() + 330 * 60_000);
  const h = ist.getUTCHours();
  const m = String(ist.getUTCMinutes()).padStart(2, '0');
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]}, ${hour12}:${m} ${
    h < 12 ? 'am' : 'pm'
  }`;
}

/** "4:30 pm" in India time. */
export function formatTime(iso: string): string {
  const ist = new Date(new Date(iso).getTime() + 330 * 60_000);
  const h = ist.getUTCHours();
  const m = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

/** India-time calendar day of a timestamp, e.g. "2026-12-17". */
export function istDay(iso: string | Date): string {
  const t = typeof iso === 'string' ? new Date(iso) : iso;
  return new Date(t.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

/** "Today", "Yesterday" or "17 Dec" (India time), for chat day separators. */
export function chatDayLabel(iso: string, now = new Date()): string {
  const day = istDay(iso);
  const today = istDay(now);
  if (day === today) {
    return 'Today';
  }
  if (day === istDay(new Date(now.getTime() - 86_400_000))) {
    return 'Yesterday';
  }
  const [, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}
