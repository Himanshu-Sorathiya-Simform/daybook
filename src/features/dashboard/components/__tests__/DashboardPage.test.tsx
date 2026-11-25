import { onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import {
	ok,
	refuse,
	route,
	testClient,
	testNetwork,
	urlHarness,
} from "@/hooks/__tests__/helpers";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { dashboardKeys } from "../../lib/keys";
import { dashboardAnswer } from "../../lib/__tests__/fixtures";
import { DashboardPage } from "../DashboardPage";
import { entryApi, IN, monthGridRects, WithEntryDialog } from "./helpers";

const network = testNetwork();
monthGridRects();
afterEach(() => {
	onlineManager.setOnline(true);
	vi.restoreAllMocks();
});
beforeEach(() => {
	window.localStorage.clear();
});

/** A month with no Transactions, Budgets or Subscriptions: a new account's (BR-F08-19). */
const emptyAccount = (month: string): DashboardAnswer =>
	dashboardAnswer({ month, accountEmpty: true, earliestMonth: "2026-11" });

/** Serves `/api/dashboard` with golden's answers unless `answer` says otherwise, and renders the
 * page at `search`. With `seed`, the month is in the cache as the server render leaves it. */
function renderPage(
	search = "",
	{
		answer = (month: string) => ok(dashboardAnswer({ month })),
		seed,
	}: {
		answer?: (month: string) => Response | Promise<Response>;
		seed?: DashboardAnswer;
	} = {},
) {
	const reads = route(network, "get", "/api/dashboard", ({ path }) =>
		answer(new URL(path, "http://x").searchParams.get("month") ?? "?"),
	);
	const { calls, Url } = urlHarness(search, "/dashboard");
	const queryClient = testClient();
	if (seed) queryClient.setQueryData(dashboardKeys.month(seed.month), seed);
	const api = entryApi();
	const view = render(
		<AppProviders
			navigate={vi.fn()}
			queryClient={queryClient}
		>
			<Url>
				<WithEntryDialog api={api}>
					<DashboardPage locale={IN} />
				</WithEntryDialog>
			</Url>
		</AppProviders>,
	);
	return { ...view, queryClient, reads, calls, api, user: userEvent.setup() };
}

const monthButton = (name: string) => screen.getByRole("button", { name });
const previous = () => screen.getByRole("button", { name: "Previous month" });
const next = () => screen.getByRole("button", { name: "Next month" });
const isDisabled = (element: HTMLElement) =>
	element.getAttribute("aria-disabled") === "true";
const skeleton = () =>
	screen.queryByRole("status", { name: "Loading the Dashboard" });
const failure = () => screen.queryByText("This could not be loaded.");
const welcome = () => screen.queryByText("Welcome to Daybook");

function goOffline() {
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
	onlineManager.setOnline(false);
	act(() => {
		window.dispatchEvent(new Event("offline"));
	});
}

describe("the header (BR-F08-01)", () => {
	test("the title and the month control, with the current month to date", () => {
		renderPage("", { seed: dashboardAnswer({ month: "2026-11" }) });
		expect(
			screen.getByRole("heading", { level: 1, name: "Dashboard" }),
		).toBeVisible();
		expect(monthButton("November 2026 · to date")).toBeVisible();
		expect(previous()).toBeVisible();
		expect(next()).toBeVisible();
	});

	test("a month link shows that month", () => {
		renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		expect(monthButton("October 2026")).toBeVisible();
	});
});

describe("the month from the server render (STATE-5)", () => {
	test("a prefetched month asks the server for nothing", async () => {
		const { reads } = renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		await act(async () => {});
		expect(reads).toHaveLength(0);
		expect(skeleton()).toBeNull();
		expect(failure()).toBeNull();
		expect(welcome()).toBeNull();
	});

	test("a month not prefetched is read, behind the skeleton", async () => {
		const { reads } = renderPage("?month=2026-10", {
			answer: async (month) => {
				await delay(40);
				return ok(dashboardAnswer({ month }));
			},
		});
		expect(skeleton()).toBeVisible();
		await waitFor(() => expect(skeleton()).toBeNull());
		expect(reads.map((read) => read.path)).toEqual([
			"/api/dashboard?month=2026-10",
		]);
	});

	test("the header shows while the month loads, with its label", () => {
		renderPage("?month=2026-10", {
			answer: async (month) => {
				await delay(40);
				return ok(dashboardAnswer({ month }));
			},
		});
		expect(
			screen.getByRole("heading", { level: 1, name: "Dashboard" }),
		).toBeVisible();
		expect(monthButton("October 2026")).toBeVisible();
		expect(skeleton()).toBeVisible();
	});
});

describe("an empty account (BR-F08-19, AC-F08-06)", () => {
	test("sees the onboarding panel and no failure", () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		expect(welcome()).toBeVisible();
		expect(
			screen.getByText(
				"Add your first Transaction to see your month take shape.",
			),
		).toBeVisible();
		expect(failure()).toBeNull();
		expect(skeleton()).toBeNull();
	});

	test("Add Transaction opens the entry dialog", async () => {
		const { api, user } = renderPage("", { seed: emptyAccount("2026-11") });
		await user.click(screen.getByRole("button", { name: "Add Transaction" }));
		expect(api.openNew).toHaveBeenCalledTimes(1);
	});

	test("offers no Load demo data until F15", () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		expect(screen.queryByText(/demo/i)).toBeNull();
	});

	test("the panel goes once the account has a row: the refetch after a finance write brings it", async () => {
		let empty = true;
		const { queryClient } = renderPage("", {
			seed: emptyAccount("2026-11"),
			answer: (month) =>
				ok(empty ? emptyAccount(month) : dashboardAnswer({ month })),
		});
		expect(welcome()).toBeVisible();
		empty = false;
		await act(async () => {
			await queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
		});
		await waitFor(() => expect(welcome()).toBeNull());
	});

	test("an account with a row sees no panel", () => {
		renderPage("", { seed: dashboardAnswer({ month: "2026-11" }) });
		expect(welcome()).toBeNull();
	});

	test("the month control stays above the panel", () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		expect(monthButton("November 2026 · to date")).toBeVisible();
	});
});

