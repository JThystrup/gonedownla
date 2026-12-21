import { after } from "next/server";
import { headers } from "next/headers";

import { db } from "@/db";
import { pageViews } from "@/db/schema";
import { clientIp, isHumanVisit, referrerHost, visitorId } from "./visits";

// Logs a page view for the private stats page. The insert runs after the
// response is sent, so it never slows a page down, and a failure only logs.
export async function recordVisit(path: string) {
  const salt = process.env.VISITOR_SALT || process.env.CRON_SECRET;
  if (!salt) return;

  const h = await headers();
  const userAgent = h.get("user-agent");
  const ip = clientIp(h.get("cf-connecting-ip"), h.get("x-forwarded-for"));
  const prefetch =
    h.has("next-router-prefetch") ||
    /prefetch|prerender/i.test(h.get("sec-purpose") ?? h.get("purpose") ?? "");
  if (!isHumanVisit({ userAgent, ip, prefetch })) return;

  const row = {
    path: path.slice(0, 255),
    visitor: visitorId(salt, ip!, userAgent!),
    referrer: referrerHost(h.get("referer"), h.get("host")),
    country: h.get("cf-ipcountry")?.slice(0, 2) ?? null,
  };
  after(async () => {
    try {
      await db.insert(pageViews).values(row);
    } catch (error) {
      console.error("Recording a page view failed", error);
    }
  });
}
