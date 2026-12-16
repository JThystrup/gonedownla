import Link from "next/link";

import styles from "../app/page.module.css";
import type { LiftPoll, UptimeStats } from "@/db/query";
import type { LiftStatsSummary } from "@/lib/liftStats";
import { liftKind, prettyStatus } from "@/lib/statusKinds";
import { percent } from "@/lib/tahoeTime";
import { liftSide, SIDES } from "@/lib/liftSides";

export default function LiftStats({
  summary,
  latest,
  uptime,
}: {
  summary: LiftStatsSummary;
  latest: LiftPoll[];
  uptime: Map<number, UptimeStats>;
}) {
  const stats = new Map(summary.lifts.map((l) => [l.liftId, l]));
  const now = new Map(latest.map((p) => [p.lift_id, p]));

  const rows = Array.from(
    new Set([
      ...summary.lifts.map((l) => l.liftId),
      ...latest.map((p) => p.lift_id),
    ]),
  ).map((id) => {
    const s = stats.get(id);
    const poll = now.get(id);
    const up = uptime.get(id);
    return {
      id,
      poll,
      name: s?.name ?? poll?.lift_name ?? String(id),
      area: s?.area ?? poll?.mountain_area_name ?? "",
      side: liftSide(s?.area ?? poll?.mountain_area_name),
      opened: (s?.daysOpened ?? 0) > 0,
      daysPct: s ? percent(s.daysOpened, s.daysTracked) : null,
      hoursPct: up ? percent(up.openCount, up.withinHoursCount) : null,
      up,
    };
  });
  // Most reliable first
  rows.sort(
    (a, b) =>
      (b.daysPct ?? -1) - (a.daysPct ?? -1) ||
      (b.hoursPct ?? -1) - (a.hoursPct ?? -1),
  );

  if (rows.length === 0) {
    return <p className={styles.emptyState}>No lift data yet.</p>;
  }

  const Pct = ({ value, label }: { value: number | null; label: string }) => (
    <>
      <span className={styles.liftValue}>
        {value === null ? "—" : `${value}%`}
        <span className={styles.liftPctLabel}> {label}</span>
      </span>
      <span className={styles.liftMeter} aria-hidden="true">
        <span style={{ width: `${value ?? 0}%` }} />
      </span>
    </>
  );

  return (
    <>
      {SIDES.map((side) => {
        const sideRows = rows.filter((r) => r.side === side);
        if (sideRows.length === 0) return null;
        // Same rule as the tiles above: only lifts that have opened this season
        const opened = sideRows.filter((r) => r.opened);
        const daysAvg = opened.length
          ? Math.round(
              opened.reduce((sum, r) => sum + (r.daysPct ?? 0), 0) /
                opened.length,
            )
          : null;
        const hoursAll = percent(
          opened.reduce((sum, r) => sum + (r.up?.openCount ?? 0), 0),
          opened.reduce((sum, r) => sum + (r.up?.withinHoursCount ?? 0), 0),
        );
        const openNow = sideRows.filter(
          (r) => liftKind(r.poll?.status) === "open",
        ).length;
        return (
          <div key={side} className={styles.liftSide}>
            <h3 className={styles.liftSideName}>
              {side}
              <small>
                {openNow} of {sideRows.length} running now
                {daysAvg !== null && ` · ${daysAvg}% of season`}
                {hoursAll !== null && ` · ${hoursAll}% of planned hours`}
              </small>
            </h3>
            <div className={styles.liftHead} aria-hidden="true">
              <span>Lift</span>
              <span>Right now</span>
              <span>Of season</span>
              <span>Of planned hours</span>
            </div>
            <ul className={styles.liftList}>
              {sideRows.map((r) => {
                const kind = liftKind(r.poll?.status);
                return (
                  <li key={r.id}>
                    <Link href={`/lifts/${r.id}`} className={styles.liftRow}>
                      <span className={styles.liftName}>
                        {r.name}
                        <small>{r.area}</small>
                      </span>
                      <span
                        className={`${styles.liftStat} ${styles.liftNowCell}`}
                      >
                        <span className={styles.liftNow}>
                          <span
                            className={`${styles.dot} ${styles[`bg_${kind}`]}`}
                            aria-hidden="true"
                          />
                          {r.poll ? prettyStatus(r.poll.status) : "Unknown"}
                        </span>
                      </span>
                      <span
                        className={`${styles.liftStat} ${styles.liftDaysCell}`}
                      >
                        <Pct value={r.daysPct} label="of season" />
                      </span>
                      <span
                        className={`${styles.liftStat} ${styles.liftHoursCell}`}
                      >
                        <Pct value={r.hoursPct} label="of planned hours" />
                      </span>
                      <span className={styles.liftChevron} aria-hidden="true">
                        &rsaquo;
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}
