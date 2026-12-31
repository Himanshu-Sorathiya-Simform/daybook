import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { dashboardAnswer } from "../../lib/__tests__/fixtures";
import {
	DashboardMonthMenu,
	type DashboardMonthMenuProps,
} from "../DashboardMonthMenu";
import { monthGridRects } from "./helpers";

monthGridRects();

// F08 section 5: September 28,049, October 31,168 and November 18,420.
const MONTHS = dashboardAnswer().months;

function renderMenu(props: Partial<DashboardMonthMenuProps> = {}) {
	const onPick = vi.fn();
	const close = vi.fn();
	const view = render(
		<DashboardMonthMenu
			value="2026-10"
			current="2026-11"
			earliest="2026-09"
			months={MONTHS}
			isLoading={false}
			currency="INR"
			numberLocale="hi-IN-u-nu-latn"
			dateLocale="en-IN"
			onPick={onPick}
			close={close}
			{...props}
		/>,
	);
	return { ...view, onPick, close, user: userEvent.setup() };
}

const option = (name: string) => screen.getByRole("option", { name });

describe("the figures (BR-F08-32, AC-F08-25)", () => {
	test("each month with spending shows it in whole units", () => {
		renderMenu();
		expect(option("September 2026, ₹28,049")).toBeVisible();
		expect(option("October 2026, ₹31,168")).toBeVisible();
	});

	test("the current month is named this month, with its spending to date", () => {
		renderMenu();
		expect(option("November 2026, this month, ₹18,420")).toBeVisible();
	});

	test("never writes '· to date' beside a figure, which does not fit a cell (D-646)", () => {
		const { container } = renderMenu();
		expect(container).not.toHaveTextContent("to date");
	});

	test("a month the answer has no figure for shows its name alone", () => {
		renderMenu();
		const august = option("August 2026");
		expect(august.children[0]).toHaveTextContent(/^Aug$/);
		expect(august.children[2]).toBeEmptyDOMElement();
	});

	test("a month with no spending reads zero, not nothing", () => {
		renderMenu({
			months: [{ month: "2026-09", outMinor: 0 }],
		});
		expect(option("September 2026, ₹0")).toBeVisible();
	});

	test("a refund month, whose spending is below zero, keeps its minus", () => {
		renderMenu({ months: [{ month: "2026-09", outMinor: -150000 }] });
		expect(option("September 2026, −₹1,500")).toBeVisible();
	});

	test("rounds to a whole unit, half away from zero", () => {
		renderMenu({ months: [{ month: "2026-09", outMinor: 2804950 }] });
		expect(option("September 2026, ₹28,050")).toBeVisible();
	});

	test("lakhs group the Indian way", () => {
		renderMenu({ months: [{ month: "2026-09", outMinor: 18242000 }] });
		expect(option("September 2026, ₹1,82,420")).toBeVisible();
	});

	test("figures follow the number locale", () => {
		renderMenu({ numberLocale: "de-DE" });
		expect(option("October 2026, 31.168\u00a0₹")).toBeVisible();
	});

	test("figures follow the currency's exponent: yen has none", () => {
		renderMenu({
			currency: "JPY",
			numberLocale: "en-US",
			months: [{ month: "2026-10", outMinor: 31168 }],
		});
		expect(option("October 2026, ¥31,168")).toBeVisible();
	});

	test("figures follow the currency's exponent: dinars have three, so 31.568 rounds to 32", () => {
		renderMenu({
			currency: "KWD",
			numberLocale: "en-IN",
			months: [{ month: "2026-10", outMinor: 31568 }],
		});
		expect(option("October 2026, KWD\u00a032")).toBeVisible();
	});

	test("names follow the date locale", () => {
		renderMenu({ dateLocale: "de-DE" });
		expect(option("Oktober 2026, ₹31,168")).toBeVisible();
	});
});

describe("while the figures load, and without them (section 6)", () => {
	const bars = () =>
		document.querySelectorAll(
			'[role=option] > span:nth-child(3) [aria-hidden="true"]',
		);

	test("every month holds a skeleton bar while no answer has come", () => {
		renderMenu({ months: undefined, isLoading: true });
		expect(bars()).toHaveLength(12);
		expect(option("October 2026")).toBeVisible();
	});

	test("an answer in hand shows its figures even while the next month loads", () => {
		renderMenu({ isLoading: true });
		expect(bars()).toHaveLength(0);
		expect(option("October 2026, ₹31,168")).toBeVisible();
	});

	test("with no answer and none on its way, the months show without figures", () => {
		renderMenu({ months: undefined, isLoading: false });
		expect(bars()).toHaveLength(0);
		expect(option("October 2026")).toBeVisible();
	});
});

