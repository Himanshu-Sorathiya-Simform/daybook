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
