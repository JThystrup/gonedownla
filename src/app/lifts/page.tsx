import type { Metadata } from "next";

import styles from "../page.module.css";
import {
  getLatestLiftStatuses,
  getLiftDays,
  getLiftUptime,
  type LiftDay,
  type LiftPoll,
  type UptimeStats,
} from "@/db/query";
import LiftStats, { liftKind } from "@/components/LiftStats";
import { LiftHighlights } from "@/components/LiftOverview";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { computeLiftStats } from "@/lib/liftStats";
import { clock } from "@/lib/liftFormat";
import { formatTahoe, seasonStart } from "@/lib/tahoeTime";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "All lifts · GoneDownLa",
  description:
    "When every Palisades Tahoe lift actually opens, compared with its planned opening and the resort's.",
};

async function safe<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    console.error("Query failed", error);
    return fallback;
  }
}

export default async function LiftsPage() {
  const now = new Date();
  const season = seasonStart(now);
  const [latest, days, uptime] = await Promise.all([
    safe(getLatestLiftStatuses(), [] as LiftPoll[]),
    safe(getLiftDays(season), [] as LiftDay[]),
    safe(getLiftUptime(season), new Map<number, UptimeStats>()),
  ]);
  const summary = computeLiftStats(days, formatTahoe(now, "yyyy-MM-dd"));
  const openNow = latest.filter((p) => liftKind(p.status) === "open").length;
  const asOf = latest[0]?.created_at;

  return (
    <>
      <SiteHeader active="lifts" />

      <main className={`${styles.wrap} ${styles.main}`}>
        <h1 className={styles.pageTitle}>All lifts</h1>

        <section className={styles.section}>
          <h2 className={styles.bar}>Right now</h2>
          <div className={styles.panel}>
            {latest.length > 0 ? (
              <>
                <p className={styles.statusWord}>
                  {openNow}
                  <span className={styles.statusWordOf}>
                    {" "}
                    of {latest.length}
                  </span>
                </p>
                <p className={styles.verdict}>Lifts running</p>
                <p className={styles.updated}>
                  {asOf
                    ? `From the lift feed at ${formatTahoe(asOf, "h:mm a")}`
                    : ""}
                  {summary.usualResortOpen !== null &&
                    ` · the resort usually opens at ${clock(summary.usualResortOpen)}`}
                </p>
              </>
            ) : (
              <p className={styles.emptyState}>No lift data yet.</p>
            )}
          </div>
        </section>

        <LiftHighlights lifts={summary.lifts} uptime={uptime} />

        <section className={styles.section}>
          <h2 className={styles.bar}>
            Every lift
            <span className={styles.barNote}>
              This season · tap a lift for details
            </span>
          </h2>
          <div className={styles.panel}>
            <LiftStats summary={summary} latest={latest} uptime={uptime} />
            <p className={styles.liftFootnote}>
              &ldquo;Of season&rdquo; is the share of days the resort ran that
              the lift opened at all. &ldquo;Of planned hours&rdquo; is the
              share of its planned hours it was running. &ldquo;Usually
              opens&rdquo; is the median time each lift was first seen open over{" "}
              {summary.resortDays} {summary.resortDays === 1 ? "day" : "days"}{" "}
              the resort ran, checked every 5 minutes. On time means within 10
              minutes of its planned opening. The resort&apos;s opening is the
              planned time most lifts share that day.
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
