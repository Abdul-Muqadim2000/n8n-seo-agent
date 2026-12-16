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
ALTER TABLE "rank_refreshes" ADD CONSTRAINT "rank_refreshes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_refreshes" ADD CONSTRAINT "rank_refreshes_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rank_refreshes_live_idx" ON "rank_refreshes" USING btree ("site_id","state_key","episode") WHERE status in ('planned', 'starting', 'started');--> statement-breakpoint
CREATE INDEX "rank_refreshes_site_idx" ON "rank_refreshes" USING btree ("site_id","created_at");--> statement-breakpoint
CREATE INDEX "rank_refreshes_due_idx" ON "rank_refreshes" USING btree ("status","due_at");