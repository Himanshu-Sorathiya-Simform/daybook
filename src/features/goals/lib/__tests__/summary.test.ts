import { describe, expect, test } from "vitest";

import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import {
	activeCountText,
	emptyBody,
	inGoalsPercent,
	savedLine,
	toGoText,
} from "../summary";

const f = GOLDEN_FORMATS;
const { items, summary } = GOLDEN_GOAL_LIST;

describe("activeCountText (BR-F06-22)", () => {
	test.each([
		[2, 3, "2 of 3 active"],
		[0, 3, "0 of 3 active"],
		[5, 3, "5 of 3 active"],
		[2, null, "2 active"],
		[0, null, "0 active"],
	])("%i with a limit of %s", (activeCount, limit, expected) => {
		expect(activeCountText({ activeCount, limit })).toBe(expected);
	});
});

describe("toGoText", () => {
	test("adds what each Goal has left: golden's 25,000.00 and 90,000.00", () => {
		expect(toGoText(items, f)).toBe("₹1,15,000.00 to go");
	});

	test("nothing left, or no Goals, says nothing", () => {
		const done = goalItem("vacation", { money: { progressMinor: 3500000 } });
		expect(toGoText([done], f)).toBeNull();
		expect(toGoText([], f)).toBeNull();
	});

	test("one paisa left is still to go", () => {
		expect(toGoText([{ remainingMinor: 1 }], f)).toBe("₹0.01 to go");
	});

	test("a Goal over its target takes nothing from the others", () => {
		const over = goalItem("vacation", { money: { progressMinor: 9000000 } });
		expect(toGoText([over, goalItem("emergencyFund")], f)).toBe(
			"₹90,000.00 to go",
		);
	});
});

describe("savedLine (BR-F06-22)", () => {
	const line = (
		thisMonthMinor: number,
		lastMonthMinor: number,
		{ today = f.today, goals = items } = {},
	) =>
		savedLine(
			{
				items: goals,
				summary: { ...summary, toGoals: { thisMonthMinor, lastMonthMinor } },
			},
			{ ...f, today },
		);

	test("golden: nothing yet this month, so last month's", () => {
		expect(savedLine(GOLDEN_GOAL_LIST, f)).toBe(
			"₹1,15,000.00 to go · ₹7,000.00 added in October, nothing yet in November",
		);
	});

	test.each([
		[300000, 700000, "₹3,000.00 added in November"],
		[-100000, 700000, "₹1,000.00 taken out in November"],
		[1, 0, "₹0.01 added in November"],
		[0, -200000, "₹2,000.00 taken out in October, nothing yet in November"],
		[0, 0, "nothing added in October or November"],
	])("%i this month and %i last", (now, before, expected) => {
		expect(line(now, before)).toBe(`₹1,15,000.00 to go · ${expected}`);
	});

	test("January looks back to December", () => {
		expect(line(0, 100, { today: "2027-01-01" })).toMatch(
			/₹1\.00 added in December, nothing yet in January$/,
		);
	});

	test("with nothing to go the line stands alone, as a sentence", () => {
		const goals = [goalItem("vacation", { record: { state: "completed" } })];
		expect(line(0, 0, { goals })).toBe("Nothing added in October or November");
		expect(line(300000, 0, { goals })).toBe("₹3,000.00 added in November");
	});

	test("an archived Goal's missing money is not to go", () => {
		const goals = [
			goalItem("vacation", { record: { state: "archived" } }),
			goalItem("emergencyFund"),
		];
		expect(line(1, 0, { goals })).toMatch(/^₹90,000\.00 to go · /);
	});
});

describe("inGoalsPercent", () => {
	test.each([
		["a quarter", 2500, 10000, 25],
		["nothing in Goals", 0, 10000, 0],
		["one paisa in Goals", 1, 10000, 0.01],
		["nothing saved at all", 0, 0, 0],
		["all of it", 10000, 10000, 100],
		["more in Goals than saved", 12000, 10000, 100],
		["money in Goals with nothing saved", 500, 0, 100],
		["money in Goals with less than nothing saved", 500, -800, 100],
		["none in Goals and less than nothing saved", 0, -800, 0],
	])("%s", (_what, savedMinor, netSavingsAllTimeMinor, expected) => {
		expect(inGoalsPercent({ savedMinor, netSavingsAllTimeMinor })).toBe(
			expected,
		);
	});
});

describe("emptyBody (BR-F06-45)", () => {
	test("names what is saved and not set aside", () => {
		expect(emptyBody(10436300, f)).toBe(
			"Save toward a trip, a car or an emergency fund. You have ₹1,04,363.00 saved that isn't set aside for anything.",
		);
	});

	test("one paisa is named", () => {
		expect(emptyBody(1, f)).toMatch(/You have ₹0\.01 saved/);
	});

	test.each([0, -100])("%i leaves that sentence out", (minor) => {
		expect(emptyBody(minor, f)).toBe(
			"Save toward a trip, a car or an emergency fund.",
		);
	});
});
