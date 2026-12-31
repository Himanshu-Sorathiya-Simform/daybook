import { render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/components/charts/Chart", () => import("./chartStub"));

import { AppProviders } from "@/components/app/AppProviders";
import { ok, route, testClient, testNetwork } from "@/hooks/__tests__/helpers";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import type { ListAnswer } from "@/lib/transactions/answers";
import {
	amazonCharge,
	dashboardAnswer,
	dayAnswer,
	novemberAnswer,
} from "../../lib/__tests__/fixtures";
import type { StripView } from "../../lib/summary";
import { SpendingPanel } from "../SpendingPanel";
import { IN } from "./helpers";

const network = testNetwork();

/** The page's part: it holds Daily or Pace above the panel, which is remounted for each month
 * (D-651), and hands the panel its view. */
function Panel({
	data,
	locale = IN,
}: Readonly<{ data: DashboardAnswer; locale?: typeof IN }>) {
	const [view, setView] = useState<StripView>("daily");
	return (
		<SpendingPanel
			key={data.month}
			data={data}
			locale={locale}
			view={view}
			onViewChange={setView}
		/>
	);
}

/** Serves each day's list: Amazon Prime on 12 October, nothing on any other day. */
function days(
	answer: (date: string) => ListAnswer = (date) =>
		date === "2026-10-12" ? dayAnswer() : dayAnswer([]),
) {
	return route(network, "get", "/api/transactions", ({ path }) =>
		ok(answer(new URL(path, "http://x").searchParams.get("from") ?? "")),
	);
}

function renderPanel(data: DashboardAnswer = dashboardAnswer()) {
	const reads = days();
	const view = render(
		<AppProviders
			navigate={() => {}}
			queryClient={testClient()}
		>
			<Panel data={data} />
		</AppProviders>,
	);
	return { ...view, reads, user: userEvent.setup() };
}

const bar = (name: RegExp | string) => screen.getByRole("button", { name });
const popover = () => screen.queryByRole("dialog");
const HINT = "Select a day to see its Transactions.";

describe("golden October: the figure and its comparison (BR-F08-07, AC-F08-19)", () => {
	test("says what is spent in which month", () => {
		renderPanel();
		expect(screen.getByText("Spent in October 2026")).toBeVisible();
	});

	test("shows 31,168.00 as one figure, which opens the month's spending in Transactions", () => {
		renderPanel();
		const link = screen.getByRole("link", {
			name: "₹31,168.00, open these Transactions",
		});
		expect(link).toHaveAttribute(
			"href",
			"/transactions?from=2026-10-01&to=2026-10-31&type=expense,refund",
		);
		expect(link).toHaveTextContent("₹31,168.00");
	});

	test("compares with September, in words and a percentage", () => {
		renderPanel();
		expect(
			screen.getByText("₹3,119.00 more than September (+11.1%)"),
		).toBeVisible();
	});

	test("without spending in the month before the line is —", () => {
		renderPanel(
			dashboardAnswer({
				spending: {
					outMinor: 3116800,
					previousOutMinor: 0,
					deltaMinor: 3116800,
					deltaTenths: null,
				},
			}),
		);
		expect(screen.getByText("—")).toBeVisible();
	});

	test("the same as last month reads so", () => {
		renderPanel(
			dashboardAnswer({
				spending: {
					outMinor: 2804900,
					previousOutMinor: 2804900,
					deltaMinor: 0,
					deltaTenths: 0,
				},
			}),
		);
		expect(screen.getByText("The same as September (0.0%)")).toBeVisible();
	});
});

describe("the strip and its hint (BR-F08-30)", () => {
	test("has a button for each of October's 31 days", () => {
		renderPanel();
		expect(screen.getByRole("group", { name: "Daily spending" })).toBeVisible();
		expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(31);
	});

	test("each day is named by its day and month and its amount, or nothing", () => {
		renderPanel();
		expect(bar("12 Oct: ₹1,499.00")).toBeVisible();
		expect(bar("1 Oct: ₹18,000.00")).toBeVisible();
		expect(bar("9 Oct: −₹1,500.00")).toBeVisible();
		expect(bar("2 Oct: nothing")).toBeVisible();
		expect(bar("31 Oct: ₹380.00")).toBeVisible();
	});

	test("1 October is cut and labelled with its figure", () => {
		const { container } = renderPanel();
		expect(container.querySelector('[data-label="18,000"]')).toBeInTheDocument();
		// Decoration: the day's button is named by its label alone (WCAG 2.5.3).
		expect(screen.getByRole("button", { name: /^1 Oct/ })).not.toHaveTextContent(
			"18,000",
		);
	});

	test("with no day selected the hint names the cut and refund days", () => {
		renderPanel();
		expect(
			screen.getByText(
				`${HINT} 1 Oct is cut to fit. 9 Oct is a refund, below zero.`,
			),
		).toBeVisible();
	});

	test("a month with no cut or refund day has only the first sentence", () => {
		renderPanel(
			dashboardAnswer({
				daily: [
					{ date: "2026-10-05", outMinor: 100000 },
					{ date: "2026-10-06", outMinor: 90000 },
				],
			}),
		);
		expect(screen.getByText(HINT)).toBeVisible();
	});

	test("the amounts follow the profile's number locale", () => {
		render(
			<AppProviders
				navigate={() => {}}
				queryClient={testClient()}
			>
				<Panel
					data={dashboardAnswer()}
					locale={{ ...IN, numberLocale: "de-DE" }}
				/>
			</AppProviders>,
		);
		expect(bar("12 Oct: 1.499,00\u00a0₹")).toBeVisible();
	});
});

describe("golden November, to date (D-643, AC-F08-21)", () => {
	test("says to date, and shows 18,420.00 against October", () => {
		renderPanel(novemberAnswer());
		expect(screen.getByText("Spent in November 2026 · to date")).toBeVisible();
		expect(screen.getByRole("link", { name: /^₹18,420.00/ })).toBeVisible();
		expect(
			screen.getByText("₹12,748.00 less than October (−40.9%)"),
		).toBeVisible();
	});

	test("only 1 and 2 November are buttons, today being the 2nd", () => {
		renderPanel(novemberAnswer());
		expect(screen.getAllByRole("button")).toHaveLength(2);
		expect(bar("1 Nov: ₹18,420.00")).toBeVisible();
		expect(bar("2 Nov: nothing")).toBeVisible();
		expect(screen.queryByRole("button", { name: /^3 Nov/ })).toBeNull();
	});

	test("one bar needs no cut and no refund note", () => {
		renderPanel(novemberAnswer());
		expect(screen.getByText(HINT)).toBeVisible();
		expect(screen.queryByText(/cut to fit/)).toBeNull();
	});
});

describe("the day popover (BR-F08-31, AC-F08-16)", () => {
	test("selecting 12 October opens it with Amazon Prime's charge and Out 1,499.00", async () => {
		const { user, reads } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		expect(
			await screen.findByRole("dialog", { name: "Mon, 12 Oct" }),
		).toBeVisible();
		expect(await screen.findByText("Amazon Prime")).toBeVisible();
		expect(screen.getByText("Out ₹1,499.00")).toBeVisible();
		expect(
			screen.getByRole("link", { name: "Open 12 Oct in Transactions" }),
		).toBeVisible();
		expect(reads.map((read) => read.path)).toEqual([
			"/api/transactions?from=2026-10-12&to=2026-10-12&limit=4",
		]);
	});

	test("the hint is hidden but keeps its line, and the day's bar is pressed", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		const hint = screen.getByText(new RegExp(HINT));
		expect(hint).toHaveAttribute("aria-hidden", "true");
		expect(hint).toHaveClass("invisible");
		expect(bar("12 Oct: ₹1,499.00")).toHaveAttribute("aria-pressed", "true");
	});

	// D-648: a popover, not a panel that grows: it takes no room in the summary.
	test("floats under the strip over what is below, taking no room", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		const dialog = await screen.findByRole("dialog");
		expect(dialog).toHaveClass(
			"absolute",
			"top-full",
			"inset-x-0",
			"z-20",
			"shadow-popover",
		);
		expect(dialog.parentElement).toHaveClass("relative");
		expect(dialog.parentElement).toContainElement(
			screen.getByRole("group", { name: "Daily spending" }),
		);
	});

	test("is not in the flow: the hint stays in its place, the same element, on and off", async () => {
		const { user } = renderPanel();
		const hint = screen.getByText(new RegExp(HINT));
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		expect(screen.getByText(new RegExp(HINT))).toBe(hint);
		await user.click(bar("12 Oct: ₹1,499.00"));
		expect(screen.getByText(new RegExp(HINT))).toBe(hint);
		expect(hint).not.toHaveClass("invisible");
		expect(hint).not.toHaveAttribute("aria-hidden");
	});

	test("selecting the same day again closes it and brings the hint back", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.click(bar("12 Oct: ₹1,499.00"));
		expect(popover()).toBeNull();
		expect(screen.getByText(new RegExp(HINT))).toBeVisible();
	});

	test("selecting another day shows that one, never two", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await user.click(bar("2 Oct: nothing"));
		expect(
			await screen.findByRole("dialog", { name: "Fri, 2 Oct" }),
		).toBeVisible();
		expect(screen.getAllByRole("dialog")).toHaveLength(1);
		expect(await screen.findByText("Nothing recorded")).toBeVisible();
	});

	test("Escape from the day's bar closes it and keeps focus there", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.keyboard("{Escape}");
		expect(popover()).toBeNull();
		expect(bar("12 Oct: ₹1,499.00")).toHaveFocus();
	});

	test("Escape from inside the popover closes it, and focus returns to the day's bar", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		screen.getByRole("button", { name: "Next day" }).focus();
		await user.keyboard("{Escape}");
		expect(popover()).toBeNull();
		expect(bar("12 Oct: ₹1,499.00")).toHaveFocus();
	});

	test("Close closes it and returns focus to the bar", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.click(screen.getByRole("button", { name: "Close" }));
		expect(popover()).toBeNull();
		await waitFor(() => expect(bar("12 Oct: ₹1,499.00")).toHaveFocus());
	});

	test("Next day and Previous day show the neighboring day, and the bar follows", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog", { name: "Mon, 12 Oct" });
		await user.click(screen.getByRole("button", { name: "Previous day" }));
		expect(
			await screen.findByRole("dialog", { name: "Sun, 11 Oct" }),
		).toBeVisible();
		expect(bar("11 Oct: ₹1,800.00")).toHaveAttribute("aria-pressed", "true");
		await user.click(screen.getByRole("button", { name: "Next day" }));
		await user.click(screen.getByRole("button", { name: "Next day" }));
		expect(
			await screen.findByRole("dialog", { name: "Tue, 13 Oct" }),
		).toBeVisible();
	});

	test("the arrows inside the popover show the neighboring day", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		screen.getByRole("button", { name: "Close" }).focus();
		await user.keyboard("{ArrowRight}");
		expect(
			await screen.findByRole("dialog", { name: "Tue, 13 Oct" }),
		).toBeVisible();
		await user.keyboard("{ArrowLeft}{ArrowLeft}");
		expect(
			await screen.findByRole("dialog", { name: "Sun, 11 Oct" }),
		).toBeVisible();
	});

	test("the arrows on the bar move the selection along the days", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.keyboard("{ArrowRight}");
		expect(
			await screen.findByRole("dialog", { name: "Tue, 13 Oct" }),
		).toBeVisible();
		expect(bar("13 Oct: nothing")).toHaveFocus();
		await user.keyboard("{Home}");
		expect(
			await screen.findByRole("dialog", { name: "Thu, 1 Oct" }),
		).toBeVisible();
	});
});