describe("a failed read (BR-F08-33, AC-F08-22)", () => {
	test("shows This could not be loaded. with Retry, and keeps the header", async () => {
		renderPage("?month=2026-10", {
			answer: () => refuse(500, "internal"),
		});
		expect(await screen.findByText("This could not be loaded.")).toBeVisible();
		expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
		expect(
			screen.getByRole("heading", { level: 1, name: "Dashboard" }),
		).toBeVisible();
		expect(monthButton("October 2026")).toBeVisible();
		expect(skeleton()).toBeNull();
		expect(welcome()).toBeNull();
	});

	test("Retry reads it again, and the month shows when it comes", async () => {
		let fail = true;
		const { reads, user } = renderPage("?month=2026-10", {
			answer: (month) =>
				fail ? refuse(500, "internal") : ok(dashboardAnswer({ month })),
		});
		await screen.findByText("This could not be loaded.");
		fail = false;
		await user.click(screen.getByRole("button", { name: "Retry" }));
		await waitFor(() => expect(failure()).toBeNull());
		expect(reads).toHaveLength(2);
	});

	test("a failure never shows the onboarding panel, since emptiness is unknown", async () => {
		renderPage("", { answer: () => refuse(500, "internal") });
		await screen.findByText("This could not be loaded.");
		expect(welcome()).toBeNull();
		expect(screen.queryByRole("button", { name: "Add Transaction" })).toBeNull();
	});

	test.each([
		[401, "unauthorized"],
		[403, "profile_required"],
		[400, "bad_request"],
	])("a %s is a failure too", async (status, code) => {
		renderPage("", { answer: () => refuse(status, code) });
		expect(await screen.findByText("This could not be loaded.")).toBeVisible();
	});

	test("a network failure is one", async () => {
		renderPage("", { answer: () => HttpResponse.error() });
		expect(await screen.findByText("This could not be loaded.")).toBeVisible();
	});

	test("a failed month shows the failure, not the month before", async () => {
		const { user } = renderPage("", {
			seed: dashboardAnswer({ month: "2026-11" }),
			answer: () => refuse(500, "internal"),
		});
		await user.click(previous());
		expect(await screen.findByText("This could not be loaded.")).toBeVisible();
		expect(monthButton("October 2026")).toBeVisible();
	});

	test("with no connection and nothing to show, it is the failure with Retry", async () => {
		goOffline();
		renderPage("?month=2026-10");
		expect(await screen.findByText("This could not be loaded.")).toBeVisible();
		expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
	});

	test("a failure is not the skeleton: it never shows both", async () => {
		renderPage("", { answer: () => refuse(500, "internal") });
		await screen.findByText("This could not be loaded.");
		expect(skeleton()).toBeNull();
	});
});

