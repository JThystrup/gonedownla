import {
  fetchFeed,
  findGondola,
  getAllLifts,
  type LiftStatus,
  type ResponseData,
} from "@/lib/getStatus";
import {
  getPlannedHours,
  isWithinOperatingHours,
  type PlannedHours,
} from "@/lib/operatingHours";
import { insertLiftStatuses, insertStatus } from "@/db/query";
import type { InsertLiftStatus } from "@/db/schema";

function isAuthorized(req: Request) {
  if (process.env.NODE_ENV === "development") return true;

  // Without a secret set, "Bearer undefined" would otherwise get in
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  return req.headers.get("authorization") === `Bearer ${secret}`;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const now = new Date();
    const feed = await fetchFeed();

    // Every lift goes to its own table. This never throws, so a failure
    // there can't stop the gondola's poll from counting, and the gondola
    // missing from the feed doesn't stop the other lifts being recorded.
    const allLifts = await recordAllLifts(feed, now);

    const gondola = findGondola(feed);
    if (!gondola) {
      return Response.json(
        { error: "Base to Base not found in feed", allLifts },
        { status: 502 },
      );
    }

    const insertedStatus = await insertStatus(
      gondola.StatusEnglish,
      isWithinOperatingHours(now, gondola),
    );

    return Response.json({ ...insertedStatus, allLifts });
  } catch (error) {
    console.error("Poll failed", error);
    return Response.json({ error: errorMessage(error) }, { status: 500 });
  }
}

// Unknown (null) when the feed has no usable hours for this lift today,
// rather than borrowing the gondola's default hours
function liftWithinHours(now: Date, lift: LiftStatus, planned: PlannedHours) {
  if (planned.closedForSeason) return false;
  if (!planned.fromFeed) return null;
  return isWithinOperatingHours(now, lift);
}

function liftRow(
  now: Date,
  area: ResponseData["MountainAreas"][number],
  lift: LiftStatus,
): InsertLiftStatus {
  const planned = getPlannedHours(now, lift);
  const hasWaitTime = lift.WaitTime != null && lift.WaitTime !== "";
  return {
    lift_id: lift.Id,
    lift_name: lift.Name ?? String(lift.Id),
    mountain_area_id: area.Id ?? null,
    mountain_area_name: area.Name ?? lift.MountainAreaName ?? null,
    lift_type: lift.LiftType || null,
    status: lift.StatusEnglish,
    within_hours: liftWithinHours(now, lift, planned),
    planned_open: planned.fromFeed ? planned.open : null,
    planned_close: planned.fromFeed ? planned.close : null,
    wait_time: hasWaitTime ? String(lift.WaitTime) : null,
    created_at: now,
  };
}

async function recordAllLifts(feed: ResponseData, now: Date) {
  try {
    const rows = getAllLifts(feed)
      .filter(({ lift }) => lift?.Id != null && lift.StatusEnglish)
      .map(({ area, lift }) => liftRow(now, area, lift));
    return { inserted: await insertLiftStatuses(rows) };
  } catch (error) {
    console.error("Failed to record all lifts", error);
    return { error: errorMessage(error) };
  }
}
