const BASE_TO_BASE_ID = 849;
const MOUNTAIN_AREA_ID = 209;
const STATUS_URL = "https://mtnpowder.com/feed?resortId=61";

// Only the fields we use. The feed has more, and leaves some of these out
// for some lifts, so the ones it has been seen to skip are optional.
export interface ResponseData {
  MountainAreas: MountainArea[];
}

export interface MountainArea {
  Id: number;
  Name?: string;
  Lifts?: LiftStatus[];
}

type Weekday =
  | "Sunday"
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday";

export interface LiftStatus {
  Id: number;
  Name?: string;
  MountainAreaName?: string;
  StatusId: number;
  // Status is sentence case
  Status: string;
  // StatusEnglish is snake_case
  StatusEnglish: string;
  FirstTracks: string;
  UpdateDate: string;
  LiftType?: string;
  LiftIcon: string;
  Hours: Record<Weekday, { Open: string; Close: string }>;
  NightHours: string;
  WaitTime?: string | number | null;
  WaitTimeString: string;
  WaitTimeStatus: string;
}

export async function fetchFeed(): Promise<ResponseData> {
  const response = await fetch(STATUS_URL, { cache: "no-store" });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch status: ${response.status} ${response.statusText}`,
    );
  }

  return await response.json();
}

// Every lift in the feed, with the mountain area it belongs to
export function getAllLifts(
  data: ResponseData,
): { area: MountainArea; lift: LiftStatus }[] {
  return (data.MountainAreas ?? []).flatMap((area) =>
    (area.Lifts ?? []).map((lift) => ({ area, lift })),
  );
}

// The Base to Base gondola in a feed response, or undefined if it's missing
export function findGondola(data: ResponseData): LiftStatus | undefined {
  const area = data.MountainAreas.find(
    (mountainArea) => mountainArea.Id === MOUNTAIN_AREA_ID,
  );
  if (!area) throw new Error("mountain area not found");

  return area.Lifts?.find((lift) => lift.Id === BASE_TO_BASE_ID);
}

export async function getStatus() {
  return findGondola(await fetchFeed());
}

export type CurrentStatusResult =
  { ok: true; lift: LiftStatus } | { ok: false; error: string };

// Never throws, so the page can still render history when the feed is down
export async function getStatusSafe(): Promise<CurrentStatusResult> {
  try {
    const lift = await getStatus();
    if (!lift) return { ok: false, error: "Base to Base not found in feed" };
    return { ok: true, lift };
  } catch (error) {
    console.error("Failed to get current status", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
