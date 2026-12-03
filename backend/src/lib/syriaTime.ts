// The calendar day in Syria. LOQMA serves Syria only, so "today" and "by midnight" mean the
// Syrian day whatever the time zone of the server.

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Syria has used UTC+3 all year since 2022 (no daylight saving time), so a fixed offset is
 * exact. If that changes, compute the day with Intl and the `Asia/Damascus` zone instead.
 */
const SYRIA_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Whole days since the epoch, counted in Syrian time. */
function syrianDayNumber(now: Date): number {
  return Math.floor((now.getTime() + SYRIA_UTC_OFFSET_MS) / DAY_MS);
}

/** The midnight that started the current day in Syria. */
export function startOfSyrianDay(now: Date): Date {
  return new Date(syrianDayNumber(now) * DAY_MS - SYRIA_UTC_OFFSET_MS);
}

/** The midnight that ends the current day in Syria. */
export function endOfSyrianDay(now: Date): Date {
  return new Date((syrianDayNumber(now) + 1) * DAY_MS - SYRIA_UTC_OFFSET_MS);
}

/** The current date in Syria as `YYYY-MM-DD`. */
export function syrianDate(now: Date): string {
  return new Date(syrianDayNumber(now) * DAY_MS).toISOString().slice(0, 10);
}
