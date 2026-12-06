import type { SelectStatus } from "@/db/schema";
import { prettyStatus, statusKind } from "@/lib/statusKinds";
import { formatTahoe } from "@/lib/tahoeTime";

import styles from "../app/page.module.css";

export default function BehindTheScenesInfo({
  count,
  firstStatusDate,
  statuses,
  openCount,
  withinHoursCount,
}: {
  count: number;
  firstStatusDate: string;
  statuses: SelectStatus[];
  openCount: number;
  withinHoursCount: number;
}) {
  return (
    <details className={`${styles.card} ${styles.behind}`}>
      <summary>
        <span className={styles.sectionTitle}>Behind the scenes</span>
      </summary>
      {count === 0 ? (
        <p>No checks recorded yet.</p>
      ) : (
        <p>
          Collected {count.toLocaleString("en-US")} Base to Base statuses, every 5 minutes since{" "}
          {formatTahoe(firstStatusDate, "MMM d, yyyy h:mm a")}. {withinHoursCount.toLocaleString("en-US")} were
          during planned operating hours, and the gondola was open for {openCount.toLocaleString("en-US")} of
          those.
        </p>
      )}
      {statuses.length > 0 && (
        <>
          <h3 className={styles.subTitle}>Most recent checks</h3>
          <ul className={styles.pollList}>
            {statuses.map(({ id, status, created_at, within_hours }) => (
              <li key={id}>
                <span className={`${styles.dot} ${styles[`bg_${statusKind(status)}`]}`} aria-hidden="true" />
                <strong>{prettyStatus(status)}</strong>
                <span className={styles.pollTime}>
                  {created_at ? formatTahoe(created_at, "MMM d, h:mm a") : ""}
                  {within_hours ? "" : " · outside planned hours"}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
