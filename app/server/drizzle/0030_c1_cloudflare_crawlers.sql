ALTER TABLE "log_sources" ADD COLUMN "cf_token" text;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_zone_id" text;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_zone_name" text;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_plan" text;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_connected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_connected_by" uuid;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_last_pull_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_last_ok_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_pulled_through" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_last_rows" integer;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_auth_failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_error" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "log_sources" ADD COLUMN "cf_missing" jsonb;--> statement-breakpoint
ALTER TABLE "log_sources" ADD CONSTRAINT "log_sources_cf_connected_by_users_id_fk" FOREIGN KEY ("cf_connected_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;