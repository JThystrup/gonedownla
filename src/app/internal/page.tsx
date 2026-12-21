import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import styles from "./stats.module.css";
import {
  getTop,
  getVisitDays,
  getVisitTotals,
  type Ranked,
  type VisitDay,
  type VisitTotals,
} from "@/db/visitStats";
import { checkBasicAuth } from "@/lib/basicAuth";
import { safe } from "@/lib/safe";
import { formatTahoeDateTime, tahoeDayKey } from "@/lib/tahoeTime";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Visitor stats · GoneDownLa",
  robots: { index: false, follow: false },
};

const DAYS = 30;

const EMPTY_TOTALS: VisitTotals = {
  visitorsToday: 0,
  visitors7: 0,
  visitors30: 0,
  viewsToday: 0,
  views30: 0,
  firstView: null,
};

// Every Tahoe day in the window, newest first, with zeros for quiet days
function fillDays(rows: VisitDay[], now: Date): VisitDay[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  // Step back through calendar days from today's Tahoe date (UTC dates, so
  // daylight saving changes can't skip or repeat a day)
  const [y, m, d] = tahoeDayKey(now).split("-").map(Number);
  const out: VisitDay[] = [];
  for (let i = 0; i < DAYS; i++) {
    const key = new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10);
    out.push(
      byDay.get(key) ?? { day: key, visitors: 0, newVisitors: 0, views: 0 },
    );
  }
  return out;
}

function shortDay(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function Chart({ days }: { days: VisitDay[] }) {
  const ordered = [...days].reverse();
  const max = Math.max(1, ...ordered.map((d) => d.visitors));
  const w = 720;
  const h = 180;
  const gap = 4;
  const barW = (w - gap * (ordered.length - 1)) / ordered.length;
  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${w} ${h + 22}`}
      role="img"
      aria-label={`Unique visitors per day, last ${DAYS} days`}
    >
      <line x1={0} x2={w} y1={h} y2={h} className={styles.axis} />
      {ordered.map((d, i) => {
        const bh = (d.visitors / max) * (h - 16);
        const x = i * (barW + gap);
        return (
          <g key={d.day}>
            <title>{`${shortDay(d.day)}: ${d.visitors} visitors, ${d.views} views`}</title>
            <rect
              x={x}
              y={h - bh}
              width={barW}
              height={bh}
              rx={2}
              className={styles.bar}
            />
            {d.visitors > 0 && barW > 14 ? (
              <text
                x={x + barW / 2}
                y={h - bh - 4}
                textAnchor="middle"
                className={styles.barLabel}
              >
                {d.visitors}
              </text>
            ) : null}
            {i % 7 === ordered.length % 7 ? (
              <text
                x={x + barW / 2}
                y={h + 16}
                textAnchor="middle"
                className={styles.tick}
              >
                {shortDay(d.day).replace(/^\w+, /, "")}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function RankTable({ title, rows }: { title: string; rows: Ranked[] }) {
  return (
    <section className={styles.panel}>
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className={styles.muted}>Nothing yet.</p>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th />
              <th>Visitors</th>
              <th>Views</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td className={styles.name}>{r.name}</td>
                <td>{r.visitors}</td>
                <td>{r.views}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default async function StatsPage() {
  // The proxy already asked for the password; this is a second lock.
  const password = process.env.STATS_PASSWORD;
  const h = await headers();
  if (!password || !checkBasicAuth(h.get("authorization"), password)) {
    notFound();
  }

  const now = new Date();
  const [[days, daysOk], [totals], [pages], [referrers], [countries]] =
    await Promise.all([
      safe(getVisitDays(DAYS), []),
      safe(getVisitTotals(), EMPTY_TOTALS),
      safe(getTop("path", DAYS), []),
      safe(getTop("referrer", DAYS), []),
      safe(getTop("country", DAYS), []),
    ]);
  const filled = fillDays(days, now);

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <h1>gonedownla.com visitors</h1>
        <p className={styles.muted}>
          Private page. People in real browsers only, bots left out. One person
          on one device counts once per day. Days are Tahoe time.
          {totals.firstView
            ? ` Counting since ${formatTahoeDateTime(totals.firstView)}.`
            : ""}
        </p>
        {!daysOk ? (
          <p className={styles.error}>Couldn&apos;t load the numbers.</p>
        ) : null}
      </header>

      <section className={styles.tiles}>
        <div className={styles.tile}>
          <span className={styles.value}>{totals.visitorsToday}</span>
          <span className={styles.label}>Visitors today</span>
        </div>
        <div className={styles.tile}>
          <span className={styles.value}>{totals.visitors7}</span>
          <span className={styles.label}>Visitors, last 7 days</span>
        </div>
        <div className={styles.tile}>
          <span className={styles.value}>{totals.visitors30}</span>
          <span className={styles.label}>Visitors, last 30 days</span>
        </div>
        <div className={styles.tile}>
          <span className={styles.value}>{totals.views30}</span>
          <span className={styles.label}>Page views, last 30 days</span>
        </div>
      </section>

      <section className={styles.panel}>
        <h2>Unique visitors per day</h2>
        <Chart days={filled} />
      </section>

      <section className={styles.panel}>
        <h2>By day</h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Day</th>
              <th>Visitors</th>
              <th>New</th>
              <th>Returning</th>
              <th>Page views</th>
            </tr>
          </thead>
          <tbody>
            {filled.map((d) => (
              <tr key={d.day}>
                <td className={styles.name}>{shortDay(d.day)}</td>
                <td>{d.visitors}</td>
                <td>{d.newVisitors}</td>
                <td>{d.visitors - d.newVisitors}</td>
                <td>{d.views}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className={styles.grid}>
        <RankTable title="Pages, last 30 days" rows={pages} />
        <RankTable title="Referring sites, last 30 days" rows={referrers} />
        <RankTable title="Countries, last 30 days" rows={countries} />
      </div>
    </main>
  );
}
