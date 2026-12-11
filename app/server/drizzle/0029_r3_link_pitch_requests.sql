CREATE TABLE "link_pitch_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"site_id" uuid NOT NULL,
	"user_id" uuid,
	"prospect_domain" text NOT NULL,
	"prospect_type" text NOT NULL,
	"request_id" text NOT NULL,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "link_pitch_requests" ADD CONSTRAINT "link_pitch_requests_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_pitch_requests" ADD CONSTRAINT "link_pitch_requests_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_pitch_requests" ADD CONSTRAINT "link_pitch_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "link_pitch_site_idx" ON "link_pitch_requests" USING btree ("site_id","created_at");--> statement-breakpoint
CREATE INDEX "link_pitch_prospect_idx" ON "link_pitch_requests" USING btree ("site_id","prospect_domain","prospect_type");