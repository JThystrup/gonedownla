const BASE_TO_BASE_ID = 849;
const MOUNTAIN_AREA_ID = 209;
// const STATUS_URL = "https://vicomap-cdn.resorts-interactive.com/api/maps/1446";
const STATUS_URL = "https://mtnpowder.com/feed?resortId=61";

export interface ResponseData {
  // also has other stuff
  MountainAreas: MountainArea[];
}

export interface MountainArea {
  // also has other stuff
  Id: number;
  Name?: string;
  Lifts: LiftStatus[];
}

export interface LiftStatus {
  Id: number;
  Name: string;
  MountainAreaName: string;
  StatusId: number;
  // Status is sentence case
  Status: String;
  // StatusEnglish is snake_case
  StatusEnglish: string;
  FirstTracks: string;
  UpdateDate: string;
  LiftType: string;
  LiftIcon: string;
  Hours: {
    Sunday: {
      Open: string;
      Close: string;
    };
    Monday: {
      Open: string;
      Close: string;
    };
    Tuesday: {
      Open: string;
      Close: string;
    };
    Wednesday: {
      Open: string;
      Close: string;
    };
    Thursday: {
      Open: string;
      Close: string;
    };
    Friday: {
      Open: string;
      Close: string;
    };
    Saturday: {
      Open: string;
      Close: string;
    };
  };
  NightHours: string;
  WaitTime: string;
  WaitTimeString: string;
  WaitTimeStatus: string;
}

export async function fetchFeed(): Promise<ResponseData> {
  const response = await fetch(STATUS_URL, { cache: "no-store" });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch status: ${response.status} ${response.statusText}`
    );
  }

  return await response.json();
}

// Every lift in the feed, with the mountain area it belongs to
export function getAllLifts(data: ResponseData): { area: MountainArea; lift: LiftStatus }[] {
  return (data.MountainAreas ?? []).flatMap((area) =>
    (area.Lifts ?? []).map((lift) => ({ area, lift }))
  );
}

// Pass `data` to reuse a feed response that was already fetched
export async function getStatus(data?: ResponseData) {
  data ??= await fetchFeed();

  const area = data.MountainAreas.find(
    (mountainArea: MountainArea) => mountainArea.Id === MOUNTAIN_AREA_ID
  );
  if (!area) throw new Error("mountain area not found");

  const baseToBaseStatus = area.Lifts.find(
    (liftStatus: LiftStatus) => liftStatus.Id === BASE_TO_BASE_ID
  );

  return baseToBaseStatus;
}

export type CurrentStatusResult =
  | { ok: true; lift: LiftStatus }
  | { ok: false; error: string };

// Never throws, so the page can still render history when the feed is down
export async function getStatusSafe(): Promise<CurrentStatusResult> {
  try {
    const lift = await getStatus();
    if (!lift) return { ok: false, error: "Base to Base not found in feed" };
    return { ok: true, lift };
  } catch (error) {
    console.error("Failed to get current status", error);
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
