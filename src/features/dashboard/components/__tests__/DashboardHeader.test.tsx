import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { dashboardAnswer } from "../../lib/__tests__/fixtures";
import { DashboardHeader, type DashboardHeaderProps } from "../DashboardHeader";
import { monthGridRects } from "./helpers";

monthGridRects();

function renderHeader(props: Partial<DashboardHeaderProps> = {}) {
	const onMonthChange = vi.fn();
	const view = render(
		<DashboardHeader
			month="2026-10"
			current="2026-11"
			earliest="2026-09"
			months={dashboardAnswer().months}
			isLoadingMonths={false}
			currency="INR"
			dateLocale="en-IN"
			numberLocale="hi-IN-u-nu-latn"
			asOf={null}
			onMonthChange={onMonthChange}
			{...props}
		/>,
	);
	return { ...view, onMonthChange, user: userEvent.setup() };
}

const previous = () => screen.getByRole("button", { name: "Previous month" });
const next = () => screen.getByRole("button", { name: "Next month" });
const isDisabled = (element: HTMLElement) =>
	element.getAttribute("aria-disabled") === "true";

describe("the title and the month control (BR-F08-01)", () => {
	test("the page's one heading is Dashboard", () => {
		renderHeader();
		expect(
			screen.getByRole("heading", { level: 1, name: "Dashboard" }),
		).toBeVisible();
		expect(screen.getAllByRole("heading")).toHaveLength(1);
	});

	test("a past month reads as itself", () => {
		renderHeader({ month: "2026-10" });
		expect(screen.getByRole("button", { name: "October 2026" })).toBeVisible();
	});

	test("the current month reads to date (PER-3)", () => {
		renderHeader({ month: "2026-11" });
		expect(
			screen.getByRole("button", { name: "November 2026 · to date" }),
		).toBeVisible();
	});

	test("the month is written in the profile's date locale", () => {
		renderHeader({ dateLocale: "de-DE" });
		expect(screen.getByRole("button", { name: "Oktober 2026" })).toBeVisible();
	});

	test("the month is a button that opens a dialog", () => {
		renderHeader();
		expect(screen.getByRole("button", { name: "October 2026" })).toHaveAttribute(
			"aria-haspopup",
			"dialog",
		);
	});
});

describe("the arrows (BR-F08-01, AC-F08-25)", () => {
	test("both work in the middle of the range", () => {
		renderHeader({ month: "2026-10" });
		expect(isDisabled(previous())).toBe(false);
		expect(isDisabled(next())).toBe(false);
	});

	test("Previous stops at the first month with a Transaction", () => {
		renderHeader({ month: "2026-09" });
		expect(isDisabled(previous())).toBe(true);
		expect(isDisabled(next())).toBe(false);
	});

	test("Next stops at the current month", () => {
		renderHeader({ month: "2026-11" });
		expect(isDisabled(next())).toBe(true);
		expect(isDisabled(previous())).toBe(false);
	});

	test("a user with one month of data has neither", () => {
		renderHeader({ month: "2026-11", earliest: "2026-11" });
		expect(isDisabled(previous())).toBe(true);
		expect(isDisabled(next())).toBe(true);
	});

	test("a month before the first Transaction can go forward only (D-645)", () => {
		renderHeader({ month: "2026-08" });
		expect(isDisabled(previous())).toBe(true);
		expect(isDisabled(next())).toBe(false);
	});

	test("without an answer to say where the first month is, Previous waits", () => {
		renderHeader({ earliest: null, months: undefined });
		expect(isDisabled(previous())).toBe(true);
		expect(isDisabled(next())).toBe(false);
	});

	test("Previous asks for the month before, and Next the month after", async () => {
		const { user, onMonthChange } = renderHeader({ month: "2026-10" });
		await user.click(previous());
		expect(onMonthChange).toHaveBeenLastCalledWith("2026-09");
		await user.click(next());
		expect(onMonthChange).toHaveBeenLastCalledWith("2026-11");
	});

	test("the arrows cross a year: January's Previous is December of the year before", async () => {
		const { user, onMonthChange } = renderHeader({
			month: "2026-01",
			earliest: "2025-01",
		});
		await user.click(previous());
		expect(onMonthChange).toHaveBeenLastCalledWith("2025-12");
	});

	test("December's Next is January, when the current month allows", async () => {
		const { user, onMonthChange } = renderHeader({
			month: "2025-12",
			current: "2026-03",
			earliest: "2025-01",
		});
		await user.click(next());
		expect(onMonthChange).toHaveBeenLastCalledWith("2026-01");
	});

	test("a disabled arrow asks for nothing, by pointer or key", async () => {
		const { user, onMonthChange } = renderHeader({ month: "2026-09" });
		await user.click(previous());
		previous().focus();
		await user.keyboard("{Enter}");
		expect(onMonthChange).not.toHaveBeenCalled();
	});

	test("a disabled arrow stays focusable, so a keyboard user keeps their place", () => {
		renderHeader({ month: "2026-09" });
		previous().focus();
		expect(previous()).toHaveFocus();
	});
});