describe("Daily and Pace (BR-F08-29, AC-F08-28)", () => {
	const radio = (name: string) => screen.getByRole("radio", { name });
	const chart = () => screen.queryByTestId("chart");

	test("a group named Strip view offers Daily and Pace, Daily chosen", () => {
		renderPanel();
		expect(screen.getByRole("radiogroup", { name: "Strip view" })).toBeVisible();
		expect(radio("Daily")).toBeChecked();
		expect(radio("Pace")).not.toBeChecked();
		expect(chart()).toBeNull();
	});

	test("Pace swaps the strip and its hint for the chart and the sentence", async () => {
		const { user } = renderPanel();
		await user.click(radio("Pace"));
		expect(screen.queryByRole("group", { name: "Daily spending" })).toBeNull();
		expect(screen.queryByText(new RegExp(HINT))).toBeNull();
		expect(chart()).toHaveAttribute(
			"aria-label",
			"Running total: ₹31,168.00 by day 31, against ₹28,049.00 in September.",
		);
		expect(
			screen.getByText(
				"By day 31 you had spent ₹31,168.00, ₹3,119.00 more than by the same day in September.",
			),
		).toBeVisible();
		expect(radio("Pace")).toBeChecked();
	});

	test("Daily brings the strip back, with no day selected", async () => {
		const { user } = renderPanel();
		await user.click(radio("Pace"));
		await user.click(radio("Daily"));
		expect(screen.getByRole("group", { name: "Daily spending" })).toBeVisible();
		expect(chart()).toBeNull();
		expect(screen.getByText(new RegExp(HINT))).toBeVisible();
		expect(popover()).toBeNull();
	});

	test("the figure, the comparison and the Strip view stay in both views", async () => {
		const { user } = renderPanel();
		await user.click(radio("Pace"));
		expect(screen.getByText("Spent in October 2026")).toBeVisible();
		expect(screen.getByRole("link", { name: /^₹31,168.00/ })).toBeVisible();
		expect(
			screen.getByText("₹3,119.00 more than September (+11.1%)"),
		).toBeVisible();
		expect(screen.getByRole("radiogroup", { name: "Strip view" })).toBeVisible();
	});

	test("switching to Pace closes the day popover, and Daily does not reopen it (D-643)", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.click(radio("Pace"));
		expect(popover()).toBeNull();
		await user.click(radio("Daily"));
		expect(popover()).toBeNull();
		expect(bar("12 Oct: ₹1,499.00")).toHaveAttribute("aria-pressed", "false");
	});

	// A press on the control is already an outside press; the keyboard makes none.
	test("switching by keyboard closes the popover too, and Daily does not reopen it", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		radio("Daily").focus();
		await user.keyboard("{ArrowRight}");
		expect(chart()).toBeInTheDocument();
		expect(popover()).toBeNull();
		await user.keyboard("{ArrowLeft}");
		expect(popover()).toBeNull();
		expect(bar("12 Oct: ₹1,499.00")).toHaveAttribute("aria-pressed", "false");
	});

	test("the arrow keys move between the two, as a radio group does", async () => {
		const { user } = renderPanel();
		radio("Daily").focus();
		await user.keyboard("{ArrowRight}");
		expect(radio("Pace")).toBeChecked();
		expect(chart()).toBeInTheDocument();
		await user.keyboard("{ArrowLeft}");
		expect(radio("Daily")).toBeChecked();
	});

	test("the choice is the page's, not the panel's: a new month's panel keeps it (D-651)", async () => {
		const reads = days();
		const client = testClient();
		const tree = (data: DashboardAnswer) => (
			<AppProviders
				navigate={() => {}}
				queryClient={client}
			>
				<Panel data={data} />
			</AppProviders>
		);
		const user = userEvent.setup();
		const { rerender } = render(tree(dashboardAnswer()));
		await user.click(radio("Pace"));
		rerender(tree(novemberAnswer()));
		expect(radio("Pace")).toBeChecked();
		expect(chart()).toBeInTheDocument();
		expect(
			screen.getByText(
				"By day 2 you had spent ₹18,420.00, ₹420.00 more than by the same day in October.",
			),
		).toBeVisible();
		expect(reads).toHaveLength(0);
	});

	test("Daily chosen stays through a month change too", async () => {
		const client = testClient();
		days();
		const tree = (data: DashboardAnswer) => (
			<AppProviders
				navigate={() => {}}
				queryClient={client}
			>
				<Panel data={data} />
			</AppProviders>
		);
		const user = userEvent.setup();
		const { rerender } = render(tree(dashboardAnswer()));
		await user.click(radio("Pace"));
		await user.click(radio("Daily"));
		rerender(tree(novemberAnswer()));
		expect(radio("Daily")).toBeChecked();
		expect(screen.getByRole("group", { name: "Daily spending" })).toBeVisible();
	});

	test("a panel mounted afresh, as after a reload, starts on Daily (BR-F08-29)", async () => {
		const first = renderPanel();
		await first.user.click(radio("Pace"));
		first.unmount();
		renderPanel(novemberAnswer());
		expect(radio("Daily")).toBeChecked();
	});

	test("November's Pace is about today, day 2", async () => {
		const { user } = renderPanel(novemberAnswer());
		await user.click(radio("Pace"));
		expect(
			screen.getByText(
				"By day 2 you had spent ₹18,420.00, ₹420.00 more than by the same day in October.",
			),
		).toBeVisible();
	});

	test("a press elsewhere in Pace does nothing, with no popover to close", async () => {
		const { user } = renderPanel();
		await user.click(radio("Pace"));
		await user.click(screen.getByText("Spent in October 2026"));
		expect(chart()).toBeInTheDocument();
	});
});

