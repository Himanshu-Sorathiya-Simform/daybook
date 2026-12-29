import { describe, expect, test } from "vitest";

import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import { goalShareSchema } from "@/lib/goals/schemas";
import {
	canShareOut,
	placeShare,
	readShare,
	shareBody,
	sharedTenths,
	sharedText,
	shareGoals,
	shareLabel,
	shareReason,
	startShare,
} from "../share";

const f = GOLDEN_FORMATS;
const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const GOALS = [VACATION, FUND];
const reached = goalItem("vacation", {
	record: { id: "reached" },
	money: { progressMinor: 3000000 },
});

describe("the Goals, and when it is offered (BR-F06-26)", () => {
	test("active, unlocked and below the target, in the page's order", () => {
		const items = [
			FUND,
			reached,
			goalItem("vacation", { item: { locked: true } }),
			goalItem("vacation", { record: { state: "completed" } }),
			goalItem("vacation", { record: { state: "archived" } }),
			VACATION,
		];
		expect(shareGoals(items)).toEqual([FUND, VACATION]);
	});

	const offered = (unallocatedAllTimeMinor: number, items = GOALS) =>
		canShareOut({
			items,
			summary: { ...GOLDEN_GOAL_LIST.summary, unallocatedAllTimeMinor },
		});

	test("with nothing unallocated it is, one paisa below it is not", () => {
		expect([offered(1), offered(0), offered(-1)]).toEqual([true, true, false]);
	});

	test("one Goal is enough", () => {
		expect(offered(100, [VACATION])).toBe(true);
	});

	test("one paisa short of the target still counts", () => {
		const nearly = goalItem("vacation", { money: { progressMinor: 2999999 } });
		expect(shareGoals([nearly])).toEqual([nearly]);
	});

	test("not once every Goal has its target, nor with none", () => {
		expect(offered(100, [reached])).toBe(false);
		expect(offered(100, [])).toBe(false);
	});
});

describe("what it starts with (AC-F06-26)", () => {
	test.each([
		["golden", 8936300, "5,000.00", "5,000.00"],
		["6,000.00 unallocated", 600000, "5,000.00", "1,000.00"],
		["exactly the first", 500000, "5,000.00", ""],
		["less than the first", 1, "0.01", ""],
		["nothing", 0, "", ""],
	])("%s", (_name, unallocated, vacation, fund) => {
		expect(startShare(GOALS, unallocated, f)).toEqual({
			[VACATION.id]: vacation,
			[FUND.id]: fund,
		});
	});
});

// MON-5
test("a Goal starts at the largest amount of one Transaction, when it needs more", () => {
	const huge = goalItem("vacation", {
		record: { targetDate: "2026-11-30", targetMinor: 999_999_999_999 },
	});
	const start = startShare([huge], 500_000_000_000, f);
	expect(start).toEqual({ [huge.id]: "99,99,99,999.99" });
	expect(readShare(start, [huge], f).messages).toEqual({});
});

test("a usual month of one paisa is named", () => {
	const slow = goalItem("emergencyFund", { item: { paceMinor: 1 } });
	expect(shareReason(slow, f)).toBe("your usual month is ₹0.01");
});

describe("what the amounts come to", () => {
	const read = (vacation: string, fund: string) =>
		readShare({ [VACATION.id]: vacation, [FUND.id]: fund }, GOALS, f);

	test("both", () => {
		expect(read("5,000", "5,000.00")).toEqual({
			items: [
				{ goalId: VACATION.id, amountMinor: 500000 },
				{ goalId: FUND.id, amountMinor: 500000 },
			],
			totalMinor: 1000000,
			messages: {},
		});
	});

	test.each(["", "  ", "0", "0.00"])(
		"%j is nothing: it is not sent and no mistake",
		(empty) => {
			expect(read(empty, "10")).toEqual({
				items: [{ goalId: FUND.id, amountMinor: 1000 }],
				totalMinor: 1000,
				messages: {},
			});
		},
	);

	test("what does not read as an amount says so, and is not in the total", () => {
		expect(read("abc", "1.234")).toEqual({
			items: [],
			totalMinor: 0,
			messages: {
				[VACATION.id]: "Enter a number, like 1,240.50.",
				[FUND.id]: "Use at most 2 decimal places.",
			},
		});
	});

	test("a Goal that is no longer in the list is left out", () => {
		expect(
			readShare({ [VACATION.id]: "5", [FUND.id]: "7" }, [FUND], f).totalMinor,
		).toBe(700);
		expect(readShare({}, GOALS, f).totalMinor).toBe(0);
	});
});

