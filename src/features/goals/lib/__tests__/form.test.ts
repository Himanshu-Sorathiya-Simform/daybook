import { describe, expect, test } from "vitest";

import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { goalCreateSchema, goalEditSchema } from "@/lib/goals/schemas";
import { uuidV7 } from "@/lib/ids";
import {
	createBody,
	editBody,
	formMessages,
	type FormValues,
	openingHint,
	placeMessages,
	planMeaning,
	readForm,
	startValues,
	wasHints,
} from "../form";
import { goalIdeas } from "../ideas";

const f = GOLDEN_FORMATS;
const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const TODAY = f.today;

/** New Goal's values, blank but for `over`. */
const blank = (over: Partial<FormValues> = {}): FormValues => ({
	...startValues(null, {}, f),
	...over,
});
/** Edit's values for a Goal. */
const of = (goal: GoalItem, over: Partial<FormValues> = {}): FormValues => ({
	...startValues(goal, {}, f),
	...over,
});

describe("what the form opens with (BR-F06-27)", () => {
	test("New Goal: blank, by a date, the last day of the month 6 months ahead", () => {
		expect(startValues(null, {}, f)).toEqual({
			name: "",
			look: null,
			target: "",
			plan: "date",
			date: "2027-05-31",
			monthly: "",
			opening: "",
		});
	});

	test.each([
		["2026-08-31", "2027-02-28"],
		["2027-08-01", "2028-02-29"],
		["2026-12-31", "2027-06-30"],
		["2026-07-01", "2027-01-31"],
	])("on %s the date starts on %s", (today, date) => {
		expect(startValues(null, {}, { ...f, today }).date).toBe(date);
	});

	test("an idea fills in its name, icon, target and plan", () => {
		const [fund, , car] = goalIdeas({ spentMonthlyMinor: 2960850 }, f);
		expect(startValues(null, { preset: fund!.preset }, f)).toMatchObject({
			name: "Emergency fund",
			look: { icon: "shield", color: "blue" },
			target: "90,000.00",
			plan: "none",
		});
		expect(startValues(null, { preset: car!.preset }, f)).toMatchObject({
			name: "Car",
			target: "",
			plan: "amount",
		});
	});

	test("Edit: the Goal's own values", () => {
		expect(startValues(VACATION, {}, f)).toEqual({
			name: "Vacation",
			look: { icon: "plane", color: "teal" },
			target: "30,000.00",
			plan: "date",
			date: "2027-03-31",
			monthly: "",
			opening: "",
		});
	});

	test("Edit without a date is No plan, and by a date when asked (D-707)", () => {
		expect(startValues(FUND, {}, f)).toMatchObject({
			plan: "none",
			date: "2027-05-31",
		});
		expect(startValues(FUND, { atDate: true }, f)).toMatchObject({
			plan: "date",
			date: "2027-05-31",
		});
	});

	test("asked for the date, a Goal with one keeps it, also when it passed", () => {
		const passed = goalItem("vacation", {
			record: { targetDate: "2026-10-31" },
		});
		expect(startValues(passed, { atDate: true }, f)).toMatchObject({
			plan: "date",
			date: "2026-10-31",
		});
	});

	test("amounts are written the profile's way", () => {
		const german = {
			...f,
			currency: "EUR",
			numberLocale: "de-DE-u-nu-latn",
		} as const;
		expect(startValues(VACATION, {}, german).target).toBe("30.000,00");
		expect(
			readForm(of(VACATION, { target: "30.000,50" }), VACATION, german),
		).toMatchObject({ targetMinor: 3000050 });
	});
});

