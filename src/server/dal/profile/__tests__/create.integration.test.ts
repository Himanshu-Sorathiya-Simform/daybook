import { Client, type PoolClient } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

import { insertProfile } from "../../../../../seed/load-golden";
import { createUser } from "../../../db/__tests__/private-rows";
import { runtimePool } from "../../../db/pools";
import { parseOwnerEnv } from "../../../env";
import { asUser, goldenContext } from "../../transactions/__tests__/helpers";
import { type Tx, withUser } from "../../with-user";
import { createProfile } from "../create";

/** `createProfile` when the profile it met is gone before it is read, and when its portfolio
 * can't be written. What it stores and answers otherwise is tested through `POST /api/profile`. */

const INDIA = {
	country: "IN",
	currency: "INR",
	timezone: "Asia/Kolkata",
	weekStart: "monday",
} as const;

let owner: Client;
let userId: string;

beforeAll(async () => {
	owner = new Client({
		connectionString: parseOwnerEnv(process.env).DATABASE_URL_OWNER,
	});
	await owner.connect();
	userId = await createUser(owner, "profile-create-gone");
	await insertProfile(owner, userId);
});

afterAll(async () => {
	await owner?.query(`DELETE FROM auth."user" WHERE id = $1`, [userId]);
	await owner?.end();
	await runtimePool().end();
});

/** `tx`, with the profile deleted by another connection once its first statement answered. */
function deletedAfterFirst(tx: Tx): Tx {
	const { $client: client } = tx as Tx & { $client: PoolClient };
	const real = client.query;
	client.query = (async (...args: unknown[]) => {
		client.query = real;
		const answer = await (real as (...a: unknown[]) => Promise<unknown>).apply(
			client,
			args,
		);
		await owner.query("DELETE FROM app.profile WHERE user_id = $1", [userId]);
		return answer;
	}) as typeof client.query;
	return tx;
}

test("a profile deleted between the insert that met it and the read is internal, never an empty answer", async () => {
	const answer = asUser(userId, (tx) =>
		createProfile(deletedAfterFirst(tx), goldenContext(userId), INDIA),
	);
	await expect(answer).rejects.toMatchObject({
		name: "ApiError",
		code: "internal",
	});
});

// BR-F07-04: one statement for the profile, one for all trades, one for the currency lock.
test("a new profile takes three statements", async () => {
	const newcomer = await createUser(owner, "profile-create-statements");
	try {
		const { result, statements } = await asUser(newcomer, (tx) =>
			createProfile(tx, goldenContext(newcomer), INDIA),
		);
		expect(result.created).toBe(true);
		expect(statements).toBe(3);
	} finally {
		await owner.query(`DELETE FROM auth."user" WHERE id = $1`, [newcomer]);
	}
});

// AC-F07-25
test("a portfolio that can't be written fails the create, and nothing is kept", async () => {
	const newcomer = await createUser(owner, "profile-create-no-portfolio");
	try {
		const answer = withUser(goldenContext(newcomer), "write", (tx) => {
			const { $client: client } = tx as Tx & { $client: PoolClient };
			const real = client.query;
			client.query = ((...args: unknown[]) => {
				const query = args[0] as string | { text: string };
				const text = typeof query === "string" ? query : query.text;
				if (text.includes("investment_trades")) {
					client.query = real;
					return Promise.reject(new Error("the trades are refused"));
				}
				return (real as (...a: unknown[]) => unknown).apply(client, args);
			}) as typeof client.query;
			return createProfile(tx, goldenContext(newcomer), INDIA);
		});
		await expect(answer).rejects.toMatchObject({
			cause: { message: "the trades are refused" },
		});
		const { rowCount } = await owner.query(
			"SELECT 1 FROM app.profile WHERE user_id = $1",
			[newcomer],
		);
		expect(rowCount).toBe(0);
	} finally {
		await owner.query(`DELETE FROM auth."user" WHERE id = $1`, [newcomer]);
	}
});
