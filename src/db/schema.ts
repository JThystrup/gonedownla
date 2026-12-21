import {
  pgTable,
  serial,
  varchar,
  boolean,
  timestamp,
  integer,
  index,
} from "drizzle-orm/pg-core";

export const statuses = pgTable("statuses", {
  id: serial("id").primaryKey(),
  status: varchar("status", { length: 255 }).notNull(),
  within_hours: boolean("within_hours"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export type SelectStatus = typeof statuses.$inferSelect;

// One row per lift per poll, for every lift in the feed (the gondola too).
// `statuses` above stays the gondola's own table so its history and stats are untouched.
export const liftStatuses = pgTable(
  "lift_statuses",
  {
    id: serial("id").primaryKey(),
    lift_id: integer("lift_id").notNull(),
    lift_name: varchar("lift_name", { length: 255 }).notNull(),
    mountain_area_id: integer("mountain_area_id"),
    mountain_area_name: varchar("mountain_area_name", { length: 255 }),
    lift_type: varchar("lift_type", { length: 255 }),
    status: varchar("status", { length: 255 }).notNull(),
    within_hours: boolean("within_hours"),
    // The feed's planned hours for that day, e.g. "9:00 AM" / "4:00 PM"
    planned_open: varchar("planned_open", { length: 32 }),
    planned_close: varchar("planned_close", { length: 32 }),
    wait_time: varchar("wait_time", { length: 64 }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [
    index("lift_statuses_lift_id_created_at_idx").on(t.lift_id, t.created_at),
  ],
);

export type SelectLiftStatus = typeof liftStatuses.$inferSelect;
export type InsertLiftStatus = typeof liftStatuses.$inferInsert;

// One row per page view by a real browser, for the private stats page.
// `visitor` is a keyed hash of IP + browser, never the IP itself, so the same
// person counts once per day (and can be counted across days) without cookies.
export const pageViews = pgTable(
  "page_views",
  {
    id: serial("id").primaryKey(),
    path: varchar("path", { length: 255 }).notNull(),
    visitor: varchar("visitor", { length: 32 }).notNull(),
    // Only the referring site's host name, e.g. "www.reddit.com"
    referrer: varchar("referrer", { length: 255 }),
    // Two-letter country code from Cloudflare
    country: varchar("country", { length: 2 }),
    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("page_views_created_at_idx").on(t.created_at)],
);

export type InsertPageView = typeof pageViews.$inferInsert;