describe("what the boxes come to", () => {
	test("nothing typed", () => {
		expect(readForm(blank(), null, f)).toEqual({
			look: { icon: "piggy-bank", color: "blue" },
			targetMinor: null,
			openingMinor: 0,
			monthlyMinor: null,
			remainingMinor: null,
			months: null,
			targetDate: "2027-05-31",
		});
	});

	test("the icon follows the name until one is picked", () => {
		expect(readForm(blank({ name: "Car" }), null, f).look.icon).toBe("car");
		expect(
			readForm(
				blank({ name: "Car", look: { icon: "gift", color: "lime" } }),
				null,
				f,
			).look,
		).toEqual({ icon: "gift", color: "lime" });
	});

	test("a new name leaves an edited Goal's icon", () => {
		expect(readForm(of(VACATION, { name: "Car" }), VACATION, f).look).toEqual({
			icon: "plane",
			color: "teal",
		});
	});

	test.each([
		// [target, opening, monthly, months, date]
		["80,000", "", "10,000", 8, "2027-07-31"],
		["80,000", "", "80,000", 1, "2026-12-31"],
		["80,000", "", "90,000", 1, "2026-12-31"],
		["80,000", "", "10,000.01", 8, "2027-07-31"],
		["80,000", "", "9,999.99", 9, "2027-08-31"],
		["80,000", "5,000", "10,000", 8, "2027-07-31"],
		["80,000", "10,000", "10,000", 7, "2027-06-30"],
		["30,000", "", "10,000", 3, "2027-02-28"],
		["360", "", "1", 360, "2056-11-30"],
		["0.02", "", "0.01", 2, "2027-01-31"],
	])(
		"%s with %s saved, at %s a month: %i months, %s",
		(target, opening, monthly, months, date) => {
			expect(
				readForm(
					blank({ plan: "amount", target, opening, monthly }),
					null,
					f,
				),
			).toMatchObject({ months, targetDate: date });
		},
	);

	test("over 360 months gives no date", () => {
		expect(
			readForm(
				blank({ plan: "amount", target: "361", monthly: "1" }),
				null,
				f,
			),
		).toMatchObject({ months: 361, targetDate: null });
	});

	test("an Edit counts what is already in the Goal", () => {
		// 25,000.00 is left of Vacation.
		expect(
			readForm(of(VACATION, { plan: "amount", monthly: "5000" }), VACATION, f),
		).toMatchObject({
			remainingMinor: 2500000,
			months: 5,
			targetDate: "2027-04-30",
		});
	});

	test("nothing left to save sends no date", () => {
		expect(
			readForm(
				of(VACATION, { plan: "amount", target: "5000", monthly: "100" }),
				VACATION,
				f,
			),
		).toMatchObject({ remainingMinor: 0, months: null, targetDate: null });
	});

	test("only the chosen plan counts", () => {
		const typed = { target: "80000", monthly: "10000", date: "2027-01-15" };
		expect(readForm(blank({ ...typed, plan: "date" }), null, f)).toMatchObject({
			months: null,
			targetDate: "2027-01-15",
		});
		expect(readForm(blank({ ...typed, plan: "none" }), null, f)).toMatchObject({
			months: null,
			targetDate: null,
		});
	});

	test("an opening amount counts only when it is valid, and never on Edit", () => {
		const opening = (text: string, target = "80000") =>
			readForm(blank({ target, opening: text }), null, f).openingMinor;
		expect(opening("5,000")).toBe(500000);
		expect(opening("80000")).toBe(8000000);
		expect(opening("80000.01")).toBe(0);
		expect(opening("abc")).toBe(0);
		expect(opening("0")).toBe(0);
		// Without a target there is nothing to be over yet.
		expect(opening("5000", "")).toBe(500000);
		expect(
			readForm(of(VACATION, { opening: "100" }), VACATION, f).openingMinor,
		).toBe(0);
	});
});