describe("why each amount", () => {
	test.each([
		["this month's share", VACATION, "₹5,000.00 keeps March on time"],
		["its usual month", FUND, "your usual month is ₹5,000.00"],
		[
			"on time",
			goalItem("vacation", {
				money: { progressMinor: 1000000, addedThisMonthMinor: 500000 },
			}),
			"on time this month",
		],
		[
			"due this month",
			goalItem("vacation", { record: { targetDate: "2026-11-30" } }),
			"due by 30 Nov",
		],
		[
			"no pace",
			goalItem("emergencyFund", {
				money: { progressMinor: 0, recentMonthsMinor: [0, 0, 0] },
			}),
			"no usual amount yet",
		],
		[
			"more out than in lately",
			goalItem("emergencyFund", {
				money: { recentMonthsMinor: [-500000, 0, 0] },
			}),
			"no usual amount yet",
		],
		[
			"too new for a pace",
			goalItem("emergencyFund", {
				record: { createdAt: "2026-11-01T06:00:00.000Z" },
			}),
			"no usual amount yet",
		],
	])("%s", (_name, goal, reason) => {
		expect(shareReason(goal, f)).toBe(reason);
	});
});

test("golden's percents after 5,000.00 each", () => {
	expect(sharedTenths(VACATION, 500000)).toBe(333);
	expect(sharedTenths(FUND, 500000)).toBe(150);
	expect(sharedTenths(VACATION, 0)).toBe(167);
	expect(sharedTenths(VACATION, 2499999)).toBe(999);
});

describe("the button", () => {
	const label = (amounts: number[]) =>
		shareLabel(
			{
				items: amounts.map((amountMinor) => ({ goalId: "g", amountMinor })),
				totalMinor: amounts.reduce((sum, each) => sum + each, 0),
				messages: {},
			},
			f,
		);

	test("the total and how many Goals get some", () => {
		expect(label([500000, 500000])).toBe("Add ₹10,000.00 to 2 Goals");
		expect(label([500000])).toBe("Add ₹5,000.00 to 1 Goal");
		expect(label([])).toBe("Add to Goals");
		expect(sharedText(100, 1, f)).toBe("₹1.00 to 1 Goal");
	});
});

test("what it sends: one request of today, which the server's own check takes", () => {
	const ids: Record<string, string> = {
		[VACATION.id]: "0192f0c4-7a1e-7c3b-9d2a-000000000001",
		[FUND.id]: "0192f0c4-7a1e-7c3b-9d2a-000000000002",
	};
	const body = shareBody(
		readShare({ [VACATION.id]: "5,000", [FUND.id]: "1" }, GOALS, f),
		{
			idOf: (goalId) => ids[goalId]!,
			now: new Date("2026-11-02T06:30:42.500Z"),
		},
		f,
	);
	expect(body).toEqual({
		items: [
			{ id: ids[VACATION.id], goalId: VACATION.id, amountMinor: 500000 },
			{ id: ids[FUND.id], goalId: FUND.id, amountMinor: 100 },
		],
		currency: "INR",
		occurredAt: "2026-11-02T06:30:00.000Z",
		occurredOn: "2026-11-02",
		createdAt: "2026-11-02T06:30:42.500Z",
	});
	expect(goalShareSchema.safeParse(body).success).toBe(true);
});

test("the server's messages stand under the amount of the Goal that was sent", () => {
	// Only the second Goal had an amount, so it is the first item.
	expect(
		placeShare({ "items.0.amountMinor": "A", "items.1.amountMinor": "B" }, [
			{ goalId: FUND.id, amountMinor: 100 },
		]),
	).toEqual({ fields: { [FUND.id]: "A" }, line: "B" });
});
