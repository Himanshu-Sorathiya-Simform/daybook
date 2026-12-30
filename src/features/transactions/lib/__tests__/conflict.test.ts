import { describe, expect, test } from "vitest";

import {
	CONFLICT_FIELDS,
	CONFLICT_TEXT,
	conflictRows,
	keepMineLine,
} from "../conflict";
import type { LabelLocale } from "@/lib/transactions/labels";
import { goalRow, row, VACATION } from "./fixtures";

// The golden profile (IN, INR) on the golden clock's day (TST-3).
const IN: LabelLocale = {
	today: "2026-11-02",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
	numberLocale: "hi-IN-u-nu-latn",
	currency: "INR",
};

// Flow 7.4 on golden #21: BigBasket 2,900.00 on 14 Oct, "Monthly groceries".
const BEFORE = row({
	amountMinor: 290000,
	occurredOn: "2026-10-14",
	occurredAt: "2026-10-14T13:30:00.000Z",
	payee: "BigBasket",
	description: "Monthly groceries",
	version: 1,
});
// Device A raised it to 3,100.00, so the saved row is at version 2.
const CURRENT = { ...BEFORE, amountMinor: 310000, version: 2 };

describe("CONFLICT_TEXT and CONFLICT_FIELDS (BR-F03-78)", () => {
	test("hold the view's words", () => {
		expect(CONFLICT_TEXT).toEqual({
			title: "This Transaction changed on another device",
			intro: "Your version and the saved one are side by side, with the differences marked.",
			field: "Field",
			mine: "Yours",
			theirs: "Saved now",
			differs: "Differs",
			keepMine: "Keep mine",
			keepTheirs: "Keep theirs",
			deleteIntro:
				"It changed after you deleted it. Delete it anyway, or keep it as it is saved now.",
			deletedMine: "When you deleted it",
			deleteAnyway: "Delete anyway",
			keepIt: "Keep it",
		});
	});

	test("label the dialog's fields in its order", () => {
		expect(CONFLICT_FIELDS.map(({ field, label }) => [field, label])).toEqual([
			["type", "Type"],
			["amount", "Amount"],
			["goal", "Goal"],
			["payee", "Payee"],
			["category", "Category"],
			["date", "Date"],
			["time", "Time"],
			["description", "Description"],
			["note", "Note"],
		]);
	});
});

describe("conflictRows (BR-P1-26, BR-F03-78)", () => {
	// AC-F03-19 (flow 7.4)
	test("B's description over the row B opened, beside A's saved amount", () => {
		expect(
			conflictRows(BEFORE, { description: "October groceries" }, CURRENT, IN),
		).toEqual([
			{
				field: "type",
				label: "Type",
				mine: "Expense",
				theirs: "Expense",
				differs: false,
			},
			{
				field: "amount",
				label: "Amount",
				mine: "₹2,900.00",
				theirs: "₹3,100.00",
				differs: true,
			},
			{
				field: "payee",
				label: "Payee",
				mine: "BigBasket",
				theirs: "BigBasket",
				differs: false,
			},
			{
				field: "category",
				label: "Category",
				mine: "Food",
				theirs: "Food",
				differs: false,
			},
			{
				field: "date",
				label: "Date",
				mine: "Wed, 14 Oct",
				theirs: "Wed, 14 Oct",
				differs: false,
			},
			{
				field: "time",
				label: "Time",
				mine: "7:00 pm",
				theirs: "7:00 pm",
				differs: false,
			},
			{
				field: "description",
				label: "Description",
				mine: "October groceries",
				theirs: "Monthly groceries",
				differs: true,
			},
			{
				field: "note",
				label: "Note",
				mine: "None",
				theirs: "None",
				differs: false,
			},
		]);
	});

	test("a moved date and time show in the profile zone, with the old ones saved", () => {
		const rows = conflictRows(
			BEFORE,
			{ occurredAt: "2026-10-13T04:30:00Z", occurredOn: "2026-10-13" },
			CURRENT,
			IN,
		);
		expect(rows.find((each) => each.field === "date")).toMatchObject({
			mine: "Tue, 13 Oct",
			theirs: "Wed, 14 Oct",
			differs: true,
		});
		expect(rows.find((each) => each.field === "time")).toMatchObject({
			mine: "10:00 am",
			theirs: "7:00 pm",
			differs: true,
		});
	});

	test("emptied text reads None, and a charge's time reads Auto on both sides", () => {
		const charge = { ...BEFORE, source: "subscription" as const, note: "Old" };
		const rows = conflictRows(
			charge,
			{ description: null, note: null },
			{ ...charge, version: 2 },
			IN,
		);
		expect(rows.find((each) => each.field === "description")).toMatchObject({
			mine: "None",
			theirs: "Monthly groceries",
			differs: true,
		});
		expect(rows.find((each) => each.field === "note")).toMatchObject({
			mine: "None",
			theirs: "Old",
		});
		expect(rows.find((each) => each.field === "time")).toMatchObject({
			mine: "Auto",
			theirs: "Auto",
			differs: false,
		});
	});

	test("a type and category changed on both sides, and a payee the other side removed", () => {
		const rows = conflictRows(
			BEFORE,
			{ type: "income", category: "salary" },
			{ ...CURRENT, type: "refund", category: "shopping", payee: null },
			IN,
		);
		expect(rows.slice(0, 4).map(({ mine, theirs }) => [mine, theirs])).toEqual([
			["Income", "Refund"],
			["₹2,900.00", "₹3,100.00"],
			["BigBasket", "None"],
			["Salary", "Shopping"],
		]);
	});

	test("a category the other side cleared reads None", () => {
		const rows = conflictRows(BEFORE, {}, { ...CURRENT, category: null }, IN);
		expect(rows.find((each) => each.field === "category")).toMatchObject({
			mine: "Food",
			theirs: "None",
			differs: true,
		});
	});

	test("the amounts follow the profile's currency and grouping", () => {
		const rows = conflictRows(
			BEFORE,
			{ amountMinor: 17000000, currency: "INR" },
			CURRENT,
			IN,
		);
		expect(rows[1]).toMatchObject({ mine: "₹1,70,000.00", theirs: "₹3,100.00" });
	});
});

