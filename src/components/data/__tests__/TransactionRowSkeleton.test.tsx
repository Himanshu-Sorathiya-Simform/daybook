import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { TransactionRow } from "../TransactionRow";
import { TransactionRowSkeleton } from "../TransactionRowSkeleton";

const root = (container: HTMLElement) => container.firstElementChild as HTMLElement;

describe("TransactionRowSkeleton (section 6)", () => {
	test("is a comfortable row by default: 54px, with the medium avatar", () => {
		const { container } = render(<TransactionRowSkeleton />);
		expect(root(container)).toHaveClass("h-13.5");
		expect(root(container)).toHaveAttribute("data-density", "comfortable");
		expect(container.querySelector(".rounded-full")).toHaveClass("size-9");
	});

	test("compact is 46px, with the small avatar", () => {
		const { container } = render(<TransactionRowSkeleton density="compact" />);
		expect(root(container)).toHaveClass("h-11.5");
		expect(root(container)).toHaveAttribute("data-density", "compact");
		expect(container.querySelector(".rounded-full")).toHaveClass("size-7");
	});

	test("has the real row's parts: an avatar, two text lines and an amount", () => {
		const { container } = render(<TransactionRowSkeleton />);
		expect(container.querySelectorAll("span")).toHaveLength(4);
		expect(container.querySelectorAll(".rounded-full")).toHaveLength(1);
	});

	test("is as tall as the row it stands for, in each density", () => {
		for (const density of ["comfortable", "compact"] as const) {
			const skeleton = render(<TransactionRowSkeleton density={density} />);
			const real = render(
				<TransactionRow
					title="Swiggy"
					when="10:15 pm"
					amountMinor={-64000}
					currency="INR"
					numberLocale="hi-IN-u-nu-latn"
					density={density}
				/>,
			);
			const height = (node: HTMLElement) =>
				[...node.classList].find((name) => /^h-/.test(name));
			expect(height(root(skeleton.container))).toBe(
				height(root(real.container)),
			);
		}
	});

	test("its avatar is the real avatar's size, in each density", () => {
		for (const density of ["comfortable", "compact"] as const) {
			const skeleton = render(<TransactionRowSkeleton density={density} />);
			const real = render(
				<TransactionRow
					title="Swiggy"
					payee="Swiggy"
					when="10:15 pm"
					amountMinor={-64000}
					currency="INR"
					numberLocale="hi-IN-u-nu-latn"
					density={density}
				/>,
			);
			const size = (node: Element | null) =>
				[...(node?.classList ?? [])].find((name) => /^size-/.test(name));
			expect(size(skeleton.container.querySelector(".rounded-full"))).toBe(
				size(real.container.querySelector(".rounded-full")),
			);
		}
	});

	test("says nothing to a screen reader: every bar is hidden", () => {
		const { container } = render(<TransactionRowSkeleton />);
		expect(container).toHaveTextContent("");
		for (const bar of container.querySelectorAll("span")) {
			expect(bar).toHaveAttribute("aria-hidden", "true");
		}
	});

	test("takes a className", () => {
		const { container } = render(<TransactionRowSkeleton className="probe" />);
		expect(root(container)).toHaveClass("probe");
	});

	test("never shrinks its avatar or amount, so a long line cannot squeeze them", () => {
		const { container } = render(<TransactionRowSkeleton />);
		expect(container.querySelector(".rounded-full")).toHaveClass("shrink-0");
		expect(container.querySelectorAll(".shrink-0")).toHaveLength(2);
	});
});
