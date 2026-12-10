CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"source" text,
	"summary" text,
	"status" text DEFAULT 'Nuovo' NOT NULL,
	"value" numeric(12,2) DEFAULT '0' NOT NULL,
	"followup" date,
	"visit" date,
	"renewal" date,
	"notes" text,
	"quote" text,
	"updated_at" timestamp with time zone,
	"updated_by" text
);
--> statement-breakpoint
CREATE INDEX "leads_created_at_idx" ON "leads" ("created_at");