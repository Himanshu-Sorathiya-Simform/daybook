import { describe, expect, test } from "vitest";

import { GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import { BLANK, goalIdeas, threeMonthsMinor } from "../ideas";

const f = GOLDEN_FORMATS;
const ideas = (spentMonthlyMinor: number | null, formats = f) =>
	goalIdeas({ spentMonthlyMinor }, formats);

describe("three months of spending (F06 section 5)", () => {
	test("golden's 29,608.50 a month is 90,000.00", () => {
		expect(threeMonthsMinor(2960850, "INR")).toBe(9000000);
	});

	test.each([
		// [spent a month, target], in paise
		[1, 3],
		[3, 9],
		[4, 20],
		[33, 100],
		[34, 200],
		[1000000, 3000000],
		[1000001, 4000000],
		[3333333, 10000000],
		[3333334, 20000000],
	])("%i a month gives %i", (spent, target) => {
		expect(threeMonthsMinor(spent, "INR")).toBe(target);
	});

	test.each([null, 0, -1, -2960850])("%j gives none", (spent) => {
		expect(threeMonthsMinor(spent, "INR")).toBeNull();
	});

	test("the largest target is given, and one above it is not", () => {
		// INR's largest amount is 99,99,99,999.99.
		expect(threeMonthsMinor(26666666666, "INR")).toBe(80000000000);
		expect(threeMonthsMinor(30000000000, "INR")).toBe(90000000000);
		expect(threeMonthsMinor(30000000001, "INR")).toBeNull();
		expect(threeMonthsMinor(Number.MAX_SAFE_INTEGER, "INR")).toBeNull();
	});
});

describe("the empty page's ideas (BR-F06-45)", () => {
	test("golden's four, in order", () => {
		expect(ideas(2960850).map(({ title, detail }) => [title, detail])).toEqual([
			["Emergency fund", "3 months of your spending, about ₹90,000"],
			["Vacation", "A trip with a date"],
			["Car", "A bigger target, by what you can save"],
			["Something else", "Start from blank"],
		]);
	});

	test("what each fills the form in with", () => {
		expect(ideas(2960850).map(({ preset }) => preset)).toEqual([
			{
				name: "Emergency fund",
				look: { icon: "shield", color: "blue" },
				plan: "none",
				targetMinor: 9000000,
				targetNote:
					"You spend about ₹29,608.50 a month. This is 3 months, rounded up.",
			},
			{
				name: "Vacation",
				look: { icon: "plane", color: "teal" },
				plan: "date",
				targetMinor: null,
				targetNote: null,
			},
			{
				name: "Car",
				look: { icon: "car", color: "orange" },
				plan: "amount",
				targetMinor: null,
				targetNote: null,
			},
			BLANK,
		]);
	});

	test("Something else shows the default icon, and leaves it to the name", () => {
		const blank = ideas(null)[3];
		expect(blank?.look).toEqual({ icon: "piggy-bank", color: "blue" });
		expect(blank?.preset.look).toBeNull();
		expect(blank?.preset.name).toBe("");
	});

	test.each([null, 0, -500])(
		"spending of %j: no figure and no target",
		(spent) => {
			const [fund] = ideas(spent);
			expect(fund?.detail).toBe("3 months of your spending");
			expect(fund?.preset).toMatchObject({
				name: "Emergency fund",
				targetMinor: null,
				targetNote: null,
			});
		},
	);

	test("in a currency without decimals", () => {
		const [fund] = ideas(29608, {
			...f,
			currency: "JPY",
			numberLocale: "en-US",
		});
		expect(fund?.detail).toBe("3 months of your spending, about ¥90,000");
		expect(fund?.preset.targetNote).toContain("about ¥29,608 a month");
	});
});
