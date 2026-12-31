import { Client, type PoolClient } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

import { insertProfile } from "../../../../../seed/load-golden";
import { createUser } from "../../../db/__tests__/private-rows";
import { runtimePool } from "../../../db/pools";
import { parseOwnerEnv } from "../../../env";
import { asUser, goldenContext } from "../../transactions/__tests__/helpers";
import type { Tx } from "../../with-user";
import { createProfile } from "../create";

/** `createProfile` when the profile it met is gone before it is read. What it stores and
 * answers otherwise is tested through `POST /api/profile`. */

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
		createProfile(deletedAfterFirst(tx), goldenContext(userId), {
			country: "IN",
			currency: "INR",
			timezone: "Asia/Kolkata",
			weekStart: "monday",
		}),
	);
	await expect(answer).rejects.toMatchObject({
		name: "ApiError",
		code: "internal",
	});
});