describe("a press outside closes it (D-648)", () => {
	test("a press on the page outside the strip and the popover closes it", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.click(screen.getByText("Spent in October 2026"));
		expect(popover()).toBeNull();
		expect(screen.getByText(new RegExp(HINT))).toBeVisible();
	});

	test("a press on the comparison line or the figure closes it too", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.click(screen.getByText("₹3,119.00 more than September (+11.1%)"));
		expect(popover()).toBeNull();
	});

	test("leaves focus where the press put it, not back on the day's bar", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.click(screen.getByText("Spent in October 2026"));
		expect(bar("12 Oct: ₹1,499.00")).not.toHaveFocus();
	});

	test("a press inside the popover, on its title, a row or its text, keeps it open", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByText("Amazon Prime");
		await user.click(screen.getByText("Mon, 12 Oct"));
		await user.click(screen.getByText("Amazon Prime"));
		await user.click(screen.getByText("Out ₹1,499.00"));
		expect(popover()).not.toBeNull();
	});

	test("a press on Previous day or Next day moves the day and keeps it open", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog", { name: "Mon, 12 Oct" });
		await user.click(screen.getByRole("button", { name: "Next day" }));
		expect(
			await screen.findByRole("dialog", { name: "Tue, 13 Oct" }),
		).toBeVisible();
	});

	test("a press on another day's bar shows that day: one popover, never closed in between", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog", { name: "Mon, 12 Oct" });
		await user.click(bar("4 Oct: ₹2,300.00"));
		expect(
			await screen.findByRole("dialog", { name: "Sun, 4 Oct" }),
		).toBeVisible();
		expect(screen.getAllByRole("dialog")).toHaveLength(1);
	});

	test("a press elsewhere with no day selected does nothing", async () => {
		const { user } = renderPanel();
		await user.click(screen.getByText("Spent in October 2026"));
		expect(popover()).toBeNull();
		expect(screen.getByText(new RegExp(HINT))).toBeVisible();
	});

	test("the popover opens again after it was closed by a press outside", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.click(screen.getByText("Spent in October 2026"));
		await user.click(bar("12 Oct: ₹1,499.00"));
		expect(
			await screen.findByRole("dialog", { name: "Mon, 12 Oct" }),
		).toBeVisible();
	});

	test("Escape still closes it, with focus on the bar, as before", async () => {
		const { user } = renderPanel();
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		await user.keyboard("{Escape}");
		expect(popover()).toBeNull();
		expect(bar("12 Oct: ₹1,499.00")).toHaveFocus();
	});
});