describe("as of, while offline (section 10)", () => {
	test("shows beside the title", () => {
		renderHeader({ asOf: "as of 2:05 pm" });
		expect(screen.getByText("as of 2:05 pm")).toBeVisible();
	});

	test("shows nothing online", () => {
		renderHeader({ asOf: null });
		expect(screen.queryByText(/as of/)).toBeNull();
	});
});

describe("the month menu opens from the month (BR-F08-32)", () => {
	test("shows the year's figures", async () => {
		const { user } = renderHeader();
		await user.click(screen.getByRole("button", { name: "October 2026" }));
		const menu = await screen.findByRole("dialog", { name: "Choose a month" });
		expect(menu).toBeVisible();
		expect(
			screen.getByRole("option", { name: "September 2026, ₹28,049" }),
		).toBeVisible();
		expect(
			screen.getByRole("option", {
				name: "November 2026, this month, ₹18,420",
			}),
		).toBeVisible();
	});

	test("choosing a month reports it and closes the menu", async () => {
		const { user, onMonthChange } = renderHeader();
		await user.click(screen.getByRole("button", { name: "October 2026" }));
		await user.click(
			await screen.findByRole("option", { name: "September 2026, ₹28,049" }),
		);
		expect(onMonthChange).toHaveBeenCalledExactlyOnceWith("2026-09");
		expect(screen.queryByRole("dialog", { name: "Choose a month" })).toBeNull();
	});

	test("This month reports the current month", async () => {
		const { user, onMonthChange } = renderHeader();
		await user.click(screen.getByRole("button", { name: "October 2026" }));
		await user.click(await screen.findByRole("button", { name: "This month" }));
		expect(onMonthChange).toHaveBeenCalledExactlyOnceWith("2026-11");
	});

	test("Escape closes it without choosing, and focus returns to the month", async () => {
		const { user, onMonthChange } = renderHeader();
		const month = screen.getByRole("button", { name: "October 2026" });
		await user.click(month);
		await screen.findByRole("dialog", { name: "Choose a month" });
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("dialog", { name: "Choose a month" })).toBeNull();
		expect(onMonthChange).not.toHaveBeenCalled();
		// Focus returns to the trigger a tick after the popover closes.
		await waitFor(() => expect(month).toHaveFocus());
	});

	test("the menu holds the first and current months as its range", async () => {
		const { user } = renderHeader({ month: "2026-10" });
		await user.click(screen.getByRole("button", { name: "October 2026" }));
		const august = await screen.findByRole("option", { name: "August 2026" });
		expect(august).toHaveAttribute("aria-disabled", "true");
		expect(
			screen.getByRole("option", { name: "December 2026" }),
		).toHaveAttribute("aria-disabled", "true");
	});
});
