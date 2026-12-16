CREATE TABLE "ops_events" (
	"event" text NOT NULL,
	"day" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ops_events_event_day_pk" PRIMARY KEY("event","day")
);
