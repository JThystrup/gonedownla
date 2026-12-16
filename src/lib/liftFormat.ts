import { ON_TIME_MINUTES } from "@/lib/liftStats";

export type Tone = "good" | "warning" | "critical" | "neutral";

// 545 -> "9:05 AM"
export function clock(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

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
    tone: diff <= 30 ? "warning" : "critical",
  };
}

// Minutes after the resort opened -> "With the resort" / "42 min after the resort"
export function afterResort(diff: number): string {
  if (Math.abs(diff) <= ON_TIME_MINUTES) return "With the resort";
  return diff > 0
    ? `${duration(diff)} after the resort`
    : `${duration(-diff)} before the resort`;
}
