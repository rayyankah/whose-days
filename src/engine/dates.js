// Calendar-day arithmetic on ISO dates (YYYY-MM-DD), in UTC so time zones never shift a day.
// Garment Time & Action calendars are kept in calendar days, so no working-day logic here.

const MS_PER_DAY = 86400000;

export function toDay(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new Error(`Not an ISO date: ${iso}`);
  }
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function toIso(day) {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  return toIso(toDay(iso) + n);
}

export function daysBetween(fromIso, toIsoDate) {
  return toDay(toIsoDate) - toDay(fromIso);
}

export function todayIso(now = new Date()) {
  return now.toISOString().slice(0, 10);
}
