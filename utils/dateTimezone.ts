/**
 * Timezone-aware date helpers for timesheet date and report range.
 * When timezone is omitted or 'UTC', uses local machine time.
 * For other IANA timezones we use a simple offset-based approach so "today" and chosen dates
 * align with the user's calendar in that zone.
 */

/**
 * Parse YYYY-MM-DD and return a Date at noon on that calendar day.
 * Used when saving timesheet entries so the stored date reflects the chosen day.
 * @param dateStr YYYY-MM-DD
 * @param timezone IANA timezone (e.g. America/Los_Angeles) or undefined/empty for local
 */
export function dateAtNoonInTimezone(dateStr: string, timezone?: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!timezone || timezone === 'UTC') {
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }
  const startOfDay = startOfDayInTimezone(year, month, day, timezone);
  const noon = startOfDay + 12 * 60 * 60 * 1000;
  return new Date(noon);
}

/**
 * Parse YYYY-MM-DD start/end into start-of-day and end-of-day in the given timezone (or local).
 * Used for report filters so "up to today" includes the full day.
 */
export function dateRangeFromStrings(
  startDate: string,
  endDate: string,
  timezone?: string
): { start: Date; end: Date } {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (!timezone || timezone === 'UTC') {
    return {
      start: new Date(sy, sm - 1, sd, 0, 0, 0, 0),
      end: new Date(ey, em - 1, ed, 23, 59, 59, 999)
    };
  }
  const startMs = startOfDayInTimezone(sy, sm, sd, timezone);
  const endMs = endOfDayInTimezone(ey, em, ed, timezone);
  return { start: new Date(startMs), end: new Date(endMs) };
}

/**
 * Get UTC ms for start of day (00:00:00.000) on the given calendar day in IANA timezone.
 * At noon UTC on that day we read the time-in-zone; start of day = noon UTC minus that time-of-day.
 */
function startOfDayInTimezone(year: number, month: number, day: number, ianaTimezone: string): number {
  const utcNoon = Date.UTC(year, month - 1, day, 12, 0, 0, 0);
  const timeOfDayMs = getTimeOfDayMsInZone(ianaTimezone, utcNoon);
  return utcNoon - timeOfDayMs;
}

/**
 * Get UTC ms for end of day (23:59:59.999) on the given calendar day in IANA timezone.
 */
function endOfDayInTimezone(year: number, month: number, day: number, ianaTimezone: string): number {
  const utcNoon = Date.UTC(year, month - 1, day, 12, 0, 0, 0);
  const timeOfDayMs = getTimeOfDayMsInZone(ianaTimezone, utcNoon);
  const startOfDay = utcNoon - timeOfDayMs;
  return startOfDay + 24 * 60 * 60 * 1000 - 1;
}

/**
 * Get the time-of-day in the given IANA timezone at the given UTC timestamp, in ms from midnight.
 */
function getTimeOfDayMsInZone(ianaTimezone: string, utcMs: number): number {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ianaTimezone,
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false
  });
  const parts = formatter.formatToParts(new Date(utcMs));
  const get = (type: string) => parseInt(parts.find(p => p.type === type)?.value ?? '0', 10);
  const h = get('hour');
  const m = get('minute');
  const s = get('second');
  return (h * 3600 + m * 60 + s) * 1000;
}
