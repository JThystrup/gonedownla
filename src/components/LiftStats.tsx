import Link from "next/link";

import styles from "../app/page.module.css";
import type { LiftPoll, UptimeStats } from "@/db/query";
import type { LiftStatsSummary } from "@/lib/liftStats";
import { afterResort, clock, lateness } from "@/lib/liftFormat";
import { prettyStatus, RUNNING_STATUSES, statusKind } from "@/lib/statusKinds";
import { percent } from "@/lib/tahoeTime";

export function liftKind(status: string | null | undefined) {
  return status && RUNNING_STATUSES.includes(status) ? "open" : statusKind(status);
}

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

  // Lifts in this season's stats order, then any only seen in the latest poll
  const ids = [
    ...summary.lifts.map((l) => l.liftId),
    ...latest.map((p) => p.lift_id).filter((id) => !stats.has(id)),
  ];
  const now = new Map(latest.map((p) => [p.lift_id, p]));

  if (ids.length === 0) {
    return <p className={styles.emptyState}>No lift data yet.</p>;
  }

  return (
    <>
      <div className={styles.liftHead} aria-hidden="true">
        <span>Lift</span>
        <span>Right now</span>
        <span>Usually opens</span>
        <span>Of season</span>
        <span>Of planned hours</span>
      </div>
      <ul className={styles.liftList}>
        {ids.map((id) => {
          const s = stats.get(id);
          const poll = now.get(id);
          const kind = liftKind(poll?.status);
          const up = uptime.get(id);
          const hoursPct = up ? percent(up.openCount, up.withinHoursCount) : null;
          const daysPct = s ? percent(s.daysOpened, s.daysTracked) : null;
          const name = s?.name ?? poll?.lift_name ?? String(id);
          const area = s?.area ?? poll?.mountain_area_name ?? "";
          const late = s?.vsPlanned != null ? lateness(s.vsPlanned) : null;
          return (
            <li key={id}>
              <Link href={`/lifts/${id}`} className={styles.liftRow}>
                <span className={styles.liftName}>
                  {name}
                  <small>{area}</small>
                </span>
                <span className={`${styles.liftStat} ${styles.liftNowCell}`}>
                  <span className={styles.liftLabel}>Right now</span>
                  <span className={styles.liftNow}>
                    <span className={`${styles.dot} ${styles[`bg_${kind}`]}`} aria-hidden="true" />
                    {poll ? prettyStatus(poll.status) : "Unknown"}
                  </span>
                </span>
                <span className={`${styles.liftStat} ${styles.liftOpensCell}`}>
                  <span className={styles.liftLabel}>Usually opens</span>
                  {s?.typicalOpen != null ? (
                    <>
                      <span className={styles.liftValue}>{clock(s.typicalOpen)}</span>
                      <small>
                        {late && <span className={styles[`text_${late.tone}`]}>{late.text}</span>}
                        {s.vsResort != null && (
                          <span className={styles.liftResort}>
                            {late && " · "}
                            {afterResort(s.vsResort)}
                          </span>
                        )}
                      </small>
                    </>
                  ) : (
                    <span className={styles.liftMuted}>Not open this season</span>
                  )}
                </span>
                <span className={`${styles.liftStat} ${styles.liftDaysCell}`}>
                  <span className={styles.liftValue}>
                    {daysPct === null ? "—" : `${daysPct}%`}
                    <span className={styles.liftPctLabel}> of season</span>
                  </span>
                </span>
                <span className={`${styles.liftStat} ${styles.liftHoursCell}`}>
                  <span className={styles.liftValue}>
                    {hoursPct === null ? "—" : `${hoursPct}%`}
                    <span className={styles.liftPctLabel}> of planned hours</span>
                  </span>
                </span>
                <span className={styles.liftChevron} aria-hidden="true">
                  &rsaquo;
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
