import { LATE_MINUTES, ON_TIME_MINUTES } from "@/lib/liftStats";
import { minutesToClock } from "@/lib/tahoeTime";
import type { Tone } from "@/lib/statusKinds";

// 75 -> "1 hr 15 min"
export function duration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

// Minutes after the planned opening -> "On time" / "25 min late"
export function lateness(diff: number): { text: string; tone: Tone } {
  if (diff < -ON_TIME_MINUTES)
    return { text: `${duration(-diff)} early`, tone: "good" };
  if (diff <= ON_TIME_MINUTES) return { text: "On time", tone: "good" };
  return {
    text: `${duration(diff)} late`,
    tone: diff <= LATE_MINUTES ? "warning" : "critical",
  };
}

// Minutes after the resort opened -> "With the resort" / "42 min after the
// resort". `short` drops "the resort" for tight spaces: "Same time" / "42 min after".
export function afterResort(diff: number, { short = false } = {}): string {
  const resort = short ? "" : " the resort";
  if (Math.abs(diff) <= ON_TIME_MINUTES)
    return short ? "Same time" : "With the resort";
  if (diff > 0) return `${duration(diff)} after${resort}`;
  return `${duration(-diff)} before${resort}`;
}

// An opening time we only know to within one 5-minute check. Within the
// on-time grace of the planned opening it's shown as the planned time
// ("9:00 AM"); otherwise rounded to 5 minutes and marked approximate ("~9:15 AM").
export function openingTime(opened: number, planned: number | null): string {
  if (planned !== null && Math.abs(opened - planned) <= ON_TIME_MINUTES) {
    return minutesToClock(planned);
  }
  return `~${minutesToClock(Math.round(opened / 5) * 5)}`;
}
