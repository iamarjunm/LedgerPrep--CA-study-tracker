const SHORT_MONTHS = [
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
] as const;

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const MS_PER_DAY = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

function pad2(n: number): string {
  return String(Math.trunc(n)).padStart(2, '0');
}

function getLocalParts(dateStr: string): { year: number; month: number; day: number } {
  const match = DATE_RE.exec(dateStr.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year >= 1970 && year <= 2200 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const check = new Date(year, month - 1, day, 0, 0, 0, 0);
      if (
        check.getFullYear() === year &&
        check.getMonth() === month - 1 &&
        check.getDate() === day
      ) {
        return { year, month, day };
      }
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

/**
 * Formats a Date into local YYYY-MM-DD without UTC conversion bugs.
 */
export function toLocalDateStr(date: Date = new Date()): string {
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return `${safe.getFullYear()}-${pad2(safe.getMonth() + 1)}-${pad2(safe.getDate())}`;
}

/**
 * Parses a local YYYY-MM-DD string into a local-midnight Date object.
 * Falls back to today's local midnight if the input is malformed.
 */
export function parseLocalDate(dateStr: string): Date {
  const { year, month, day } = getLocalParts(dateStr);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

/**
 * Adds a signed integer number of local calendar days to a YYYY-MM-DD string.
 */
export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  const delta = Number.isFinite(days) ? Math.trunc(days) : 0;
  d.setDate(d.getDate() + delta);
  return toLocalDateStr(d);
}

/**
 * Computes exact integer calendar day difference (toStr - fromStr), DST-safe.
 */
export function diffDays(fromStr: string, toStr: string): number {
  const from = getLocalParts(fromStr);
  const to = getLocalParts(toStr);
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

/**
 * Formats a YYYY-MM-DD string into a locale-stable short label like "28 Dec".
 */
export function formatShortDate(dateStr: string): string {
  const { month, day } = getLocalParts(dateStr);
  return `${day} ${SHORT_MONTHS[month - 1]}`;
}

/**
 * Builds deterministic day header labels for timetable groups.
 */
export function formatDayHeader(
  dateStr: string,
  todayStr: string
): { title: string; subtitle: string; isToday: boolean } {
  const d = parseLocalDate(dateStr);
  const weekday = SHORT_WEEKDAYS[d.getDay()];
  const fullShort = `${weekday}, ${formatShortDate(dateStr)}`;
  const offset = diffDays(todayStr, dateStr);

  if (offset === 0) {
    return { title: 'Today', subtitle: fullShort, isToday: true };
  }
  if (offset === 1) {
    return { title: 'Tomorrow', subtitle: fullShort, isToday: false };
  }
  if (offset === -1) {
    return { title: 'Yesterday', subtitle: fullShort, isToday: false };
  }
  if (offset > 1) {
    return { title: fullShort, subtitle: `In ${offset} days`, isToday: false };
  }
  return { title: fullShort, subtitle: `${Math.abs(offset)} days ago`, isToday: false };
}
