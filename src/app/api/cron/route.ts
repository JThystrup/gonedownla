import { revalidatePath } from "next/cache";

import { fetchFeed, getAllLifts, getStatus, type ResponseData } from "@/lib/getStatus";
import { getPlannedHours, isWithinOperatingHours } from "@/lib/operatingHours";
import { insertLiftStatuses, insertStatus } from "@/db/query";

function isAuthorized(req: Request) {
  if (process.env.NODE_ENV === "development") return true;

  const authHeader =
    req.headers.get("Authorization") || req.headers.get("authorization");

  return authHeader === `Bearer ${process.env.CRON_SECRET}`;
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const now = new Date();
    const feed = await fetchFeed();
    const status = await getStatus(feed);

    if (!status) return Response.error();

    const within_hours = isWithinOperatingHours(now, status);

    const insertedStatus = await insertStatus(
      status.StatusEnglish,
      within_hours
    );

    // Every lift goes to its own table. A failure here is logged but never
    // stops the gondola's poll above from counting.
    const allLifts = await recordAllLifts(feed, now);

    revalidatePath("/");

    return Response.json({ ...insertedStatus, allLifts });
  } catch (error) {
    return Response.json({ error }, { status: 500 });
  }
}

async function recordAllLifts(feed: ResponseData, now: Date) {
  try {
    const rows = getAllLifts(feed)
      .filter(({ lift }) => lift?.Id != null && lift.StatusEnglish)
      .map(({ area, lift }) => {
        const planned = getPlannedHours(now, lift);
        return {
          lift_id: lift.Id,
          lift_name: lift.Name ?? String(lift.Id),
          mountain_area_id: area.Id ?? null,
          mountain_area_name: area.Name ?? lift.MountainAreaName ?? null,
          lift_type: lift.LiftType || null,
          status: lift.StatusEnglish,
          // Unknown (null) when the feed has no usable hours for this lift today,
          // rather than borrowing the gondola's default hours
          within_hours: planned.closedForSeason
            ? false
            : planned.fromFeed
              ? isWithinOperatingHours(now, lift)
              : null,
          planned_open: planned.fromFeed ? planned.open : null,
          planned_close: planned.fromFeed ? planned.close : null,
          wait_time: lift.WaitTime != null && lift.WaitTime !== "" ? String(lift.WaitTime) : null,
        };
      });
    return { inserted: await insertLiftStatuses(rows) };
  } catch (error) {
    console.error("Failed to record all lifts", error);
    const message = error instanceof Error ? error.message : String(error);
    return { error: message.split("\n")[0].slice(0, 300) };
  }
}
