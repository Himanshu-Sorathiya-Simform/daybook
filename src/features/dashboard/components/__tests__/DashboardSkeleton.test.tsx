import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { DashboardSkeleton } from "../DashboardSkeleton";

describe("DashboardSkeleton (section 6)", () => {
	test("is one busy status, named for what loads", () => {
		render(<DashboardSkeleton />);
		const status = screen.getByRole("status", { name: "Loading the Dashboard" });
		expect(status).toHaveAttribute("aria-busy", "true");
	});

	test("says nothing else to a screen reader: every bar is hidden", () => {
		const { container } = render(<DashboardSkeleton />);
		expect(container).toHaveTextContent("");
		const bars = container.querySelectorAll("span");
		expect(bars.length).toBeGreaterThan(0);
		for (const bar of bars) expect(bar).toHaveAttribute("aria-hidden", "true");
	});

	test("holds the summary's place in one section, so nothing shifts when it arrives", () => {
		const { container } = render(<DashboardSkeleton />);
		expect(container.querySelectorAll("section")).toHaveLength(1);
	});

	test("has no controls to reach", () => {
		render(<DashboardSkeleton />);
		expect(screen.queryAllByRole("button")).toHaveLength(0);
		expect(screen.queryAllByRole("link")).toHaveLength(0);
	});
});
