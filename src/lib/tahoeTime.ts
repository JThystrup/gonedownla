import { format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

export const TAHOE_TZ = "America/Los_Angeles";

const DAY_KEY = "yyyy-MM-dd"; // 2026-12-07
const SHORT_DAY = "EEE, MMM d"; // Mon, Dec 7
const MONTH_DAY = "MMM d"; // Dec 7
const FULL_DATE = "MMM d, yyyy"; // Dec 7, 2026
const LONG_DAY = "EEEE, MMM d"; // Monday, Dec 7
const CLOCK = "h:mm a"; // 9:05 AM
const DATE_TIME = "MMM d, h:mm a"; // Dec 7, 9:05 AM

export function formatTahoe(date: Date | string, fmt: string) {
  return formatInTimeZone(new Date(date), TAHOE_TZ, fmt);
}

// Calendar days (a Date standing for a whole day, such as one built from a
// day key). These format the date as is, with no time zone shift.
export function formatDayKey(date: Date) {
  return format(date, DAY_KEY);
}

export function formatShortDay(date: Date) {
  return format(date, SHORT_DAY);
}

export function formatMonthDay(date: Date) {
  return format(date, MONTH_DAY);
}

// Timestamps, shown as the date it was in Tahoe at that moment
export function tahoeDayKey(date: Date | string) {
  return formatTahoe(date, DAY_KEY);
}

export function formatTahoeFullDate(date: Date | string) {
  return formatTahoe(date, FULL_DATE);
}

export function formatTahoeMonthDay(date: Date | string) {
  return formatTahoe(date, MONTH_DAY);
}

export function formatTahoeLongDay(date: Date | string) {
  return formatTahoe(date, LONG_DAY);
}

export function formatTahoeClock(date: Date | string) {
  return formatTahoe(date, CLOCK);
}

export function formatTahoeDateTime(date: Date | string) {
  return formatTahoe(date, DATE_TIME);
}

// Minutes since local midnight in Tahoe
export function tahoeMinutes(date: Date | string) {
  const [h, m] = formatTahoe(date, "H:m").split(":").map(Number);
  return h * 60 + m;
}

// 545 -> "9:05 AM" (wraps past midnight)
export function minutesToClock(minutes: number) {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = Math.round(minutes % 60);
  const h = h24 % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
}

// "8:45 AM" -> 525
export function clockToMinutes(value: string) {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (!match) return null;
  let h = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") h += 12;
  return h * 60 + Number(match[2]);
}

// Whole-number percentage. Only a perfect record shows 100% and only none at
// all shows 0%, so 199 of 200 reads 99%, not a rounded-up 100%.
export function percent(numerator: number, denominator: number): number | null {
  if (!denominator) return null;
  const rounded = Math.round((numerator / denominator) * 100);
  if (rounded === 100 && numerator < denominator) return 99;
  if (rounded === 0 && numerator > 0) return 1;
  return rounded;
}

// The year the current season started in: 2025 for the 2025–26 season
export function seasonStartYear(now: Date): number {
  const year = Number(formatTahoe(now, "yyyy"));
  const month = Number(formatTahoe(now, "M"));
  return month >= 11 ? year : year - 1;
}

// Season = Nov 1 onward (a rough stand-in for opening day). Outside Nov–Jun
// this returns the start of the season that just ended.
export function seasonStart(now: Date): Date {
  const startYear = seasonStartYear(now);
  // Midnight Nov 1 is always still daylight time (UTC-7) in Tahoe
  return new Date(`${startYear}-11-01T00:00:00-07:00`);
}
