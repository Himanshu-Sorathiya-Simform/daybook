import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";

import { insertProfile, loadGoldenPortfolio } from "../../../../../seed/load-golden";
import { createUser } from "../../../db/__tests__/private-rows";
import * as schema from "../../../db/schema";
import { seedPortfolio } from "../seed";

/** The users the investment tests share. */

/** A user with golden's profile and the fixture portfolio, and nothing else. */
export async function goldenPortfolioUser(
	owner: Client,
	label: string,
): Promise<string> {
	const id = await createUser(owner, label);
	await insertProfile(owner, id);
	await loadGoldenPortfolio(owner, id);
	return id;
}

/** Gives a user without trades the generator's portfolio for `seed`. */
export const givePortfolio = (
	owner: Client,
	userId: string,
	seed: string,
	onboardedOn: string,
) =>
	seedPortfolio(drizzle({ client: owner, schema }), {
		userId,
		seed,
		onboardedOn,
		now: new Date("2026-11-02T06:30:00.000Z"),
	});
