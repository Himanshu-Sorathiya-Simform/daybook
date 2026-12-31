import { onlineManager } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";

import { HeatmapWidget } from "../HeatmapWidget";
import { InRouter, routerFake } from "./helpers";

afterEach(() => {
	vi.restoreAllMocks();
	onlineManager.setOnline(true);
});

function show() {
	const router = routerFake();
	render(
		<InRouter
			pathname="/dashboard"
			router={router}
		>
			<HeatmapWidget />
		</InRouter>,
	);
	return { router, user: userEvent.setup() };
}

describe("Calendar heat map for a Free user (BR-F08-34, D-634, D-642, D-652, AC-F08-34)", () => {
	test("is P4's locked card with its feature line and sample picture", () => {
		show();
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
		expect(
			screen.getByText("See every day of spending on a calendar heat map."),
		).toBeVisible();
		expect(
			screen.getByRole("img", { name: "Sample picture, not your data" }),
		).toBeVisible();
	});

	test("Upgrade opens Billing with where it came from", async () => {
		const { router, user } = show();
		await user.click(screen.getByRole("button", { name: "Upgrade" }));
		expect(router.push).toHaveBeenCalledExactlyOnceWith(
			"/settings/billing?from=analytics.heatmap.view",
		);
	});

	test("Compare plans opens the plan table on Billing", () => {
		show();
		expect(screen.getByRole("link", { name: "Compare plans" })).toHaveAttribute(
			"href",
			"/settings/billing#compare",
		);
	});

	test("offline it reads Connect to upgrade and cannot be pressed", async () => {
		vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
		show();
		act(() => {
			window.dispatchEvent(new Event("offline"));
		});
		const button = screen.getByRole("button", { name: "Connect to upgrade" });
		expect(button).toHaveAttribute("aria-disabled", "true");
		expect(screen.queryByRole("button", { name: "Upgrade" })).toBeNull();
	});

	test("fills its box and keeps the sample inside it", () => {
		show();
		expect(
			screen.getByText("Part of Daybook Premium").parentElement,
		).toHaveClass("h-full", "overflow-hidden");
	});

	test("sends no request for the map", () => {
		const fetch = vi.spyOn(globalThis, "fetch");
		show();
		expect(fetch).not.toHaveBeenCalled();
	});
});

test("the sample picture is five weeks of days", () => {
	show();
	const sample = screen.getByRole("img", {
		name: "Sample picture, not your data",
	});
	expect(sample.querySelectorAll(".grid-cols-7 > div")).toHaveLength(35);
});
