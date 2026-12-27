CREATE TABLE "click_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"url_key" text NOT NULL,
	"url" text NOT NULL,
	"kind" text NOT NULL,
	"state" text NOT NULL,
	"cause" text DEFAULT 'not_checked' NOT NULL,
	"figures" jsonb NOT NULL,
	"evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "click_readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"period_end" text NOT NULL,
	"summary" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snippet_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"url_key" text NOT NULL,
	"url" text NOT NULL,
	"status" text NOT NULL,
	"before" jsonb NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"chosen" jsonb,
	"context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"live_at" timestamp with time zone,
	"crawled_at" timestamp with time zone,
	"test_from" timestamp with time zone,
	"check_at" timestamp with time zone,
	"last_check" jsonb,
	"test" jsonb,
	"verdict" text DEFAULT '' NOT NULL,
	"clean" boolean,
	"run_id" uuid,
	"restores_id" uuid,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "click_rate_mode" text DEFAULT 'off' NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "click_rate_try" jsonb;--> statement-breakpoint
ALTER TABLE "click_pages" ADD CONSTRAINT "click_pages_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "click_pages" ADD CONSTRAINT "click_pages_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "click_readings" ADD CONSTRAINT "click_readings_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "click_readings" ADD CONSTRAINT "click_readings_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snippet_changes" ADD CONSTRAINT "snippet_changes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snippet_changes" ADD CONSTRAINT "snippet_changes_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snippet_changes" ADD CONSTRAINT "snippet_changes_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snippet_changes" ADD CONSTRAINT "snippet_changes_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "click_pages_url_idx" ON "click_pages" USING btree ("site_id","url_key");--> statement-breakpoint
CREATE INDEX "click_pages_org_idx" ON "click_pages" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "click_readings_once_idx" ON "click_readings" USING btree ("site_id","period_end");--> statement-breakpoint
CREATE INDEX "click_readings_org_idx" ON "click_readings" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "snippet_changes_open_idx" ON "snippet_changes" USING btree ("site_id","url_key") WHERE status in ('writing', 'proposed', 'approved', 'live', 'testing');--> statement-breakpoint
CREATE INDEX "snippet_changes_site_idx" ON "snippet_changes" USING btree ("site_id","created_at");--> statement-breakpoint
CREATE INDEX "snippet_changes_org_idx" ON "snippet_changes" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "snippet_changes_due_idx" ON "snippet_changes" USING btree ("status","check_at");