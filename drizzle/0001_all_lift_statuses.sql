CREATE TABLE IF NOT EXISTS "lift_statuses" (
	"id" serial PRIMARY KEY NOT NULL,
	"lift_id" integer NOT NULL,
	"lift_name" varchar(255) NOT NULL,
	"mountain_area_id" integer,
	"mountain_area_name" varchar(255),
	"lift_type" varchar(255),
	"status" varchar(255) NOT NULL,
	"within_hours" boolean,
	"planned_open" varchar(32),
	"planned_close" varchar(32),
	"wait_time" varchar(64),
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lift_statuses_lift_id_created_at_idx" ON "lift_statuses" USING btree ("lift_id","created_at");