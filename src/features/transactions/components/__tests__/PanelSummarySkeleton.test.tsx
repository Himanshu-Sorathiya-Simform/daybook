import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { PanelSummarySkeleton } from "../PanelSummarySkeleton";

describe("PanelSummarySkeleton (BR-F03-71)", () => {
	test("is one busy status named Loading the summary", () => {
		render(<PanelSummarySkeleton />);
		expect(
			screen.getByRole("status", { name: "Loading the summary" }),
		).toHaveAttribute("aria-busy", "true");
	});

	test("holds every fixed word of the real panel in place", () => {
		render(<PanelSummarySkeleton />);
		const status = screen.getByRole("status");
		for (const text of [
			"This list",
			"Out by category",
			"Top payees by Out",
			"Select a Transaction to see it here. Up and down arrows move, Enter opens.",
		]) {
			expect(within(status).getByText(text)).toBeVisible();
		}
	});

	test("draws five category rows and four payee rows, as bars in the real grid", () => {
		const { container } = render(<PanelSummarySkeleton />);
		expect(container.querySelectorAll(".grid-cols-subgrid")).toHaveLength(5);
		expect(container.querySelectorAll(".h-9")).toHaveLength(4);
	});

	test("has no figure, button or list to read", () => {
		render(<PanelSummarySkeleton />);
		expect(screen.queryByRole("button")).toBeNull();
		expect(screen.queryByRole("list")).toBeNull();
		expect(screen.queryByText(/₹/)).toBeNull();
	});

	test("the bars are hidden from screen readers", () => {
		const { container } = render(<PanelSummarySkeleton />);
		for (const bar of container.querySelectorAll(".bg-track")) {
			expect(bar.closest("[aria-hidden=true]") ?? bar).toHaveAttribute(
				"aria-hidden",
				"true",
			);
		}
	});

	test("takes extra classes for its root", () => {
		render(<PanelSummarySkeleton className="extra" />);
		expect(screen.getByRole("status")).toHaveClass("extra", "flex-col");
	});
});

/** Each line's text style and its bar's width, in order. */
const lines = (container: HTMLElement) =>
	[...container.querySelectorAll(".h-lh")].map((line) => [
		/text-\S+/.exec(line.className)?.[0],
		/(?:^| )(w-\S+)/.exec(line.firstElementChild!.className)?.[1],
	]);

test("every line stands at the size and about the width of what it waits for", () => {
	const { container } = render(<PanelSummarySkeleton />);
	const repeat = (times: number, rows: string[][]) =>
		Array.from({ length: times }, () => rows).flat();
	expect(lines(container)).toEqual([
		["text-heading", "w-40"],
		["text-caption", "w-32"],
		...repeat(5, [
			["text-body", "w-20"],
			["text-body", "w-16"],
		]),
		...repeat(4, [
			["text-body", "w-28"],
			["text-body", "w-20"],
		]),
	]);
});

test("the category bars get shorter, as the real ones do", () => {
	const { container } = render(<PanelSummarySkeleton />);
	expect(
		[...container.querySelectorAll(".rounded-bar")].map(
			(bar) => /(?:^| )(w-\S+)/.exec(bar.className)?.[1],
		),
	).toEqual(["w-full", "w-4/5", "w-3/5", "w-2/5", "w-1/4"]);
});