describe("the messages (F06 section 8)", () => {
	const said = (over: Partial<FormValues>, goal: GoalItem | null = null) =>
		formMessages(goal ? of(goal, over) : blank(over), goal, f);
	const good = { name: "Car", target: "80000" };

	test("a blank form names what is missing", () => {
		expect(said({})).toEqual({
			name: "Name your Goal, like Vacation.",
			target: "Enter an amount.",
		});
		expect(said(good)).toEqual({});
	});

	test("the name", () => {
		const required = { name: "Name your Goal, like Vacation." };
		expect(said({ ...good, name: "   " })).toEqual(required);
		expect(said({ ...good, name: "\u200B" })).toEqual(required);
		expect(said({ ...good, name: "a".repeat(60) })).toEqual({});
		expect(said({ ...good, name: "🚗".repeat(60) })).toEqual({});
		expect(said({ ...good, name: "a".repeat(61) })).toEqual({
			name: "Use 60 characters or fewer.",
		});
	});

	test.each(["0", "-5", "abc", "1.234", "9999999999999"])(
		"the target %s is refused",
		(target) => {
			expect(Object.keys(said({ ...good, target }))).toEqual(["target"]);
		},
	);

	test("the largest target is taken", () => {
		expect(said({ ...good, target: "999999999.99" })).toEqual({});
	});

	test.each([
		["2026-11-01", "Choose a date after today."],
		[TODAY, "Choose a date after today."],
		["2026-11-03", undefined],
		["2056-11-30", undefined],
		["2056-12-01", "Choose a date within 30 years."],
	])("the date %s: %s", (date, message) => {
		expect(said({ ...good, date }).date).toBe(message);
		// It is judged only while it is the plan.
		expect(said({ ...good, date, plan: "none" })).toEqual({});
	});

	// BR-F06-05
	test("a date that passed is not judged again until it is changed", () => {
		const passed = goalItem("vacation", {
			record: { targetDate: "2026-10-31" },
		});
		expect(said({}, passed)).toEqual({});
		expect(said({ name: "Japan" }, passed)).toEqual({});
		expect(said({ date: "2026-10-30" }, passed)).toEqual({
			date: "Choose a date after today.",
		});
	});

	test("the monthly amount", () => {
		const monthly = (text: string, over: Partial<FormValues> = {}) =>
			said({ ...good, plan: "amount", monthly: text, ...over }).monthly;
		expect(monthly("")).toBe("Enter an amount.");
		expect(monthly("0")).toBeDefined();
		expect(monthly("abc")).toBeDefined();
		expect(monthly("10000")).toBeUndefined();
		expect(monthly("1", { target: "360" })).toBeUndefined();
		expect(monthly("1", { target: "361" })).toBe(
			"That would take over 30 years. Try a larger amount.",
		);
		// It is not asked for under another plan.
		expect(monthly("", { plan: "date" })).toBeUndefined();
		// Nor when the target cannot be read, beyond being an amount itself.
		expect(monthly("5", { target: "" })).toBeUndefined();
	});

	test("with nothing left to save the monthly amount is not needed", () => {
		expect(
			said({ plan: "amount", target: "5000", monthly: "" }, VACATION),
		).toEqual({});
		expect(
			said({ ...good, plan: "amount", opening: "80000", monthly: "" }),
		).toEqual({});
	});

	test("the opening amount", () => {
		const opening = (text: string, over = {}) =>
			said({ ...good, opening: text, ...over }).opening;
		expect(opening("")).toBeUndefined();
		expect(opening("  ")).toBeUndefined();
		expect(opening("80000")).toBeUndefined();
		expect(opening("80000.01")).toBe("Enter no more than the target.");
		expect(opening("0")).toBeDefined();
		expect(opening("abc")).toBeDefined();
		expect(opening("5000", { target: "" })).toBeUndefined();
		expect(said({ opening: "abc" }, VACATION)).toEqual({});
	});

	test("what they let through, the server's schemas take", () => {
		const values = blank({ ...good, opening: "5000" });
		const body = createBody(
			values,
			{ id: uuidV7(), openingId: uuidV7(), now: new Date() },
			f,
		);
		expect(goalCreateSchema.safeParse(body).error).toBeUndefined();
	});
});