describe("where the day cannot go on (D-643, AC-F08-21)", () => {
	test("on the 1st Previous day is disabled and the left arrow does nothing", async () => {
		const { user } = renderPanel();
		await user.click(bar("1 Oct: ₹18,000.00"));
		await screen.findByRole("dialog", { name: "Thu, 1 Oct" });
		expect(screen.getByRole("button", { name: "Previous day" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		expect(screen.getByRole("button", { name: "Next day" })).not.toHaveAttribute(
			"aria-disabled",
		);
		screen.getByRole("button", { name: "Close" }).focus();
		await user.keyboard("{ArrowLeft}");
		expect(screen.getByRole("dialog", { name: "Thu, 1 Oct" })).toBeVisible();
	});

	test("on a past month's last day Next day is disabled", async () => {
		const { user } = renderPanel();
		await user.click(bar("31 Oct: ₹380.00"));
		await screen.findByRole("dialog", { name: "Sat, 31 Oct" });
		expect(screen.getByRole("button", { name: "Next day" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		screen.getByRole("button", { name: "Close" }).focus();
		await user.keyboard("{ArrowRight}");
		expect(screen.getByRole("dialog", { name: "Sat, 31 Oct" })).toBeVisible();
	});

	test("on 2 November, today, Next day is disabled; on 1 November Previous day is", async () => {
		const { user } = renderPanel(novemberAnswer());
		await user.click(bar("2 Nov: nothing"));
		await screen.findByRole("dialog", { name: "Mon, 2 Nov" });
		expect(screen.getByRole("button", { name: "Next day" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		await user.click(screen.getByRole("button", { name: "Previous day" }));
		await screen.findByRole("dialog", { name: "Sun, 1 Nov" });
		expect(screen.getByRole("button", { name: "Previous day" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		expect(screen.getByRole("button", { name: "Next day" })).not.toHaveAttribute(
			"aria-disabled",
		);
	});

	test("on the 1st of the month, the only day, both are disabled", async () => {
		const { user } = renderPanel(novemberAnswer({ daily: [] }));
		expect(screen.getAllByRole("button")).toHaveLength(2);
		await user.click(bar("1 Nov: nothing"));
		await screen.findByRole("dialog");
		expect(screen.getByRole("button", { name: "Previous day" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
	});
});

describe("remounting (D-643)", () => {
	test("a new month's summary starts with no day selected", async () => {
		const reads = days();
		const client = testClient();
		const tree = (data: DashboardAnswer) => (
			<AppProviders
				navigate={() => {}}
				queryClient={client}
			>
				<Panel data={data} />
			</AppProviders>
		);
		const user = userEvent.setup();
		const { rerender } = render(tree(dashboardAnswer()));
		await user.click(bar("12 Oct: ₹1,499.00"));
		await screen.findByRole("dialog");
		rerender(tree(novemberAnswer()));
		expect(popover()).toBeNull();
		expect(reads).toHaveLength(1);
	});
});

describe("the charge's own row", () => {
	test("is the golden Amazon Prime charge, 1,499.00 on 12 October", () => {
		expect(amazonCharge()).toMatchObject({
			payee: "Amazon Prime",
			amountMinor: 149900,
			occurredOn: "2026-10-12",
		});
	});
});

test("the headline is the page's large figure, in the profile's number locale", () => {
	render(
		<AppProviders
			navigate={() => {}}
			queryClient={testClient()}
		>
			<Panel
				data={dashboardAnswer()}
				locale={{ ...IN, numberLocale: "de-DE" }}
			/>
		</AppProviders>,
	);
	const link = screen.getByRole("link", { name: /open these Transactions/ });
	expect(link.querySelector(".sr-only")).toHaveTextContent("31.168,00 ₹");
});

test("a month of more refunds than spending keeps the headline in its plain colour", () => {
	const october = dashboardAnswer();
	render(
		<AppProviders
			navigate={() => {}}
			queryClient={testClient()}
		>
			<Panel
				data={{
					...october,
					spending: { ...october.spending, outMinor: -150000 },
				}}
			/>
		</AppProviders>,
	);
	const link = screen.getByRole("link", { name: /^−₹1,500\.00, open these/ });
	expect(link.querySelector(".text-neg")).toBeNull();
});
