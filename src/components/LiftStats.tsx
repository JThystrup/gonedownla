import styles from "../app/page.module.css";
import { ON_TIME_MINUTES, type LiftOpeningStats, type LiftStatsSummary } from "@/lib/liftStats";

// 545 -> "9:05 AM"
function clock(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// 75 -> "1 hr 15 min"
function duration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

type Tone = "good" | "warning" | "critical" | "neutral";

function vsPlannedText(lift: LiftOpeningStats): { text: string; note: string; tone: Tone } {
  if (!lift.hasHours) return { text: "—", note: "No posted hours", tone: "neutral" };
  if (lift.vsPlanned === null) return { text: "—", note: "Not open yet", tone: "neutral" };
  const d = lift.vsPlanned;
  const note = `On time ${lift.onTimeDays} of ${lift.plannedDays} days`;
  if (d <= ON_TIME_MINUTES) {
    return { text: d < -ON_TIME_MINUTES ? `${duration(-d)} early` : "On time", note, tone: "good" };
  }
  return { text: `${duration(d)} late`, note, tone: d <= 30 ? "warning" : "critical" };
}

function vsResortText(lift: LiftOpeningStats): { text: string; note: string } {
  if (lift.vsResort === null || lift.typicalOpen === null) return { text: "—", note: "" };
  const d = lift.vsResort;
  const note = `Usually ${clock(lift.typicalOpen)}`;
  if (Math.abs(d) <= ON_TIME_MINUTES) return { text: "At opening", note };
  return { text: d > 0 ? `+${duration(d)}` : `${duration(-d)} before`, note };
}

export default function LiftStats({ summary }: { summary: LiftStatsSummary }) {
  const opened = summary.lifts.filter((l) => l.daysOpened > 0);
  const neverOpened = summary.lifts.filter((l) => l.daysOpened === 0);

  if (opened.length === 0) {
    return <p className={styles.emptyState}>No lift openings recorded yet this season.</p>;
  }

  return (
    <>
      <p className={styles.liftIntro}>
        Typical day over {summary.resortDays} {summary.resortDays === 1 ? "day" : "days"} the resort ran
        {summary.usualResortOpen !== null && (
          <>
            {" "}
            · resort opens <strong>{clock(summary.usualResortOpen)}</strong>
          </>
        )}
      </p>

      <div className={styles.liftHead} aria-hidden="true">
        <span>Lift</span>
        <span>Vs its planned opening</span>
        <span>Vs resort opening</span>
      </div>
      <ul className={styles.liftList}>
        {opened.map((lift) => {
          const planned = vsPlannedText(lift);
          const resort = vsResortText(lift);
          return (
            <li key={lift.liftId} className={styles.liftRow}>
              <span className={styles.liftName}>
                {lift.name}
                <small>
                  {lift.area} · open {lift.daysOpened} of {lift.daysTracked} days
                </small>
              </span>
              <span className={styles.liftStat}>
                <span className={styles.liftLabel} aria-hidden="true">Vs planned</span>
                <span className={styles.liftValue}>
                  <span className={`${styles.dot} ${styles[`tone_${planned.tone}`]}`} aria-hidden="true" />
                  <span className={styles.srOnly}>Vs its planned opening: </span>
                  {planned.text}
                </span>
                <small>{planned.note}</small>
              </span>
              <span className={styles.liftStat}>
                <span className={styles.liftLabel} aria-hidden="true">Vs resort</span>
                <span className={styles.liftValue}>
                  <span className={styles.srOnly}>Vs resort opening: </span>
                  {resort.text}
                </span>
                <small>{resort.note}</small>
              </span>
            </li>
          );
        })}
      </ul>

      {neverOpened.length > 0 && (
        <p className={styles.liftNever}>
          <strong>Not open yet:</strong> {neverOpened.map((l) => l.name).join(", ")}
        </p>
      )}

      <p className={styles.liftFootnote}>
        Medians across days. Lift status is checked every 5 minutes, so opening times are accurate to about 5
        minutes, and &ldquo;on time&rdquo; means first seen open within {ON_TIME_MINUTES} minutes of the planned time.
        Resort opening is the planned opening most lifts share that day. Running to mid-station counts as open.
      </p>
    </>
  );
}
