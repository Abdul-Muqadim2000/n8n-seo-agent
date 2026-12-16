CREATE TABLE "page_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"url" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" integer DEFAULT 0 NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"h1" text DEFAULT '' NOT NULL,
	"meta_description" text DEFAULT '' NOT NULL,
	"main_text" text DEFAULT '' NOT NULL,
	"html" text DEFAULT '' NOT NULL,
	"gsc_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"request_id" text DEFAULT '' NOT NULL,
	"error" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rank_fall_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"state_key" text NOT NULL,
	"episode" text NOT NULL,
	"keyword" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rank_refreshes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"state_key" text NOT NULL,
	"episode" text NOT NULL,
	"keyword" text DEFAULT '' NOT NULL,
	"ladder_id" text DEFAULT '' NOT NULL,
	"url" text DEFAULT '' NOT NULL,
	"by" text NOT NULL,
	"status" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"due_at" timestamp with time zone,
	"run_id" uuid,
	"request_id" text DEFAULT '' NOT NULL,
	"credits" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_fall_notices" ADD CONSTRAINT "rank_fall_notices_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_fall_notices" ADD CONSTRAINT "rank_fall_notices_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_refreshes" ADD CONSTRAINT "rank_refreshes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_refreshes" ADD CONSTRAINT "rank_refreshes_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "page_versions_site_idx" ON "page_versions" USING btree ("site_id","fetched_at");--> statement-breakpoint
CREATE INDEX "page_versions_fetched_idx" ON "page_versions" USING btree ("fetched_at");--> statement-breakpoint
CREATE UNIQUE INDEX "rank_fall_notices_once_idx" ON "rank_fall_notices" USING btree ("site_id","state_key","episode");--> statement-breakpoint
CREATE INDEX "rank_fall_notices_site_idx" ON "rank_fall_notices" USING btree ("site_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "rank_refreshes_live_idx" ON "rank_refreshes" USING btree ("site_id","state_key","episode") WHERE status in ('planned', 'starting', 'started');--> statement-breakpoint
CREATE INDEX "rank_refreshes_site_idx" ON "rank_refreshes" USING btree ("site_id","created_at");--> statement-breakpoint
CREATE INDEX "rank_refreshes_due_idx" ON "rank_refreshes" USING btree ("status","due_at");