describe("changing the month (flow 7.2, AC-F08-24)", () => {
	test("Previous pushes the URL and shows the month's skeleton, not the month before", async () => {
		const { user, calls } = renderPage("", {
			seed: dashboardAnswer({ month: "2026-11" }),
			answer: async (month) => {
				await delay(60);
				return ok(dashboardAnswer({ month }));
			},
		});
		await user.click(previous());
		expect(calls).toEqual([{ mode: "push", href: "/dashboard?month=2026-10" }]);
		expect(monthButton("October 2026")).toBeVisible();
		expect(skeleton()).toBeVisible();
		await waitFor(() => expect(skeleton()).toBeNull());
	});

	test("the picker keeps its range while the next month loads", async () => {
		const { user } = renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
			answer: async (month) => {
				await delay(60);
				return ok(dashboardAnswer({ month }));
			},
		});
		await user.click(previous());
		expect(skeleton()).toBeVisible();
		// September is the first month with a Transaction: known from the month read before.
		expect(isDisabled(previous())).toBe(true);
		expect(isDisabled(next())).toBe(false);
		await waitFor(() => expect(skeleton()).toBeNull());
		expect(isDisabled(previous())).toBe(true);
	});

	test("the menu keeps its figures while the next month loads", async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const { user } = renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
			answer: async (month) => {
				await gate;
				return ok(dashboardAnswer({ month }));
			},
		});
		await user.click(next());
		await user.click(monthButton("November 2026 · to date"));
		expect(
			await screen.findByRole("option", { name: "October 2026, ₹31,168" }),
		).toBeVisible();
		// An open popover hides the page from the queries, so ask for hidden ones.
		expect(
			screen.getByRole("status", {
				name: "Loading the Dashboard",
				hidden: true,
			}),
		).toBeInTheDocument();
		release();
	});

	test("with no month read yet, the menu holds a skeleton in each month's figure place", async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const { user } = renderPage("?month=2026-10", {
			answer: async (month) => {
				await gate;
				return ok(dashboardAnswer({ month }));
			},
		});
		await user.click(monthButton("October 2026"));
		await screen.findByRole("option", { name: "October 2026" });
		expect(
			document.querySelectorAll(
				'[role=option] > span:nth-child(3) [aria-hidden="true"]',
			),
		).toHaveLength(12);
		release();
		expect(
			await screen.findByRole("option", { name: "October 2026, ₹31,168" }),
		).toBeVisible();
	});

	test("a month read before shows at once, with no skeleton and no new request", async () => {
		const { user, reads } = renderPage("", {
			seed: dashboardAnswer({ month: "2026-11" }),
			answer: (month) => ok(dashboardAnswer({ month })),
		});
		await user.click(previous());
		await waitFor(() => expect(skeleton()).toBeNull());
		expect(reads).toHaveLength(1);
		await user.click(next());
		expect(skeleton()).toBeNull();
		expect(reads).toHaveLength(1);
		expect(monthButton("November 2026 · to date")).toBeVisible();
	});

	test("the month is announced in a live region, and a page load announces nothing", async () => {
		const { user } = renderPage("", {
			seed: dashboardAnswer({ month: "2026-11" }),
		});
		const live = () =>
			screen
				.getAllByRole("status")
				.find((node) => node.getAttribute("aria-live") === "polite");
		expect(live()).toHaveTextContent("");
		await user.click(previous());
		expect(live()).toHaveTextContent("October 2026");
		await user.click(next());
		expect(live()).toHaveTextContent("November 2026");
	});

	test("choosing from the menu shows the month, writes the URL and closes it", async () => {
		const { user, calls } = renderPage("", {
			seed: dashboardAnswer({ month: "2026-11" }),
		});
		await user.click(monthButton("November 2026 · to date"));
		await user.click(
			await screen.findByRole("option", { name: "September 2026, ₹28,049" }),
		);
		expect(calls).toEqual([{ mode: "push", href: "/dashboard?month=2026-09" }]);
		expect(monthButton("September 2026")).toBeVisible();
		expect(screen.queryByRole("dialog", { name: "Choose a month" })).toBeNull();
	});

	test("This month writes the page with no month", async () => {
		const { user, calls } = renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		await user.click(monthButton("October 2026"));
		await user.click(await screen.findByRole("button", { name: "This month" }));
		expect(calls).toEqual([{ mode: "push", href: "/dashboard" }]);
	});

	test("the menu offers the first month to the current month, with their figures", async () => {
		const { user } = renderPage("", {
			seed: dashboardAnswer({ month: "2026-11" }),
		});
		await user.click(monthButton("November 2026 · to date"));
		expect(
			await screen.findByRole("option", { name: "September 2026, ₹28,049" }),
		).toBeVisible();
		expect(
			screen.getByRole("option", { name: "October 2026, ₹31,168" }),
		).toBeVisible();
		expect(
			screen.getByRole("option", {
				name: "November 2026, this month, ₹18,420",
			}),
		).toBeVisible();
	});
});

