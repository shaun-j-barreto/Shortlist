CREATE TABLE "rate_limits" (
	"user_id" text NOT NULL,
	"bucket" integer NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_user_id_bucket_pk" PRIMARY KEY("user_id","bucket")
);
--> statement-breakpoint
ALTER TABLE "analyses" ADD COLUMN "latency_ms" integer;--> statement-breakpoint
ALTER TABLE "analyses" ADD COLUMN "attempts" integer;--> statement-breakpoint
ALTER TABLE "analyses" ADD COLUMN "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "analyses" ADD COLUMN "output_tokens" integer;--> statement-breakpoint
ALTER TABLE "analyses" ADD COLUMN "share_token" text;--> statement-breakpoint
ALTER TABLE "usage_counters" ADD COLUMN "reserved" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "usage_counters" ADD COLUMN "reserved_at" timestamp;--> statement-breakpoint
ALTER TABLE "rate_limits" ADD CONSTRAINT "rate_limits_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analyses" ADD CONSTRAINT "analyses_share_token_unique" UNIQUE("share_token");