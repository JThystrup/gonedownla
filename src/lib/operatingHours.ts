import type { LiftStatus } from "@/lib/getStatus";
import { clockToMinutes, formatTahoe, tahoeMinutes } from "@/lib/tahoeTime";

// Used when the feed's hours for today are missing or can't be parsed
const DEFAULT_OPEN = "8:45 AM";
const DEFAULT_CLOSE = "4:00 PM";

type Day = keyof LiftStatus["Hours"];

export interface PlannedHours {
  /** e.g. "8:45 AM" */
  open: string;
  /** e.g. "4:00 PM" */
  close: string;
  /** Minutes after Tahoe midnight */
  openMinutes: number;
  closeMinutes: number;
  /** false when the feed's hours were missing/unusable and defaults were used */
  fromFeed: boolean;
  closedForSeason: boolean;
}

function tahoeWeekday(now: Date) {
  return formatTahoe(now, "EEEE") as Day;
}

// The lift's planned hours for the Tahoe calendar day containing `now`
export function getPlannedHours(
  now: Date,
  status?: Pick<LiftStatus, "Hours" | "StatusEnglish"> | null,
): PlannedHours {
  const hours = status?.Hours?.[tahoeWeekday(now)];
  const closedForSeason = status?.StatusEnglish === "closed_for_season";

  const open = hours?.Open?.trim() ?? "";
  const close = hours?.Close?.trim() ?? "";
  const openMinutes = clockToMinutes(open);
  const closeMinutes = clockToMinutes(close);

  if (
    openMinutes === null ||
    closeMinutes === null ||
    closeMinutes <= openMinutes
  ) {
    return {
      open: DEFAULT_OPEN,
      close: DEFAULT_CLOSE,
      openMinutes: clockToMinutes(DEFAULT_OPEN)!,
      closeMinutes: clockToMinutes(DEFAULT_CLOSE)!,
      fromFeed: false,
      closedForSeason,
    };
  }

  return {
    open,
    close,
    openMinutes,
    closeMinutes,
    fromFeed: true,
    closedForSeason,
  };
}

// From the planned opening minute up to (not including) the closing minute
export function isWithinOperatingHours(
  now: Date,
  status: Pick<LiftStatus, "Hours" | "StatusEnglish">,
): boolean {
  const planned = getPlannedHours(now, status);
  if (planned.closedForSeason) return false;

  if (!planned.fromFeed) {
    const day = tahoeWeekday(now);
    console.warn("Unusable operating hours from feed, using default", {
      day,
      hours: status.Hours?.[day],
    });
  }

  const nowMinutes = tahoeMinutes(now);
  return nowMinutes >= planned.openMinutes && nowMinutes < planned.closeMinutes;
}
