/** Date and time formatting helpers for email templates. */

/** Full English weekday names indexed by `Date.getDay()`. */
const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** Full English month names indexed by zero-based month number. */
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** `YYYY-MM-DD` from a date input, without timezone shifts. */
export function formatEmailDate(value: unknown): string {
  const raw = String(value ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return raw;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return raw;
  }

  return `${WEEKDAYS[date.getDay()]}, ${MONTHS[month]} ${day}, ${year}`;
}

/** `HH:MM` from a time input, written as 9:30 a.m. / 2:00 p.m. */
export function formatEmailTime(value: unknown): string {
  const raw = String(value ?? '').trim();
  const match = /^(\d{1,2}):(\d{2})/.exec(raw);
  if (!match) return raw;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return raw;

  const suffix = hours >= 12 ? 'p.m.' : 'a.m.';
  const display = hours % 12 || 12;
  return `${display}:${String(minutes).padStart(2, '0')} ${suffix}`;
}