describe('"Was …" on Edit (BR-F06-27)', () => {
	const was = (over: Partial<FormValues>, goal = VACATION) =>
		wasHints(of(goal, over), goal, f);

	test("nothing changed has none, and New Goal never does", () => {
		expect(was({})).toEqual({});
		expect(wasHints(blank({ name: "x", target: "5" }), null, f)).toEqual({});
	});

	test.each<[Partial<FormValues>, object]>([
		[{ name: "Japan" }, { name: "Was Vacation" }],
		[{ name: " Vacation " }, {}],
		[{ name: "" }, { name: "Was Vacation" }],
		[{ target: "40000" }, { target: "Was ₹30,000.00" }],
		[{ target: "30000" }, {}],
		[{ target: "" }, {}],
		[{ look: { icon: "car", color: "teal" } }, { look: "Was Plane, teal" }],
		[{ look: { icon: "plane", color: "pink" } }, { look: "Was Plane, teal" }],
		[{ date: "2027-04-30" }, { date: "Was 31 Mar 2027" }],
		[{ plan: "none" }, { plan: "Was 31 Mar 2027" }],
		[{ plan: "amount", monthly: "4000" }, { monthly: "Was 31 Mar 2027" }],
		// ₹6,250 a month gives 4 months, so the date is the same one.
		[{ plan: "amount", monthly: "6250" }, {}],
	])("%j", (over, expected) => {
		expect(was(over)).toEqual(expected);
	});

	test("a first date", () => {
		expect(was({ plan: "date" }, FUND)).toEqual({ date: "Was no date" });
		expect(was({ plan: "amount", monthly: "10000" }, FUND)).toEqual({
			monthly: "Was no date",
		});
		expect(was({}, FUND)).toEqual({});
	});
});

