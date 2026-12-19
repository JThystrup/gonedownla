import type { Metadata } from "next";
import { notFound } from "next/navigation";

import styles from "../page.module.css";
import {
  getLatestLiftStatuses,
  getLiftDays,
  getLiftUptime,
  type LiftDay,
  type LiftPoll,
  type UptimeStats,
} from "@/db/query";
import LiftStats from "@/components/LiftStats";
import { LiftHighlights } from "@/components/LiftOverview";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { liftPagesEnabled } from "@/lib/features";
import { computeLiftStats, ON_TIME_MINUTES } from "@/lib/liftStats";
import { POLL_MINUTES } from "@/lib/polling";
import { safe } from "@/lib/safe";
import { liftKind } from "@/lib/statusKinds";
import {
  formatTahoeClock,
  minutesToClock,
  seasonStart,
  tahoeDayKey,
} from "@/lib/tahoeTime";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  if (!liftPagesEnabled()) return {};
  return {
    title: "All lifts · GoneDownLa",
    description:
      "When every Palisades Tahoe lift actually opens, compared with its planned opening and the resort's.",
  };
}

export default async function LiftsPage() {
  if (!liftPagesEnabled()) notFound();

  const now = new Date();
  const season = seasonStart(now);
  const [[latest], [days], [uptime]] = await Promise.all([
    safe(getLatestLiftStatuses(), [] as LiftPoll[]),
    safe(getLiftDays(season), [] as LiftDay[]),
    safe(getLiftUptime(season), new Map<number, UptimeStats>()),
  ]);
  const summary = computeLiftStats(days, tahoeDayKey(now));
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
                    ? `From the lift feed at ${formatTahoeClock(asOf)}`
                    : ""}
                  {summary.usualResortOpen !== null &&
                    ` · the resort usually opens at ${minutesToClock(summary.usualResortOpen)}`}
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
              the resort ran, checked every {POLL_MINUTES} minutes, so it can be
              up to {POLL_MINUTES} minutes behind the real opening: times marked
              ~ are rounded to 5 minutes. On time means within {ON_TIME_MINUTES}{" "}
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
