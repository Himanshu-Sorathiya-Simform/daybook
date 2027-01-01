CREATE TABLE "app"."asset_prices" (
	"asset_key" text NOT NULL,
	"date" date NOT NULL,
	"base_price" bigint NOT NULL,
	CONSTRAINT "asset_prices_pkey" PRIMARY KEY("asset_key","date"),
	CONSTRAINT "asset_prices_date_from_origin" CHECK ("app"."asset_prices"."date" >= '2020-01-01'),
	CONSTRAINT "asset_prices_base_price_floor" CHECK ("app"."asset_prices"."base_price" >= 100)
);
--> statement-breakpoint
CREATE TABLE "app"."assets" (
	"key" text PRIMARY KEY NOT NULL,
	"symbol" text NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"quantity_scale" smallint NOT NULL,
	"origin_price" bigint NOT NULL,
	"position" smallint,
	"fixture" boolean DEFAULT false NOT NULL,
	CONSTRAINT "assets_type_position_key" UNIQUE("type","position"),
	CONSTRAINT "assets_key_format" CHECK ("app"."assets"."key" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "assets_symbol_format" CHECK ("app"."assets"."symbol" ~ '^[A-Z0-9]{1,10}$'),
	CONSTRAINT "assets_name_length" CHECK (char_length("app"."assets"."name") BETWEEN 1 AND 60),
	CONSTRAINT "assets_type_scale" CHECK (("app"."assets"."type" IN ('stock', 'etf') AND "app"."assets"."quantity_scale" = 0)
				OR ("app"."assets"."type" = 'mutual_fund' AND "app"."assets"."quantity_scale" = 3)
				OR ("app"."assets"."type" = 'crypto' AND "app"."assets"."quantity_scale" = 8)),
	CONSTRAINT "assets_origin_price_floor" CHECK ("app"."assets"."origin_price" >= 100),
	CONSTRAINT "assets_position_range" CHECK (CASE WHEN "app"."assets"."fixture" THEN "app"."assets"."position" IS NULL
				ELSE "app"."assets"."position" IS NOT NULL AND "app"."assets"."position" BETWEEN 1 AND 6 END)
);
--> statement-breakpoint
CREATE TABLE "app"."investment_trades" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"asset_key" text NOT NULL,
	"trade_date" date NOT NULL,
	"side" text NOT NULL,
	"quantity" numeric NOT NULL,
	CONSTRAINT "investment_trades_side_values" CHECK ("app"."investment_trades"."side" IN ('buy', 'sell')),
	CONSTRAINT "investment_trades_quantity_range" CHECK ("app"."investment_trades"."quantity" > 0 AND "app"."investment_trades"."quantity" <= 1000000000000),
	CONSTRAINT "investment_trades_quantity_scale" CHECK (scale("app"."investment_trades"."quantity") <= 8),
	CONSTRAINT "investment_trades_date_from_origin" CHECK ("app"."investment_trades"."trade_date" >= '2020-01-01')
);
--> statement-breakpoint
ALTER TABLE "app"."asset_prices" ADD CONSTRAINT "asset_prices_asset_key_assets_key_fk" FOREIGN KEY ("asset_key") REFERENCES "app"."assets"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."investment_trades" ADD CONSTRAINT "investment_trades_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."investment_trades" ADD CONSTRAINT "investment_trades_asset_key_assets_key_fk" FOREIGN KEY ("asset_key") REFERENCES "app"."assets"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "investment_trades_user_date_idx" ON "app"."investment_trades" USING btree ("user_id","trade_date");--> statement-breakpoint

-- ===========================================================================================
-- Written by hand below this line (BR-P2-36): grants, row-level security and reference rows.
-- Grants follow P2, section 3 exactly; db:verify fails on any extra or missing one (BR-P2-02).
-- Nothing above the line was changed by hand.
-- ===========================================================================================

-- Reference data: the runtime role reads; the system module writes (SEC-3).
GRANT SELECT ON "app"."assets" TO daybook_runtime;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."assets" TO daybook_system;--> statement-breakpoint
GRANT SELECT ON "app"."asset_prices" TO daybook_runtime;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."asset_prices" TO daybook_system;--> statement-breakpoint

-- Private table: investment_trades. RLS enabled and forced, with exactly the two policies
-- (BR-P2-04).
ALTER TABLE "app"."investment_trades" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app"."investment_trades" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY owner_isolation ON "app"."investment_trades" FOR ALL TO daybook_runtime
	USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid)
	WITH CHECK (user_id = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY system_access ON "app"."investment_trades" FOR ALL TO daybook_system
	USING (true) WITH CHECK (true);--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."investment_trades" TO daybook_runtime;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."investment_trades" TO daybook_system;--> statement-breakpoint

-- Reference rows, mirrored from src/server/investments/catalog.ts (D-106, D-272). A test
-- checks this list against the code. Origin prices are in 10^-8 USD. Prices are not written
-- here: the daily pass and `pnpm db:investments` generate them (BR-F07-02, BR-F07-30).
INSERT INTO "app"."assets" ("key", "symbol", "name", "type", "quantity_scale", "origin_price", "position") VALUES
	('nwt', 'NWT', 'Northwind Tech', 'stock', 0, 18200000000, 1),
	('ctr', 'CTR', 'Contoso Retail', 'stock', 0, 6450000000, 2),
	('fbe', 'FBE', 'Fabrikam Energy', 'stock', 0, 4120000000, 3),
	('tsa', 'TSA', 'Tailspin Air', 'stock', 0, 2380000000, 4),
	('lwh', 'LWH', 'Litware Health', 'stock', 0, 11800000000, 5),
	('adw', 'ADW', 'Adventure Works', 'stock', 0, 7740000000, 6),
	('mix', 'MIX', 'Mock Index ETF', 'etf', 0, 10000000000, 1),
	('gbe', 'GBE', 'Global Bond ETF', 'etf', 0, 5200000000, 2),
	('gee', 'GEE', 'Green Energy ETF', 'etf', 0, 3460000000, 3),
	('tle', 'TLE', 'Tech Leaders ETF', 'etf', 0, 14500000000, 4),
	('dve', 'DVE', 'Dividend ETF', 'etf', 0, 6130000000, 5),
	('eme', 'EME', 'Emerging Markets ETF', 'etf', 0, 2890000000, 6),
	('auc', 'AUC', 'Aurum Coin', 'crypto', 8, 4200000000000, 1),
	('nbt', 'NBT', 'Nimbus Token', 'crypto', 8, 260000000000, 2),
	('lmc', 'LMC', 'Lumen Coin', 'crypto', 8, 14000000000, 3),
	('qtz', 'QTZ', 'Quartz', 'crypto', 8, 2200000000, 4),
	('pbl', 'PBL', 'Pebble', 'crypto', 8, 120000000, 5),
	('zph', 'ZPH', 'Zephyr', 'crypto', 8, 8000000, 6),
	('sgf', 'SGF', 'Steady Growth Fund', 'mutual_fund', 3, 2400000000, 1),
	('baf', 'BAF', 'Balanced Advantage Fund', 'mutual_fund', 3, 1850000000, 2),
	('lqf', 'LQF', 'Liquid Fund', 'mutual_fund', 3, 1000000000, 3),
	('scf', 'SCF', 'Small Cap Fund', 'mutual_fund', 3, 3120000000, 4),
	('if5', 'IF5', 'Index Fund 500', 'mutual_fund', 3, 5600000000, 5),
	('tsf', 'TSF', 'Tax Saver Fund', 'mutual_fund', 3, 1270000000, 6);
