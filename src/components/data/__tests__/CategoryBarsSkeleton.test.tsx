import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import {
	CATEGORY_ROW,
	CATEGORY_ROW_HEIGHT,
	CATEGORY_TOTAL,
	CategoryBars,
} from "../CategoryBars";
import { CategoryBarsSkeleton } from "../CategoryBarsSkeleton";
import { CategoryTagSkeleton } from "../CategoryTagSkeleton";

describe("CategoryBarsSkeleton (section 6)", () => {
	test("draws 5 rows and a total row, all hidden from screen readers", () => {
		const { container } = render(<CategoryBarsSkeleton />);
		expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
		expect(container.querySelectorAll("li")).toHaveLength(5);
		expect(screen.queryByRole("link")).toBeNull();
	});

	test("takes a number of rows", () => {
		const { container } = render(<CategoryBarsSkeleton rows={3} />);
		expect(container.querySelectorAll("li")).toHaveLength(3);
	});

	test("each row is on the bars' own grid, at the bars' row height", () => {
		const { container } = render(<CategoryBarsSkeleton />);
		const row = container.querySelector("li > div")!;
		expect(row.className).toBe(`${CATEGORY_ROW} ${CATEGORY_ROW_HEIGHT}`);
		expect(row.children).toHaveLength(4);
	});

	test("the total row is under the bars' rule, on the same grid", () => {
		const { container } = render(<CategoryBarsSkeleton />);
		const total = container.querySelector("ul")!.nextElementSibling!;
		expect(total.className).toContain(CATEGORY_ROW);
		expect(total.className).toContain(CATEGORY_TOTAL);
		expect(total.children).toHaveLength(4);
	});

	test("it is drawn from the same classes as the real bars, so their rows are the same shape", () => {
		const real = render(
			<CategoryBars
				items={[{ category: "food", minor: 100 }]}
				currency="INR"
				numberLocale="hi-IN-u-nu-latn"
				totalLabel="Total"
				negativeNote="x"
			/>,
		);
		const realRow = real.container.querySelector("li > div")!;
		real.unmount();
		const fake = render(<CategoryBarsSkeleton rows={1} />);
		const fakeRow = fake.container.querySelector("li > div")!;
		expect(realRow.className).toContain(CATEGORY_ROW);
		expect(fakeRow.className).toContain(CATEGORY_ROW);
		expect(fakeRow.children).toHaveLength(realRow.children.length);
	});

	test("the bars are of different lengths, a long one and shorter ones", () => {
		const { container } = render(<CategoryBarsSkeleton />);
		const widths = [...container.querySelectorAll("li > div")].map((row) =>
			[...row.children[1]!.classList].find((name) => /^w-/.test(name)),
		);
		expect(widths).toEqual(["w-full", "w-1/3", "w-1/6", "w-[12%]", "w-[10%]"]);
	});

	test("takes a className", () => {
		const { container } = render(<CategoryBarsSkeleton className="probe" />);
		expect(container.firstElementChild).toHaveClass("probe");
	});
});

describe("the lines of CategoryBarsSkeleton", () => {
	/** A line's text size and its bar's width. */
	const line = (node: Element) => [
		[...node.classList].find((name) => /^text-/.test(name)),
		[...node.firstElementChild!.classList].find((name) => /^w-/.test(name)),
	];

	test("a row's amount and share stand in their own text sizes", () => {
		const { container } = render(<CategoryBarsSkeleton rows={1} />);
		const [, , amount, share] = container.querySelector("li > div")!.children;
		expect(line(amount!)).toEqual(["text-body", "w-20"]);
		expect(line(share!)).toEqual(["text-caption", "w-8"]);
	});

	test("the total's name, amount and share do too", () => {
		const { container } = render(<CategoryBarsSkeleton />);
		const total = container.querySelector("ul")!.nextElementSibling!;
		const [name, , amount, share] = total.children;
		expect(line(name!)).toEqual(["text-body", "w-12"]);
		expect(line(amount!)).toEqual(["text-body", "w-20"]);
		expect(line(share!)).toEqual(["text-caption", "w-8"]);
	});
});

describe("CategoryTagSkeleton", () => {
	test("is an icon's square of 18 px and a name's bar on a line of the tag's text size, hidden", () => {
		const { container } = render(<CategoryTagSkeleton />);
		const tag = container.firstElementChild!;
		expect(tag).toHaveAttribute("aria-hidden", "true");
		expect(tag).toHaveClass("text-body", "h-lh", "items-center");
		expect(tag.children).toHaveLength(2);
		expect(tag.children[0]).toHaveClass("size-4.5");
		expect(tag.children[1]).toHaveClass("w-24");
	});

	test("takes a width for the name and a className", () => {
		const { container } = render(
			<CategoryTagSkeleton
				width="w-40"
				className="probe"
			/>,
		);
		expect(container.firstElementChild).toHaveClass("probe");
		expect(container.firstElementChild?.children[1]).toHaveClass("w-40");
	});
});
