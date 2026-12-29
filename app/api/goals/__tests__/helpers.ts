import type { Client } from "pg";

import { GOLDEN_NOW } from "../../../../seed/golden";
import { insertProfile } from "../../../../seed/load-golden";
import { type Answer, call, type CallOptions } from "@/server/api/__tests__/call";
import type { SignedIn, WriteOptions } from "@/server/api/__tests__/endpoint";
import { signedInUser } from "@/server/auth/__tests__/sessions";
import { uuidV7At } from "@/server/dal/transactions/__tests__/helpers";
import { DELETE, PATCH } from "../[id]/route";
import { POST as TAKE_OUT } from "../[id]/take-out/route";
import { PUT as CHOOSE } from "../editable/route";
import { GET, POST } from "../route";
import { POST as SHARE } from "../share/route";
import { POST as UNDO } from "../undo/route";

/** The Goal endpoints as the client calls them, and the bodies it sends, for their route tests. */

type Fields = Record<string, unknown>;
export type SendOptions = Omit<WriteOptions, "id"> & Pick<CallOptions, "rawBody">;
export type Send = (input: unknown, options: SendOptions) => Promise<Answer>;

const sender =
	(
		handler: Parameters<typeof call>[0],
		method: NonNullable<CallOptions["method"]>,
		path: string,
		id?: string,
	): Send =>
	(input, { cookie, version, key, headers = {}, rawBody }) =>
		call(handler, path, {
			method,
			body: input,
			...(id === undefined ? {} : { params: { id } }),
			...(rawBody === undefined ? {} : { rawBody }),
			...(cookie ? { cookie } : {}),
			headers: {
				...(version ? { "if-match": `"${version}"` } : {}),
				...(key ? { "idempotency-key": key } : {}),
				...headers,
			},
		});

/** Sends `If-Match: "1"`, a new Goal's version, unless told otherwise; `null` sends none. */
const versioned =
	(send: Send): Send =>
	(input, options) =>
		send(input, { version: "1", ...options });

export const listGoals = (cookie: string | null) =>
	call(GET, "/api/goals", cookie === null ? {} : { cookie });
export const createGoal = sender(POST, "POST", "/api/goals");
export const changeGoal = (id: string) =>
	versioned(sender(PATCH, "PATCH", `/api/goals/${id}`, id));
export const deleteGoal = (id: string) =>
	versioned(sender(DELETE, "DELETE", `/api/goals/${id}`, id));
export const takeOut = (id: string) =>
	sender(TAKE_OUT, "POST", `/api/goals/${id}/take-out`, id);
export const shareOut = sender(SHARE, "POST", "/api/goals/share");
export const undoWrite = sender(UNDO, "POST", "/api/goals/undo");
export const chooseGoals = sender(CHOOSE, "PUT", "/api/goals/editable");

export const newId = () => uuidV7At(GOLDEN_NOW);

const DATES = {
	currency: "INR",
	occurredAt: GOLDEN_NOW,
	occurredOn: "2026-11-02",
	createdAt: GOLDEN_NOW,
};

export const goalBody = (fields: Fields = {}) => ({
	id: newId(),
	name: "New laptop",
	targetMinor: 8000000,
	currency: "INR",
	targetDate: "2027-06-30",
	icon: "laptop",
	color: "purple",
	createdAt: GOLDEN_NOW,
	...fields,
});

export const openingBody = (amountMinor: number) => ({
	id: newId(),
	amountMinor,
	occurredAt: GOLDEN_NOW,
	occurredOn: "2026-11-02",
});

export const UNALLOCATED = { kind: "unallocated" };
export const spentAt = (payee: string) => ({
	kind: "expense",
	id: newId(),
	payee,
	category: "travel",
});
export const intoGoal = (goalId: string) => ({ kind: "goal", id: newId(), goalId });

export const takeOutBody = <T extends Fields>(
	amountMinor: number,
	to: T,
	fields: Fields = {},
) => ({
	...DATES,
	withdrawalId: newId(),
	amountMinor,
	to,
	...fields,
});

export const shareBody = (items: [string, number][], fields: Fields = {}) => ({
	...DATES,
	items: items.map(([goalId, amountMinor]) => ({
		id: newId(),
		goalId,
		amountMinor,
	})),
	...fields,
});

/** A state change made now. `money` moves what the Goal holds. */
export const stateBody = (
	state: string,
	money?: ReturnType<typeof takeOutBody>,
) => ({
	state,
	changedAt: GOLDEN_NOW,
	...(money ? { money: { kind: "take-out", ...money } } : {}),
});

/** What Undo puts back after Complete or Archive. */
export const WAS_ACTIVE = {
	state: "active",
	completedAt: null,
	completedMinor: null,
	archivedAt: null,
};

/** A signed-in user with the golden profile and nothing else. */
export async function freshUser(
	owner: Client,
	users: string[],
	label: string,
): Promise<SignedIn> {
	const user = await signedInUser(owner, label);
	users.push(user.id);
	await insertProfile(owner, user.id);
	return user;
}

/** The user's Goals and how many Transactions they have, as stored. */
export async function stored(owner: Client, userId: string) {
	const goals = await owner.query<{
		id: string;
		name: string;
		state: string;
		version: number;
		keepEditable: boolean;
	}>(
		`SELECT id, name, state, version, keep_editable AS "keepEditable" FROM app.goals
		 WHERE user_id = $1 ORDER BY id`,
		[userId],
	);
	const rows = await owner.query<{ n: number }>(
		"SELECT count(*)::int AS n FROM app.transactions WHERE user_id = $1",
		[userId],
	);
	return { goals: goals.rows, transactions: rows.rows[0]!.n };
}