describe("the arrows (AC-F08-25)", () => {
	test("Next is off on the current month, Previous on the first", () => {
		renderPage("", { seed: dashboardAnswer({ month: "2026-11" }) });
		expect(isDisabled(next())).toBe(true);
		expect(isDisabled(previous())).toBe(false);
	});

	test("Previous is off on September, the first month with a Transaction", () => {
		renderPage("?month=2026-09", {
			seed: dashboardAnswer({ month: "2026-09" }),
		});
		expect(isDisabled(previous())).toBe(true);
	});

	test("a user with Transactions only this month cannot move at all", () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		expect(isDisabled(previous())).toBe(true);
		expect(isDisabled(next())).toBe(true);
	});
});

describe("a month before the first Transaction (D-645)", () => {
	test("is read and shown with no notice, and cannot go further back", async () => {
		const { reads, calls } = renderPage("?month=2026-08", {
			answer: (month) =>
				ok(
					dashboardAnswer({
						month,
						spending: {
							outMinor: 0,
							previousOutMinor: 0,
							deltaMinor: 0,
							deltaTenths: null,
						},
					}),
				),
		});
		await waitFor(() => expect(skeleton()).toBeNull());
		expect(reads.map((read) => read.path)).toEqual([
			"/api/dashboard?month=2026-08",
		]);
		expect(monthButton("August 2026")).toBeVisible();
		expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
		expect(calls).toEqual([]);
		expect(isDisabled(previous())).toBe(true);
		expect(isDisabled(next())).toBe(false);
	});
});