describe("what the plan means (BR-F06-27)", () => {
	const page = GOLDEN_GOAL_LIST;
	const means = (
		over: Partial<FormValues>,
		{
			goal = null,
			items = page.items,
			kept = page.summary.keptMonthlyMinor,
			formats = f,
		}: {
			goal?: GoalItem | null;
			items?: readonly GoalItem[];
			kept?: number | null;
			formats?: typeof f;
		} = {},
	) => {
		const meaning = planMeaning(
			goal ? of(goal, over) : blank(over),
			goal,
			{ items, summary: { keptMonthlyMinor: kept } },
			formats,
		);
		return meaning && `${meaning.lead} ${meaning.rest}`.trim();
	};
	const KEPT = "You've kept about ₹61,391.50 a month lately.";
	/** Without the other Goals or what is kept. */
	const alone = { items: [], kept: null };

	test("nothing until the target is valid", () => {
		for (const target of ["", "0", "abc"]) expect(means({ target })).toBeNull();
	});

	test("golden Vacation, as it is", () => {
		expect(means({}, { goal: VACATION })).toBe(
			`₹6,250.00 a month from December, or ₹5,000.00 if you also add this month. ${KEPT}`,
		);
	});

	test("a new Goal beside golden Vacation", () => {
		// 60,000 over the 6 months from December, or 7 with November.
		expect(means({ target: "60000" })).toBe(
			`₹10,000.00 a month from December, or ₹8,571.43 if you also add this month. Your other Goals need ₹6,250.00 a month, so that's ₹16,250.00 in all. ${KEPT}`,
		);
	});

	test("this month's share is left out when it is 0", () => {
		// 5,000 today is already November's share of 35,000 over 7 months.
		expect(means({ target: "35000", opening: "5000" }, alone)).toBe(
			"₹5,000.00 a month from December.",
		);
		expect(means({ target: "35000", opening: "4999.99" }, alone)).toBe(
			"₹5,000.01 a month from December, or ₹0.01 if you also add this month.",
		);
	});

	test("in December it starts in January", () => {
		expect(
			means(
				{ target: "60000", date: "2027-06-30" },
				{ ...alone, formats: { ...f, today: "2026-12-29" } },
			),
		).toMatch(/^₹10,000\.00 a month from January, or /);
	});

	test("a date this month: what is left, by when", () => {
		expect(means({ target: "4000", date: "2026-11-30" }, alone)).toBe(
			"₹4,000.00 by 30 Nov.",
		);
		// It is no monthly amount, so nothing is added to the others' needs.
		expect(means({ target: "4000", date: "2026-11-30" })).toBe(
			`₹4,000.00 by 30 Nov. ${KEPT}`,
		);
	});

	test("a monthly amount: how long, and until when", () => {
		expect(
			means({ target: "80000", plan: "amount", monthly: "10000" }, alone),
		).toBe("8 months at ₹10,000.00, so you reach it by 31 Jul 2027.");
		expect(
			means({ target: "25000", plan: "amount", monthly: "25000" }, alone),
		).toBe("1 month at ₹25,000.00, so you reach it by 31 Dec 2026.");
	});

	test("beside the others the amount counts as typed", () => {
		// 3 months at 12,000 save 36,000 of 30,000: the sum still says 12,000.
		expect(means({ target: "30000", plan: "amount", monthly: "12000" })).toBe(
			`3 months at ₹12,000.00, so you reach it by 28 Feb 2027. Your other Goals need ₹6,250.00 a month, so that's ₹18,250.00 in all. ${KEPT}`,
		);
	});

	test.each(["", "0", "abc"])("a monthly amount of %j asks for one", (monthly) => {
		expect(means({ target: "80000", plan: "amount", monthly })).toBe(
			"Enter an amount to see the date.",
		);
	});

	test("over 360 months says nothing: the message does", () => {
		expect(
			means({ target: "360", plan: "amount", monthly: "1" }, alone),
		).toMatch(/^360 months at ₹1\.00/);
		expect(
			means({ target: "361", plan: "amount", monthly: "1" }, alone),
		).toBeNull();
	});

	test("no plan", () => {
		expect(means({ target: "80000", plan: "none" })).toBe(
			"No date and no monthly amount. Daybook shows when you'd reach it at your own pace.",
		);
	});

	test.each(["date", "amount", "none"] as const)(
		"already there, by %s",
		(plan) => {
			const reached =
				"You already have this much. It will be ready to mark as completed.";
			expect(means({ target: "5000", plan }, { goal: VACATION })).toBe(
				reached,
			);
			expect(means({ target: "4000", plan }, { goal: VACATION })).toBe(
				reached,
			);
			expect(means({ target: "5000", opening: "5000", plan })).toBe(reached);
			expect(means({ target: "5000.01", plan }, { goal: VACATION })).not.toBe(
				reached,
			);
		},
	);

	test("a date that passed: unchanged it says so, changed its message does", () => {
		const goal = goalItem("vacation", { record: { targetDate: "2026-10-31" } });
		expect(means({}, { goal })).toBe("Target date passed.");
		expect(means({ date: "2026-10-30" }, { goal })).toBeNull();
		expect(means({ target: "80000", date: "2056-12-01" })).toBeNull();
	});

	test("only other active, unlocked Goals with a date ahead count", () => {
		const need = (items: GoalItem[]) =>
			means({ target: "60000" }, { items, kept: null });
		const none =
			"₹10,000.00 a month from December, or ₹8,571.43 if you also add this month.";
		expect(need([FUND])).toBe(none);
		expect(need([goalItem("vacation", { item: { locked: true } })])).toBe(none);
		expect(need([goalItem("vacation", { record: { state: "archived" } })])).toBe(
			none,
		);
		expect(
			need([goalItem("vacation", { record: { targetDate: "2026-11-30" } })]),
		).toBe(none);
		expect(
			need([VACATION, goalItem("vacation", { record: { id: "other" } })]),
		).toContain("need ₹12,500.00 a month, so that's ₹22,500.00 in all.");
	});

	test.each([null, 0, -500])("kept %j a month is left out", (kept) => {
		expect(means({ target: "60000" }, { items: [], kept })).not.toContain(
			"You've kept",
		);
	});

	test("one paisa kept, or needed by another Goal, is still named", () => {
		expect(means({ target: "60000" }, { items: [], kept: 1 })).toContain(
			"You've kept about ₹0.01 a month lately.",
		);
		const small = goalItem("vacation", { item: { requiredMonthlyMinor: 1 } });
		expect(means({ target: "60000" }, { items: [small], kept: null })).toContain(
			"Your other Goals need ₹0.01 a month, so that's ₹10,000.01 in all.",
		);
	});

	test("an opening amount above the target counts as nothing", () => {
		expect(means({ target: "60000", opening: "60001" }, alone)).toBe(
			means({ target: "60000" }, alone),
		);
	});
});