describe("the range (BR-F08-01, BR-F08-32)", () => {
	test("months before the first Transaction and after the current one are disabled", () => {
		renderMenu();
		for (const name of ["August 2026", "January 2026", "December 2026"]) {
			expect(option(name)).toHaveAttribute("aria-disabled", "true");
		}
		for (const name of [
			"September 2026, ₹28,049",
			"October 2026, ₹31,168",
			"November 2026, this month, ₹18,420",
		]) {
			expect(option(name)).not.toHaveAttribute("aria-disabled");
		}
	});

	test("the month shown is selected", () => {
		renderMenu();
		expect(option("October 2026, ₹31,168")).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(option("September 2026, ₹28,049")).toHaveAttribute(
			"aria-selected",
			"false",
		);
	});

	test("with no first month known, nothing before the month shown can be chosen", () => {
		renderMenu({ earliest: null });
		expect(option("September 2026, ₹28,049")).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		expect(option("October 2026, ₹31,168")).not.toHaveAttribute("aria-disabled");
	});

	test("a month shown before the first Transaction stays selected, though it cannot be chosen again (D-645)", () => {
		renderMenu({ value: "2026-08" });
		const august = option("August 2026");
		expect(august).toHaveAttribute("aria-selected", "true");
		expect(august).toHaveAttribute("aria-disabled", "true");
	});

	test("Previous year is disabled in the first year, and Next year in the current one", () => {
		renderMenu();
		expect(
			screen.getByRole("button", { name: "Previous year" }),
		).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByRole("button", { name: "Next year" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
	});

	test("an earlier first month opens earlier years", async () => {
		const { user } = renderMenu({ earliest: "2024-03" });
		await user.click(screen.getByRole("button", { name: "Previous year" }));
		expect(option("November 2025")).not.toHaveAttribute("aria-disabled");
		expect(option("January 2025")).not.toHaveAttribute("aria-disabled");
		await user.click(screen.getByRole("button", { name: "Previous year" }));
		expect(option("February 2024")).toHaveAttribute("aria-disabled", "true");
		expect(option("March 2024")).not.toHaveAttribute("aria-disabled");
	});
});

describe("choosing (BR-F08-32)", () => {
	test("choosing a month shows it and closes the menu", async () => {
		const { user, onPick, close } = renderMenu();
		await user.click(option("September 2026, ₹28,049"));
		expect(onPick).toHaveBeenCalledExactlyOnceWith("2026-09");
		expect(close).toHaveBeenCalledTimes(1);
	});

	test("choosing the month shown is a choice of it again, not a clear", async () => {
		const { user, onPick, close } = renderMenu();
		await user.click(option("October 2026, ₹31,168"));
		expect(onPick).toHaveBeenCalledExactlyOnceWith("2026-10");
		expect(close).toHaveBeenCalledTimes(1);
	});

	test("a disabled month cannot be chosen", async () => {
		const { user, onPick, close } = renderMenu();
		await user.click(option("December 2026"));
		await user.click(option("August 2026"));
		expect(onPick).not.toHaveBeenCalled();
		expect(close).not.toHaveBeenCalled();
	});

	test("This month shows the current month and closes the menu", async () => {
		const { user, onPick, close } = renderMenu();
		await user.click(screen.getByRole("button", { name: "This month" }));
		expect(onPick).toHaveBeenCalledExactlyOnceWith("2026-11");
		expect(close).toHaveBeenCalledTimes(1);
	});

	test("the keyboard chooses: arrows move, Enter chooses", async () => {
		const { user, onPick, close } = renderMenu();
		await act(async () => {});
		expect(option("October 2026, ₹31,168")).toHaveFocus();
		await user.keyboard("{ArrowRight}");
		expect(option("November 2026, this month, ₹18,420")).toHaveFocus();
		await user.keyboard("{Enter}");
		expect(onPick).toHaveBeenCalledExactlyOnceWith("2026-11");
		expect(close).toHaveBeenCalledTimes(1);
	});

	test("the arrows skip months that cannot be chosen", async () => {
		const { user } = renderMenu({ value: "2026-09" });
		await act(async () => {});
		await user.keyboard("{ArrowLeft}");
		expect(option("September 2026, ₹28,049")).toHaveFocus();
	});

	test("Escape is left to the popover holding the menu: it neither chooses nor clears", async () => {
		const { user, onPick, close } = renderMenu();
		await act(async () => {});
		await user.keyboard("{Escape}");
		expect(onPick).not.toHaveBeenCalled();
		expect(close).not.toHaveBeenCalled();
		expect(option("October 2026, ₹31,168")).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});
});

describe("the note under the grid (BR-F08-32)", () => {
	test("says why months cannot be chosen, with This month beside it", () => {
		renderMenu();
		expect(
			screen.getByText(
				"Months before your first Transaction and future months can't be chosen.",
			),
		).toBeVisible();
		expect(screen.getByRole("button", { name: "This month" })).toBeVisible();
	});
});

test("This month is a small outlined button", () => {
	renderMenu();
	expect(screen.getByRole("button", { name: "This month" })).toHaveClass(
		"h-8",
		"border-line-strong",
	);
});
