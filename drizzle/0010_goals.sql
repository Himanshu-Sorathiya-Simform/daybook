CREATE TABLE "app"."goals" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"name" text NOT NULL,
	"target_minor" bigint NOT NULL,
	"target_date" date,
	"icon" text NOT NULL,
	"color" text NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"completed_at" timestamp with time zone,
	"completed_minor" bigint,
	"archived_at" timestamp with time zone,
	"keep_editable" boolean DEFAULT false NOT NULL,
	"demo" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "goals_user_id_id_key" UNIQUE("user_id","id"),
	CONSTRAINT "goals_name_text" CHECK (char_length("app"."goals"."name") BETWEEN 1 AND 60
			AND "app"."goals"."name" !~ '[\x01-\x1f\x7f-\x9f]'
			AND "app"."goals"."name" IS NFC NORMALIZED),
	CONSTRAINT "goals_target_range" CHECK ("app"."goals"."target_minor" BETWEEN 1 AND 999999999999),
	CONSTRAINT "goals_icon_values" CHECK ("app"."goals"."icon" IN ('piggy-bank', 'shield', 'plane', 'house', 'car', 'bike',
				'graduation-cap', 'laptop', 'smartphone', 'camera', 'gift', 'heart', 'baby')),
	CONSTRAINT "goals_color_values" CHECK ("app"."goals"."color" IN ('blue', 'teal', 'green', 'lime', 'amber', 'orange', 'pink', 'purple')),
	CONSTRAINT "goals_state_fields" CHECK (("app"."goals"."state" = 'active' AND "app"."goals"."completed_at" IS NULL
					AND "app"."goals"."completed_minor" IS NULL AND "app"."goals"."archived_at" IS NULL)
				OR ("app"."goals"."state" = 'completed' AND "app"."goals"."completed_at" IS NOT NULL
					AND "app"."goals"."completed_minor" IS NOT NULL AND "app"."goals"."archived_at" IS NULL)
				OR ("app"."goals"."state" = 'archived' AND "app"."goals"."completed_at" IS NULL
					AND "app"."goals"."completed_minor" IS NULL AND "app"."goals"."archived_at" IS NOT NULL)),
	CONSTRAINT "goals_completed_reached_target" CHECK ("app"."goals"."completed_minor" IS NULL OR "app"."goals"."completed_minor" >= "app"."goals"."target_minor"),
	CONSTRAINT "goals_ended_after_created" CHECK (("app"."goals"."completed_at" IS NULL OR "app"."goals"."completed_at" >= "app"."goals"."created_at")
				AND ("app"."goals"."archived_at" IS NULL OR "app"."goals"."archived_at" >= "app"."goals"."created_at")),
	CONSTRAINT "goals_version_positive" CHECK ("app"."goals"."version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "app"."transactions" DROP CONSTRAINT "transactions_type_values";--> statement-breakpoint
ALTER TABLE "app"."transactions" ALTER COLUMN "category" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."transactions" ALTER COLUMN "payee" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD COLUMN "goal_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."goals" ADD CONSTRAINT "goals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD CONSTRAINT "transactions_goal_fk" FOREIGN KEY ("user_id","goal_id") REFERENCES "app"."goals"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_goal_idx" ON "app"."transactions" USING btree ("user_id","goal_id","occurred_on") WHERE "app"."transactions"."goal_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD CONSTRAINT "transactions_type_fields" CHECK (CASE WHEN "app"."transactions"."type" IN ('goal_contribution', 'goal_withdrawal')
				THEN "app"."transactions"."goal_id" IS NOT NULL AND "app"."transactions"."category" IS NULL AND "app"."transactions"."payee" IS NULL
					AND "app"."transactions"."description" IS NULL AND "app"."transactions"."source" = 'manual'
				ELSE "app"."transactions"."goal_id" IS NULL AND "app"."transactions"."category" IS NOT NULL AND "app"."transactions"."payee" IS NOT NULL
				END);--> statement-breakpoint
ALTER TABLE "app"."transactions" ADD CONSTRAINT "transactions_type_values" CHECK ("app"."transactions"."type" IN ('income', 'expense', 'refund', 'goal_contribution', 'goal_withdrawal'));--> statement-breakpoint

-- ===========================================================================================
-- Written by hand below this line (BR-P2-36): row-level security and grants.
-- Grants follow P2, section 3 exactly; db:verify fails on any extra or missing one (BR-P2-02).
-- Nothing above the line was changed by hand. The rows written before this migration are
-- incomes, expenses and refunds with a category and a payee, so they pass the new checks as
-- they are, with no backfill.
-- ===========================================================================================

-- Private table: goals. RLS enabled and forced, with exactly the two policies (BR-P2-04).
ALTER TABLE "app"."goals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app"."goals" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY owner_isolation ON "app"."goals" FOR ALL TO daybook_runtime
	USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid)
	WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY system_access ON "app"."goals" FOR ALL TO daybook_system
	USING (true) WITH CHECK (true);--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."goals" TO daybook_runtime;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."goals" TO daybook_system;