describe("what is sent", () => {
	const ids = {
		id: "0192f1a0-0000-7000-8001-0000000000e1",
		openingId: "0192f1a0-0000-7000-8001-0000000000e2",
	};
	// 01:30 on 3 November in Kolkata, still the 2nd in UTC.
	const now = new Date("2026-11-02T20:00:42.123Z");

	test("New Goal", () => {
		expect(
			createBody(blank({ name: "Car", target: "80,000" }), { ...ids, now }, f),
		).toEqual({
			id: ids.id,
			name: "Car",
			targetMinor: 8000000,
			currency: "INR",
			targetDate: "2027-05-31",
			icon: "car",
			color: "orange",
			createdAt: "2026-11-02T20:00:42.123Z",
		});
	});

	test("with an opening amount, dated now in the profile's zone, in whole minutes", () => {
		expect(
			createBody(
				blank({ name: "Car", target: "80000", opening: "5000" }),
				{ ...ids, now },
				f,
			)?.opening,
		).toEqual({
			id: ids.openingId,
			amountMinor: 500000,
			occurredAt: "2026-11-02T20:00:00.000Z",
			occurredOn: "2026-11-03",
		});
	});

	test("an opening amount of one paisa is sent", () => {
		expect(
			createBody(
				blank({ name: "Car", target: "80000", opening: "0.01" }),
				{ ...ids, now },
				f,
			)?.opening?.amountMinor,
		).toBe(1);
	});

	test("by amount it sends the date; with no plan, null", () => {
		const date = (over: Partial<FormValues>) =>
			createBody(
				blank({ name: "Car", target: "80000", ...over }),
				{ ...ids, now },
				f,
			)?.targetDate;
		expect(date({ plan: "amount", monthly: "10000" })).toBe("2027-07-31");
		expect(date({ plan: "none" })).toBeNull();
	});

	test("without a target there is nothing to send", () => {
		expect(createBody(blank({ name: "Car" }), { ...ids, now }, f)).toBeNull();
	});

	test.each<[Partial<FormValues>, object | null]>([
		[{}, null],
		[{ name: "  Vacation " }, null],
		[{ target: "30000" }, null],
		[{ plan: "amount", monthly: "6250" }, null],
		[{ monthly: "5", opening: "5" }, null],
		[{ name: " Japan  trip " }, { name: "Japan  trip" }],
		[{ target: "40000" }, { targetMinor: 4000000, currency: "INR" }],
		[{ date: "2027-04-30" }, { targetDate: "2027-04-30" }],
		[{ plan: "none" }, { targetDate: null }],
		[{ look: { icon: "car", color: "teal" } }, { icon: "car" }],
		[{ look: { icon: "plane", color: "pink" } }, { color: "pink" }],
	])("Edit with %j sends %j", (over, body) => {
		const sent = editBody(of(VACATION, over), VACATION, f);
		expect(sent).toEqual(body);
		if (sent) expect(goalEditSchema.safeParse(sent).success).toBe(true);
	});

	test("a first date is sent alone", () => {
		expect(editBody(of(FUND, { plan: "date" }), FUND, f)).toEqual({
			targetDate: "2027-05-31",
		});
	});
});

describe("the server's messages", () => {
	test("each goes under its box", () => {
		expect(
			placeMessages(
				{
					name: "n",
					targetMinor: "t",
					targetDate: "d",
					"opening.amountMinor": "o",
				},
				"date",
			),
		).toEqual({
			fields: { name: "n", target: "t", date: "d", opening: "o" },
			line: null,
		});
	});

	test("the date goes under the box that gave it, and is the line without one", () => {
		const place = (plan: "amount" | "none") =>
			placeMessages({ targetDate: "d" }, plan);
		expect(place("amount")).toEqual({ fields: { monthly: "d" }, line: null });
		expect(place("none")).toEqual({ fields: {}, line: "d" });
	});

	test("the first of the rest is the form's own line", () => {
		expect(
			placeMessages(
				{ createdAt: "a", "opening.occurredOn": "b", name: "n" },
				"date",
			),
		).toEqual({ fields: { name: "n" }, line: "a" });
		expect(placeMessages({}, "date")).toEqual({ fields: {}, line: null });
	});
});

test("the opening amount's hint names unallocated savings only above 0", () => {
	expect(openingHint(8936300, f)).toBe(
		"Added today from your unallocated savings, ₹89,363.00.",
	);
	const none = "Added today from your unallocated savings.";
	expect(openingHint(0, f)).toBe(none);
	expect(openingHint(-1, f)).toBe(none);
	expect(openingHint(1, f)).toContain("₹0.01");
});