describe("conflictRows of a Goal Transaction (BR-F03-78, D-713)", () => {
	const MINE = goalRow({ note: "For Goa" });
	const labels = (rows: ReturnType<typeof conflictRows>) =>
		rows.map((each) => each.label);

	test("has the Goal in place of the payee, category and description", () => {
		const rows = conflictRows(MINE, {}, { ...MINE, amountMinor: 350000 }, IN);
		expect(rows.map((each) => [each.label, each.mine, each.theirs])).toEqual([
			["Type", "To Goal", "To Goal"],
			["Amount", "₹3,000.00", "₹3,500.00"],
			["Goal", "Vacation", "Vacation"],
			["Date", "Thu, 15 Oct", "Thu, 15 Oct"],
			["Time", "9:30 am", "9:30 am"],
			["Note", "For Goa", "For Goa"],
		]);
		expect(
			rows.filter((each) => each.differs).map((each) => each.label),
		).toEqual(["Amount"]);
	});

	test("marks a Goal and a type changed on the other device", () => {
		const rows = conflictRows(
			MINE,
			{},
			{
				...MINE,
				type: "goal_withdrawal",
				goal: { ...VACATION, id: "other", name: "Emergency fund" },
			},
			IN,
		);
		expect(rows[0]).toMatchObject({ theirs: "From Goal", differs: true });
		expect(rows[2]).toMatchObject({
			mine: "Vacation",
			theirs: "Emergency fund",
			differs: true,
		});
	});

	test("an edit that moves it names the Goal it moves to", () => {
		const fund = { ...VACATION, id: "fund", name: "Emergency fund" };
		const moved = conflictRows(MINE, { goalId: "fund" }, MINE, IN, fund);
		expect(moved[2]).toMatchObject({
			mine: "Emergency fund",
			theirs: "Vacation",
			differs: true,
		});
		// One that is not known never passes for the old one.
		expect(conflictRows(MINE, { goalId: "fund" }, MINE, IN)[2]).toMatchObject({
			mine: "None",
			differs: true,
		});
		// Without a move, the name given is not used.
		expect(conflictRows(MINE, { note: "x" }, MINE, IN, fund)[2]).toMatchObject({
			mine: "Vacation",
			differs: false,
		});
	});

	test("a Goal that is not known reads None", () => {
		const rows = conflictRows(MINE, {}, { ...MINE, goal: null }, IN);
		expect(rows[2]).toMatchObject({ theirs: "None", differs: true });
	});

	test("money taken out has the same fields", () => {
		const taken = goalRow({ type: "goal_withdrawal" });
		expect(labels(conflictRows(taken, {}, taken, IN))).toEqual(
			labels(conflictRows(MINE, {}, MINE, IN)),
		);
	});

	test.each(["expense", "income", "refund"] as const)(
		"a row of type %s has no Goal line",
		(type) => {
			const other = row({ type });
			expect(labels(conflictRows(other, {}, other, IN))).toEqual([
				"Type",
				"Amount",
				"Payee",
				"Category",
				"Date",
				"Time",
				"Description",
				"Note",
			]);
		},
	);
});

describe("keepMineLine (BR-F03-78)", () => {
	test("one field", () => {
		expect(keepMineLine(["description"])).toBe(
			"Keep mine saves your change to Description and keeps the rest as it is saved now.",
		);
	});

	test("two fields, in the dialog's order whatever order they come in", () => {
		expect(keepMineLine(["note", "amount"])).toBe(
			"Keep mine saves your changes to Amount and Note and keeps the rest as it is saved now.",
		);
	});

	test("three or more fields", () => {
		expect(keepMineLine(["time", "type", "date", "amount"])).toBe(
			"Keep mine saves your changes to Type, Amount, Date and Time and keeps the rest as it is saved now.",
		);
	});
});