describe("an invalid link (FIL-5, AC-F08-24)", () => {
	test("shows the current month with the notice, and replaces the URL", async () => {
		const { calls } = renderPage("?month=2030-01", {
			seed: dashboardAnswer({ month: "2026-11" }),
		});
		await act(async () => {});
		expect(monthButton("November 2026 · to date")).toBeVisible();
		expect(
			screen.getByText(
				"Some filters in this link weren't valid and were removed.",
			),
		).toBeVisible();
		expect(calls).toEqual([{ mode: "replace", href: "/dashboard" }]);
	});

	test.each([
		"?month=2026-12",
		"?month=1999-12",
		"?month=oct",
		"?month=2026-10&month=2026-09",
	])("%s too", async (search) => {
		renderPage(search, { seed: dashboardAnswer({ month: "2026-11" }) });
		await act(async () => {});
		expect(
			screen.getByText(
				"Some filters in this link weren't valid and were removed.",
			),
		).toBeVisible();
	});

	test("Dismiss takes the notice away", async () => {
		const { user } = renderPage("?month=2030-01", {
			seed: dashboardAnswer({ month: "2026-11" }),
		});
		await act(async () => {});
		await user.click(screen.getByRole("button", { name: "Dismiss" }));
		expect(
			screen.queryByText(
				"Some filters in this link weren't valid and were removed.",
			),
		).toBeNull();
	});

	test("changing the month takes it away too", async () => {
		const { user } = renderPage("?month=2030-01", {
			seed: dashboardAnswer({ month: "2026-11" }),
		});
		await act(async () => {});
		await user.click(previous());
		expect(
			screen.queryByText(
				"Some filters in this link weren't valid and were removed.",
			),
		).toBeNull();
	});

	test("a valid link shows no notice", () => {
		renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
	});

	test("the notice sits above the month's body, under the header", async () => {
		renderPage("?month=2030-01", { seed: emptyAccount("2026-11") });
		await act(async () => {});
		const notice = screen.getByText(
			"Some filters in this link weren't valid and were removed.",
		);
		const panel = screen.getByText("Welcome to Daybook");
		const heading = screen.getByRole("heading", { level: 1 });
		expect(
			heading.compareDocumentPosition(notice)
				& Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		expect(
			notice.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});
});

describe("offline (section 10)", () => {
	test("shows when the month was read, beside the title, with the data it has", async () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		goOffline();
		expect(
			await screen.findByText(/^as of \d{1,2}:\d{2} (am|pm)$/),
		).toBeVisible();
		expect(welcome()).toBeVisible();
	});

	test("online it says nothing of the kind", () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		expect(screen.queryByText(/^as of/)).toBeNull();
	});

	test("coming back online takes it away", async () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		goOffline();
		await screen.findByText(/^as of/);
		vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
		onlineManager.setOnline(true);
		act(() => {
			window.dispatchEvent(new Event("online"));
		});
		await waitFor(() => expect(screen.queryByText(/^as of/)).toBeNull());
	});
});

describe("the page's structure", () => {
	test("has one h1 and one live region for the month", () => {
		renderPage("", { seed: dashboardAnswer({ month: "2026-11" }) });
		expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
		expect(
			screen
				.getAllByRole("status")
				.filter((node) => node.getAttribute("aria-live") === "polite"),
		).toHaveLength(1);
	});

	test("the month control sits in the header row with the title", () => {
		renderPage("", { seed: dashboardAnswer({ month: "2026-11" }) });
		const row = screen.getByRole("heading", { level: 1 })
			.parentElement as HTMLElement;
		expect(
			within(row).getByRole("button", { name: "Previous month" }),
		).toBeVisible();
	});

	test("takes a className for its page", () => {
		const queryClient = testClient();
		queryClient.setQueryData(
			dashboardKeys.month("2026-11"),
			dashboardAnswer({ month: "2026-11" }),
		);
		const { Url } = urlHarness("", "/dashboard");
		const { container } = render(
			<AppProviders
				navigate={vi.fn()}
				queryClient={queryClient}
			>
				<Url>
					<WithEntryDialog api={entryApi()}>
						<DashboardPage
							locale={IN}
							className="probe"
						/>
					</WithEntryDialog>
				</Url>
			</AppProviders>,
		);
		expect(container.firstElementChild).toHaveClass("probe");
	});
});
