import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { GoalBar } from "@/components/data/GoalBar";

function draw(percentTenths: number, className?: string) {
	const { container } = render(
		<GoalBar
			percentTenths={percentTenths}
			color="teal"
			{...(className ? { className } : {})}
		/>,
	);
	const bar = container.firstElementChild as HTMLElement;
	return { bar, fill: bar.querySelector<HTMLElement>('[data-part="fill"]') };
}

describe("GoalBar (BR-F06-18)", () => {
	test.each([
		["golden Vacation", 167, "16.7%"],
		["just short of the target", 999, "99.9%"],
		["the target exactly", 1000, "100%"],
		["112.0%, which stops at full", 1120, "100%"],
		["a huge excess", 9_999_999, "100%"],
	])("%s", (_what, tenths, width) => {
		expect(draw(tenths).fill?.style.width).toBe(width);
	});

	test.each([0, -50])("%i draws an empty track", (tenths) => {
		expect(draw(tenths).fill).toBeNull();
	});

	const addedIn = (bar: HTMLElement) =>
		bar.querySelector<HTMLElement>('[data-part="added"]');

	test("nothing is added unless it is said", () => {
		expect(addedIn(draw(167).bar)).toBeNull();
	});

	test("the smallest addition shows, and joins the fill", () => {
		const { container } = render(
			<GoalBar
				percentTenths={167}
				addedTenths={1}
				color="teal"
			/>,
		);
		expect(addedIn(container)?.style.width).toBe("0.1%");
		expect(container.querySelector('[data-part="fill"]')).toHaveClass(
			"rounded-l-full",
		);
	});

	test("the smallest progress still shows a sliver", () => {
		expect(draw(1).fill).toHaveClass("min-w-0.75");
	});

	test("takes the Goal's color on the track, and says nothing itself", () => {
		const { bar, fill } = draw(500);
		expect(fill?.style.background).toBe("var(--goal-teal)");
		expect(bar).toHaveClass("bg-track", "h-2", "overflow-hidden");
		expect(bar).toHaveAttribute("aria-hidden", "true");
		expect(bar).toHaveTextContent("");
	});

	test("the caller's height wins", () => {
		const { bar } = draw(500, "h-2.5");
		expect(bar).toHaveClass("h-2.5");
		expect(bar).not.toHaveClass("h-2");
	});
});

describe("GoalBar, what an amount would add (BR-F06-26)", () => {
	const parts = (percentTenths: number, addedTenths: number) => {
		const { container } = render(
			<GoalBar
				percentTenths={percentTenths}
				addedTenths={addedTenths}
				color="teal"
			/>,
		);
		return [...container.querySelectorAll<HTMLElement>("[data-part]")].map(
			(part) => [part.dataset["part"], part.style.width],
		);
	};

	test.each([
		["golden Vacation with 5,000.00 more", 167, 166, "16.7%", "16.6%"],
		["the rest of it", 400, 600, "40%", "60%"],
		["more than fits, which stops at full", 900, 500, "90%", "10%"],
	])("%s", (_name, now, added, filled, more) => {
		expect(parts(now, added)).toEqual([
			["fill", filled],
			["added", more],
		]);
	});

	test("from nothing, the added part stands alone", () => {
		expect(parts(0, 200)).toEqual([["added", "20%"]]);
	});

	test.each([
		["nothing", 167, 0],
		["less than nothing", 167, -50],
		["a bar that is full already", 1000, 300],
	])("%s adds no part", (_name, now, added) => {
		expect(parts(now, added)).toHaveLength(1);
	});

	test("the added part is hatched in the Goal's color", () => {
		const { container } = render(
			<GoalBar
				percentTenths={167}
				addedTenths={166}
				color="teal"
			/>,
		);
		const added = container.querySelector<HTMLElement>("[data-part=added]")!;
		expect(added.style.background).toContain("repeating-linear-gradient");
		expect(added.style.background).toContain("var(--goal-teal)");
	});
});
