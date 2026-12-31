import { randomUUID } from "node:crypto";
import type { ClientBase } from "pg";
import { type AppTable, isPrivateClass, TABLE_CLASSES } from "../table-classes";

/** Every private table in `TABLE_CLASSES`, as a type. Adding a private table there breaks
 * the typecheck of `PRIVATE_ROWS` below until it has a row factory, so the isolation suite
 * always covers every private table. */
export type PrivateTable = {
	[K in AppTable]: (typeof TABLE_CLASSES)[K] extends (
		"private" | "private_system_written"
	) ?
		K
	:	never;
}[AppTable];

export const PRIVATE_TABLES = (Object.keys(TABLE_CLASSES) as AppTable[]).filter(
	(table): table is PrivateTable => isPrivateClass(TABLE_CLASSES[table]),
);

/** The golden clock (TST-3): 2026-11-02T12:00:00+05:30. */
export const GOLDEN_NOW = "2026-11-02T06:30:00.000Z";

type Row = Record<string, string | number | null>;

/** The id of the Subscription `PRIVATE_ROWS.subscriptions` writes for `userId`, which the
 * user's skipped-charge row points at. It depends on the user, so the key `(user_id, id)` the
 * skip's composite foreign key needs always exists for its own user and never for another. */
export const subscriptionIdOf = (userId: string) =>
	`0199a000-0000-7000-8002-${userId.slice(-12)}`;

/** A valid row of each private table for one user. Ids are fresh, so rows never collide. */
export const PRIVATE_ROWS: { [K in PrivateTable]: (userId: string) => Row } = {
	profile: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		country: "IN",
		currency: "INR",
		timezone: "Asia/Kolkata",
		week_start: "monday",
		last_catch_up_on: "2026-11-01",
		version: 1,
	}),
	idempotency_records: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		key: randomUUID(),
		request_hash: "a".repeat(64),
	}),
	// The golden Cult Gym Subscription (F05 section 3).
	subscriptions: (userId) => ({
		id: subscriptionIdOf(userId),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		name: "Cult Gym",
		amount_minor: 150000,
		cadence_unit: "month",
		cadence_every: 1,
		start_date: "2026-09-10",
		category: "health",
		charges_from: "2026-09-10",
		last_change_on: "2026-09-10",
		version: 1,
	}),
	// The golden tombstone: the Cult Gym charge for 10 October was deleted.
	subscription_skips: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		subscription_id: subscriptionIdOf(userId),
		due_on: "2026-10-10",
	}),
	// The golden Vacation Goal (F06 section 3).
	goals: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		name: "Vacation",
		target_minor: 3000000,
		target_date: "2027-03-31",
		icon: "plane",
		color: "teal",
		version: 1,
	}),
	// golden #24: Swiggy, 640.00 food, 22:15 on 19 October.
	transactions: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		type: "expense",
		amount_minor: 64000,
		occurred_at: "2026-10-19T16:45:00Z",
		occurred_on: "2026-10-19",
		category: "food",
		payee: "Swiggy",
		source: "manual",
		version: 1,
	}),
	// F03 section 15's illustrated view.
	transaction_views: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		name: "Food last month",
		filter: JSON.stringify({ range: "last_month", cat: ["food"] }),
		sort: "date",
		dir: "desc",
		group_by: "day",
		version: 1,
	}),
	// F08 section 15's illustrated view: Budget watch, with Investments hidden.
	dashboard_views: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		name: "Budget watch",
		widgets: JSON.stringify([
			{ id: "budgets", size: 4, hidden: false },
			{ id: "investments", size: 2, hidden: true },
		]),
		format_version: 1,
		changed_at: GOLDEN_NOW,
		version: 1,
	}),
	// The golden food Budget: 6,000.00 from 2026-09, then 5,000.00 from 2026-10.
	budgets: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		category: "food",
		schedule: JSON.stringify([
			{ from: "2026-09", limitMinor: 600000 },
			{ from: "2026-10", limitMinor: 500000 },
		]),
		overrides: "[]",
		version: 2,
	}),
	// 12 units of Northwind Tech: a catalog asset, so the row needs no fixture.
	investment_trades: (userId) => ({
		id: randomUUID(),
		user_id: userId,
		created_at: GOLDEN_NOW,
		updated_at: GOLDEN_NOW,
		asset_key: "nwt",
		trade_date: "2026-08-14",
		side: "buy",
		quantity: "12",
	}),
};

/** Inserts one row into `app.<table>`. Table and column names come from this file only. */
export function insertRow(client: ClientBase, table: PrivateTable, row: Row) {
	const columns = Object.keys(row);
	const placeholders = columns.map((_, i) => `$${i + 1}`);
	return client.query(
		`INSERT INTO app.${table} (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
		Object.values(row),
	);
}

/** Creates a user in `auth.user` as the owner would, and returns its id. */
export async function createUser(owner: ClientBase, label: string): Promise<string> {
	const id = randomUUID();
	await owner.query(
		`INSERT INTO auth."user" (id, name, email, email_verified, created_at, updated_at)
		 VALUES ($1, $2, $3, false, $4, $4)`,
		[id, label, `${label}-${id}@isolation.test`, GOLDEN_NOW],
	);
	return id;
}
