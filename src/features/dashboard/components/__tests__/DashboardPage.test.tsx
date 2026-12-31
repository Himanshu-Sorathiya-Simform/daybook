import { onlineManager } from "@tanstack/react-query";
import {
	act,
	cleanup,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { delay, http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("@/components/charts/Chart", () => import("./chartStub"));

import { toast } from "sonner";

import { AppProviders } from "@/components/app/AppProviders";
import { Toaster } from "@/components/feedback/Toaster";
import { DASHBOARD_VIEW_COOKIE } from "@/lib/device-cookies";
import { defaultWidgets } from "@/lib/dashboard/views";
import {
	ok,
	refuse,
	route,
	testClient,
	testNetwork,
	url,
	urlHarness,
} from "@/hooks/__tests__/helpers";
import type { DashboardAnswer, LayoutAnswer } from "@/lib/dashboard/answers";
import { dashboardKeys, layoutKeys } from "../../lib/keys";
import {
	dashboardAnswer,
	dayAnswer,
	goldenRecent,
	layoutAnswer,
	novemberAnswer,
} from "../../lib/__tests__/fixtures";
import { DashboardPage } from "../DashboardPage";
import {
	entryApi,
	IN,
	InRouter,
	monthGridRects,
	routerFake,
	WithEntryDialog,
} from "./helpers";

const network = testNetwork();
monthGridRects();
afterEach(async () => {
	// A page closed with a change waiting sends it (D-665), and an edit's send is due a second
	// after it: close every page, answer what is still on its way, and let it land before the
	// next test sets its own handlers.
	network.use(
		http.put(url("/api/layout"), () =>
			HttpResponse.json({ data: { views: [], results: [] } }),
		),
	);
	cleanup();
	await new Promise((resolve) => setTimeout(resolve, 30));
	onlineManager.setOnline(true);
	vi.restoreAllMocks();
	toast.dismiss();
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
		initialWide = true,
		views = [],
		viewId = null,
		locale = IN,
	}: {
		answer?: (month: string) => Response | Promise<Response>;
		seed?: DashboardAnswer;
		initialWide?: boolean;
		/** The user's own views, as the server render leaves them in the cache. */
		views?: LayoutAnswer["views"];
		/** The view the device's cookie named. */
		viewId?: string | null;
		locale?: typeof IN;
	} = {},
) {
	const reads = route(network, "get", "/api/dashboard", ({ path }) =>
		answer(new URL(path, "http://x").searchParams.get("month") ?? "?"),
	);
	const { calls, Url } = urlHarness(search, "/dashboard");
	const queryClient = testClient();
	if (seed) queryClient.setQueryData(dashboardKeys.month(seed.month), seed);
	queryClient.setQueryData(layoutKeys.views(), { views });
	const api = entryApi();
	const router = routerFake();
	const view = render(
		<AppProviders
			navigate={vi.fn()}
			queryClient={queryClient}
		>
			<InRouter
				pathname="/dashboard"
				router={router}
			>
				<Toaster />
				<Url>
					<WithEntryDialog api={api}>
						<DashboardPage
							locale={locale}
							initialWide={initialWide}
							initialViewId={viewId}
						/>
					</WithEntryDialog>
				</Url>
			</InRouter>
		</AppProviders>,
	);
	return {
		...view,
		queryClient,
		reads,
		calls,
		api,
		router,
		user: userEvent.setup(),
	};
}

const monthButton = (name: string) => screen.getByRole("button", { name });
const previous = () => screen.getByRole("button", { name: "Previous month" });
const next = () => screen.getByRole("button", { name: "Next month" });
const isDisabled = (element: HTMLElement) =>
	element.getAttribute("aria-disabled") === "true";
// The summary's skeleton and failure: the first of each, since the widgets below have their own.
const skeleton = () =>
	document
		.querySelector("[data-part='strip']")
		?.closest<HTMLElement>("[role='status']") ?? null;
const failures = () => screen.queryAllByText("This could not be loaded.");
const failure = () => failures()[0] ?? null;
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
		expect(
			(await screen.findAllByText("This could not be loaded."))[0],
		).toBeVisible();
		expect(screen.getAllByRole("button", { name: "Retry" })[0]!).toBeVisible();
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
		await screen.findAllByText("This could not be loaded.");
		fail = false;
		await user.click(screen.getAllByRole("button", { name: "Retry" })[0]!);
		await waitFor(() => expect(failure()).toBeNull());
		expect(reads).toHaveLength(2);
	});

	test("a failure never shows the onboarding panel, since emptiness is unknown", async () => {
		renderPage("", { answer: () => refuse(500, "internal") });
		await screen.findAllByText("This could not be loaded.");
		expect(welcome()).toBeNull();
		expect(screen.queryByRole("button", { name: "Add Transaction" })).toBeNull();
	});

	test.each([
		[401, "unauthorized"],
		[403, "profile_required"],
		[400, "bad_request"],
	])("a %s is a failure too", async (status, code) => {
		renderPage("", { answer: () => refuse(status, code) });
		expect(
			(await screen.findAllByText("This could not be loaded."))[0],
		).toBeVisible();
	});

	test("a network failure is one", async () => {
		renderPage("", { answer: () => HttpResponse.error() });
		expect(
			(await screen.findAllByText("This could not be loaded."))[0],
		).toBeVisible();
	});

	test("a failed month shows the failure, not the month before", async () => {
		const { user } = renderPage("", {
			seed: dashboardAnswer({ month: "2026-11" }),
			answer: () => refuse(500, "internal"),
		});
		await user.click(previous());
		expect(
			(await screen.findAllByText("This could not be loaded."))[0],
		).toBeVisible();
		expect(monthButton("October 2026")).toBeVisible();
	});

	test("with no connection and nothing to show, it says it is offline and why, with no Retry (D-656)", async () => {
		goOffline();
		renderPage("?month=2026-10");
		expect((await screen.findAllByText("You're offline."))[0]).toBeVisible();
		expect(failure()).toBeNull();
		expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
		expect(welcome()).toBeNull();
	});

	test("offline, every widget but the heat map says so under its own title, and the heat map card stays", async () => {
		goOffline();
		renderPage("?month=2026-10");
		await screen.findAllByText("You're offline.");
		// The summary and the 7 widgets that read the month, and the heat map card's own offline
		// note, which is not one of them.
		expect(screen.getAllByText("You're offline.")).toHaveLength(9);
		expect(
			within(screen.getByRole("region", { name: "Budgets" })).getByText(
				"You're offline.",
			),
		).toBeVisible();
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
		expect(
			screen.getByRole("button", { name: "Connect to upgrade" }),
		).toBeVisible();
	});

	test("coming back online loads the month and the widgets show their figures", async () => {
		goOffline();
		renderPage("?month=2026-10");
		await screen.findAllByText("You're offline.");
		vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
		onlineManager.setOnline(true);
		act(() => {
			window.dispatchEvent(new Event("online"));
		});
		expect(await screen.findByText("Spent in October 2026")).toBeVisible();
		expect(screen.queryByText("You're offline.")).toBeNull();
		expect(
			within(screen.getByRole("region", { name: "Goals" })).getByText(
				"Vacation",
			),
		).toBeVisible();
	});

	test("a failed read fails the summary and the 7 widgets that read it, each with Retry, and keeps the heat map card (AC-F08-22)", async () => {
		renderPage("?month=2026-10", { answer: () => refuse(500, "internal") });
		await screen.findAllByText("This could not be loaded.");
		expect(failures()).toHaveLength(8);
		expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(8);
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
		for (const title of [
			"Recent Transactions",
			"Budgets",
			"Spending by category",
			"Income vs expenses",
			"Goals",
			"Coming up",
			"Investments",
		])
			expect(
				within(screen.getByRole("region", { name: title })).getByText(
					"This could not be loaded.",
				),
			).toBeVisible();
	});

	test("one Retry asks for the read again, once, and every widget shows its figures when it comes", async () => {
		let fail = true;
		const { reads, user } = renderPage("?month=2026-10", {
			answer: (month) =>
				fail ? refuse(500, "internal") : ok(dashboardAnswer({ month })),
		});
		await screen.findAllByText("This could not be loaded.");
		const before = reads.length;
		fail = false;
		await user.click(
			within(screen.getByRole("region", { name: "Budgets" })).getByRole(
				"button",
				{
					name: "Retry",
				},
			),
		);
		await waitFor(() => expect(reads.length).toBe(before + 1));
		expect(await screen.findByText("Spent in October 2026")).toBeVisible();
		await waitFor(() => expect(failures()).toHaveLength(0));
		expect(screen.getByText("Total budgeted")).toBeVisible();
	});

	test("a failure is not the skeleton: it never shows both", async () => {
		renderPage("", { answer: () => refuse(500, "internal") });
		await screen.findAllByText("This could not be loaded.");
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
			screen.getAllByRole("status", {
				name: "Loading the Dashboard",
				hidden: true,
			})[0],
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
		const live = () => screen.getByRole("status", { name: "Month" });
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
	test("has one h1, one live region for the month and one for the views' changes", () => {
		renderPage("", { seed: dashboardAnswer({ month: "2026-11" }) });
		expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
		expect(screen.getAllByRole("status", { name: "Month" })).toHaveLength(1);
		expect(
			screen.getAllByRole("status", { name: "Dashboard changes" }),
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
				<InRouter
					pathname="/dashboard"
					router={routerFake()}
				>
					<Url>
						<WithEntryDialog api={entryApi()}>
							<DashboardPage
								locale={IN}
								initialWide
								initialViewId={null}
								className="probe"
							/>
						</WithEntryDialog>
					</Url>
				</InRouter>
			</AppProviders>,
		);
		expect(container.firstElementChild).toHaveClass("probe");
	});
});

describe("the month summary (BR-F08-07, BR-F08-08, AC-F08-19)", () => {
	test("an account with Transactions sees it under the header, and no onboarding panel", () => {
		renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		expect(screen.getByText("Spent in October 2026")).toBeVisible();
		expect(screen.getByText("Where net savings went")).toBeVisible();
		expect(welcome()).toBeNull();
		const heading = screen.getByRole("heading", { level: 1 });
		const spent = screen.getByText("Spent in October 2026");
		expect(
			heading.compareDocumentPosition(spent)
				& Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	test("golden October's figures are all there", () => {
		renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		expect(
			screen.getByRole("link", {
				name: "₹31,168.00, open these Transactions",
			}),
		).toBeVisible();
		expect(
			screen.getByText("₹3,119.00 more than September (+11.1%)"),
		).toBeVisible();
		expect(screen.getByText("63.3%")).toBeVisible();
		expect(screen.getByText("2 over, 1 at limit, 1 near limit")).toBeVisible();
	});

	test("golden November, to date, reads from the server render with no request", async () => {
		const { reads } = renderPage("", { seed: novemberAnswer() });
		await act(async () => {});
		expect(screen.getByText("Spent in November 2026 · to date")).toBeVisible();
		expect(
			screen.getByText("₹12,748.00 less than October (−40.9%)"),
		).toBeVisible();
		expect(reads).toHaveLength(0);
	});

	test("an empty account sees the panel and no summary", () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		expect(screen.queryByText(/^Spent in/)).toBeNull();
		expect(screen.queryByText("Where net savings went")).toBeNull();
	});

	test("while a month loads and when it fails there is no summary", async () => {
		renderPage("?month=2026-10", { answer: () => refuse(500, "internal") });
		expect(screen.queryByText(/^Spent in/)).toBeNull();
		await screen.findAllByText("This could not be loaded.");
		expect(screen.queryByText(/^Spent in/)).toBeNull();
	});

	test("the next month shows the skeleton, never the month before's figures", async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const { user } = renderPage("", {
			seed: novemberAnswer(),
			answer: async (month) => {
				await gate;
				return ok(dashboardAnswer({ month }));
			},
		});
		await user.click(previous());
		expect(skeleton()).toBeVisible();
		expect(screen.queryByText(/^Spent in/)).toBeNull();
		release();
		expect(await screen.findByText("Spent in October 2026")).toBeVisible();
		expect(skeleton()).toBeNull();
	});

	test("a month read before shows its summary at once, in its own figures", async () => {
		const { user } = renderPage("", { seed: novemberAnswer() });
		await user.click(previous());
		expect(await screen.findByText("Spent in October 2026")).toBeVisible();
		await user.click(next());
		expect(screen.getByText("Spent in November 2026 · to date")).toBeVisible();
	});

	test("a finance write refreshes it: the figures follow the new answer", async () => {
		let spent = 1842000;
		const { queryClient } = renderPage("", {
			seed: novemberAnswer(),
			answer: (month) =>
				ok(
					novemberAnswer({
						month,
						spending: {
							outMinor: spent,
							previousOutMinor: 3116800,
							deltaMinor: spent - 3116800,
							deltaTenths: -300,
						},
					}),
				),
		});
		expect(screen.getByRole("link", { name: /^₹18,420.00/ })).toBeVisible();
		spent = 1900000;
		await act(async () => {
			await queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
		});
		expect(
			await screen.findByRole("link", { name: /^₹19,000.00/ }),
		).toBeVisible();
	});
});

describe("Pace and the month (BR-F08-29, D-651)", () => {
	const pace = () => screen.getByRole("radio", { name: "Pace" });
	const daily = () => screen.getByRole("radio", { name: "Daily" });
	const chart = () => screen.getByRole("img", { name: /^Running total/ });

	test("Pace stays when the month changes, back and forward", async () => {
		const { user } = renderPage("", { seed: novemberAnswer() });
		await user.click(pace());
		await user.click(previous());
		await screen.findByText("Spent in October 2026");
		expect(pace()).toBeChecked();
		expect(chart()).toBeInTheDocument();
		expect(screen.queryByRole("group", { name: "Daily spending" })).toBeNull();
		await user.click(next());
		expect(pace()).toBeChecked();
		expect(chart()).toBeInTheDocument();
	});

	test("each month's Pace is its own: October's sentence, then November's", async () => {
		const { user } = renderPage("", { seed: novemberAnswer() });
		await user.click(pace());
		expect(screen.getByText(/By day 2 you had spent/)).toBeVisible();
		await user.click(previous());
		expect(await screen.findByText(/By day 31 you had spent/)).toBeVisible();
	});

	test("Pace stays through the loading of the next month", async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const { user } = renderPage("", {
			seed: novemberAnswer(),
			answer: async (month) => {
				await gate;
				return ok(dashboardAnswer({ month }));
			},
		});
		await user.click(pace());
		await user.click(previous());
		expect(skeleton()).toBeVisible();
		release();
		await screen.findByText("Spent in October 2026");
		expect(pace()).toBeChecked();
	});

	test("Daily stays too, once chosen again", async () => {
		const { user } = renderPage("", { seed: novemberAnswer() });
		await user.click(pace());
		await user.click(daily());
		await user.click(previous());
		await screen.findByText("Spent in October 2026");
		expect(daily()).toBeChecked();
		expect(screen.getByRole("group", { name: "Daily spending" })).toBeVisible();
	});

	test("a month change still closes a selected day in Daily (D-643)", async () => {
		route(network, "get", "/api/transactions", () => ok(dayAnswer()));
		const { user } = renderPage("", { seed: novemberAnswer() });
		await user.click(screen.getByRole("button", { name: "1 Nov: ₹18,420.00" }));
		await screen.findByRole("dialog");
		await user.click(previous());
		await screen.findByText("Spent in October 2026");
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	test("the choice is the page's: a page opened afresh, as after a reload, starts on Daily", async () => {
		const first = renderPage("", { seed: novemberAnswer() });
		await first.user.click(pace());
		first.unmount();
		renderPage("", { seed: novemberAnswer() });
		expect(daily()).toBeChecked();
	});

	test("the Pace view of a month read from the server render needs no request", async () => {
		const { user, reads } = renderPage("", { seed: novemberAnswer() });
		await user.click(pace());
		expect(reads).toHaveLength(0);
		expect(
			screen.getByText(
				"By day 2 you had spent ₹18,420.00, ₹420.00 more than by the same day in October.",
			),
		).toBeVisible();
	});
});

describe("the skeleton while a month loads (section 6)", () => {
	test("is drawn like the summary: both halves, the control's place and the strip's", async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const { user } = renderPage("", {
			seed: novemberAnswer(),
			answer: async (month) => {
				await gate;
				return ok(dashboardAnswer({ month }));
			},
		});
		await user.click(previous());
		const status = skeleton() as HTMLElement;
		expect(status.querySelector('[data-part="spending"]')).not.toBeNull();
		expect(status.querySelector('[data-part="savings"]')).not.toBeNull();
		expect(status.querySelectorAll('[data-part="figure"]')).toHaveLength(3);
		expect(status.querySelector('[data-part="strip"]')?.children).toHaveLength(
			31,
		);
		expect(status.querySelectorAll("section")).toHaveLength(1);
		release();
		await screen.findByText("Spent in October 2026");
	});
});

describe("a selected day and the month (D-643, AC-F08-16, AC-F08-21)", () => {
	const serveDays = () =>
		route(network, "get", "/api/transactions", () => ok(dayAnswer()));

	test("selecting 12 October opens its popover; Escape closes it", async () => {
		serveDays();
		const { user } = renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		await user.click(screen.getByRole("button", { name: "12 Oct: ₹1,499.00" }));
		expect(
			await screen.findByRole("dialog", { name: "Mon, 12 Oct" }),
		).toBeVisible();
		expect(
			within(
				await screen.findByRole("dialog", { name: "Mon, 12 Oct" }),
			).getByText("Amazon Prime"),
		).toBeVisible();
		await user.keyboard("{Escape}");
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(
			screen.getByRole("button", { name: "12 Oct: ₹1,499.00" }),
		).toHaveFocus();
	});

	test("a press on the month control closes the popover and opens the month menu", async () => {
		serveDays();
		const { user } = renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		await user.click(screen.getByRole("button", { name: "12 Oct: ₹1,499.00" }));
		await screen.findByRole("dialog", { name: "Mon, 12 Oct" });
		await user.click(monthButton("October 2026"));
		expect(
			await screen.findByRole("dialog", { name: "Choose a month" }),
		).toBeVisible();
		expect(
			screen.queryByRole("dialog", { name: "Mon, 12 Oct", hidden: true }),
		).toBeNull();
	});

	test("a press on the page's heading closes it", async () => {
		serveDays();
		const { user } = renderPage("?month=2026-10", {
			seed: dashboardAnswer({ month: "2026-10" }),
		});
		await user.click(screen.getByRole("button", { name: "12 Oct: ₹1,499.00" }));
		await screen.findByRole("dialog");
		await user.click(screen.getByRole("heading", { level: 1 }));
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	test("changing the month closes the popover", async () => {
		serveDays();
		const { user } = renderPage("", { seed: novemberAnswer() });
		await user.click(screen.getByRole("button", { name: "1 Nov: ₹18,420.00" }));
		await screen.findByRole("dialog", { name: "Sun, 1 Nov" });
		await user.click(previous());
		await screen.findByText("Spent in October 2026");
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	test("coming back to the month finds no day selected", async () => {
		serveDays();
		const { user } = renderPage("", { seed: novemberAnswer() });
		await user.click(screen.getByRole("button", { name: "1 Nov: ₹18,420.00" }));
		await screen.findByRole("dialog");
		await user.click(previous());
		await user.click(next());
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(
			screen.getByRole("button", { name: "1 Nov: ₹18,420.00" }),
		).toHaveAttribute("aria-pressed", "false");
	});

	test("a failed popover never fails the page", async () => {
		route(network, "get", "/api/transactions", () => refuse(500, "internal"));
		const { user } = renderPage("", { seed: novemberAnswer() });
		await user.click(screen.getByRole("button", { name: "1 Nov: ₹18,420.00" }));
		expect(await screen.findByText("This could not be loaded.")).toBeVisible();
		expect(screen.getByText("Spent in November 2026 · to date")).toBeVisible();
	});
});

describe("the widgets under the summary (BR-F08-09 to BR-F08-17, AC-F08-31, AC-F08-32)", () => {
	const october = () =>
		dashboardAnswer({ month: "2026-10", recent: goldenRecent() });
	const region = (name: string) => screen.getByRole("region", { name });
	const TITLES = [
		"Recent Transactions",
		"Budgets",
		"Spending by category",
		"Income vs expenses",
		"Goals",
		"Coming up",
		"Investments",
	];

	test("an account with Transactions sees Overview: the 7 widgets and the heat map card, in order, under the summary", () => {
		renderPage("?month=2026-10", { seed: october() });
		const order = [...document.querySelectorAll("[data-widget]")].map((box) =>
			box.getAttribute("data-widget"),
		);
		expect(order).toEqual([
			"recent",
			"budgets",
			"categories",
			"incomeExpenses",
			"goals",
			"upcoming",
			"investments",
			"heatmap",
		]);
		for (const title of TITLES) expect(region(title)).toBeVisible();
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
		const summary = screen.getByText("Spent in October 2026");
		const grid = document.querySelector("[data-columns]")!;
		expect(
			summary.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	test("each widget shows golden October's figures", () => {
		renderPage("?month=2026-10", { seed: october() });
		expect(
			within(region("Recent Transactions")).getAllByRole("link", {
				name: /Swiggy/,
			}),
		).toHaveLength(2);
		expect(within(region("Budgets")).getByText("Total budgeted")).toBeVisible();
		expect(
			within(region("Budgets")).getByText("Not budgeted: Housing ₹18,000.00"),
		).toBeVisible();
		expect(
			within(region("Spending by category")).getByText("₹18,000.00"),
		).toBeVisible();
		expect(
			screen.getByRole("img", { name: /^Income and spending/ }),
		).toBeVisible();
		expect(
			within(region("Goals")).getByRole("link", { name: /^Vacation, 16\.7%/ }),
		).toBeVisible();
		expect(
			within(region("Coming up")).getByText(
				"₹20,273.92 a month across 4 Subscriptions",
			),
		).toBeVisible();
		expect(
			within(region("Investments")).getByText("No investments yet."),
		).toBeVisible();
	});

	test("the widgets are the grid's own width: one column when it measures narrow", () => {
		renderPage("?month=2026-10", { seed: october() });
		expect(document.querySelector("[data-columns]")).toHaveAttribute(
			"data-columns",
			"1",
		);
	});

	test("an empty account keeps the onboarding panel and the Investments widget, and no other widget", () => {
		renderPage("", { seed: emptyAccount("2026-11") });
		expect(welcome()).toBeVisible();
		expect(
			[...document.querySelectorAll("[data-widget]")].map((box) =>
				box.getAttribute("data-widget"),
			),
		).toEqual(["investments"]);
		expect(region("Investments")).toBeVisible();
		expect(screen.queryByRole("region", { name: "Budgets" })).toBeNull();
		expect(screen.queryByText("Part of Daybook Premium")).toBeNull();
	});

	test("while the next month loads each widget shows a skeleton of its own, and the heat map card stays", async () => {
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const { user } = renderPage("", {
			seed: novemberAnswer(),
			answer: async (month) => {
				await gate;
				return ok(dashboardAnswer({ month, recent: goldenRecent() }));
			},
		});
		await user.click(previous());
		for (const title of TITLES) {
			expect(
				within(region(title)).getByRole("status", {
					name: "Loading the Dashboard",
				}),
			).toHaveAttribute("aria-busy", "true");
		}
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
		release();
		expect(await screen.findByText("Total budgeted")).toBeVisible();
		expect(
			screen.queryAllByRole("status", { name: "Loading the Dashboard" }),
		).toHaveLength(0);
	});

	test("the next month brings its own figures into the widgets", async () => {
		const { user } = renderPage("", { seed: novemberAnswer() });
		expect(
			within(region("Budgets")).getByRole("link", { name: "View all" }),
		).toHaveAttribute("href", "/budgets?month=2026-11");
		route(network, "get", "/api/dashboard", () => ok(october()));
		await user.click(previous());
		await waitFor(() =>
			expect(
				within(region("Budgets")).getByRole("link", { name: "View all" }),
			).toHaveAttribute("href", "/budgets?month=2026-10"),
		);
		expect(
			within(region("Recent Transactions")).getByRole("link", {
				name: "View all",
			}),
		).toHaveAttribute("href", "/transactions?from=2026-10-01&to=2026-10-31");
	});

	test("a finance write refreshes the widgets with the new answer", async () => {
		const { queryClient } = renderPage("?month=2026-10", { seed: october() });
		expect(
			within(region("Budgets")).queryByText("No Budgets for October 2026."),
		).toBeNull();
		const base = october();
		route(network, "get", "/api/dashboard", () =>
			ok({
				...base,
				budgets: { ...base.budgets, count: 0, top: [], unbudgeted: [] },
			}),
		);
		await act(async () => {
			await queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
		});
		expect(
			await within(region("Budgets")).findByText(
				"No Budgets for October 2026.",
			),
		).toBeVisible();
	});

	test("Add a Budget on an empty Budgets widget opens the month's Budgets", async () => {
		const answer = october();
		const { user, router } = renderPage("?month=2026-10", {
			seed: {
				...answer,
				budgets: { ...answer.budgets, count: 0, top: [], unbudgeted: [] },
			},
		});
		await user.click(
			within(region("Budgets")).getByRole("button", { name: "Add a Budget" }),
		);
		expect(router.push).toHaveBeenCalledWith("/budgets?month=2026-10");
	});

	test("pressing the income chart's October bar opens October's income Transactions", async () => {
		const { user, router } = renderPage("?month=2026-10", { seed: october() });
		await user.click(screen.getByRole("button", { name: "mark 0 11" }));
		expect(router.push).toHaveBeenCalledWith(
			"/transactions?from=2026-10-01&to=2026-10-31&type=income",
		);
	});

	test("Upgrade on the heat map card opens Billing", async () => {
		const { user, router } = renderPage("?month=2026-10", { seed: october() });
		await user.click(screen.getByRole("button", { name: "Upgrade" }));
		expect(router.push).toHaveBeenCalledWith(
			"/settings/billing?from=analytics.heatmap.view",
		);
	});

	test("a widget that fails while drawing fails alone, and the page stays", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const answer = october();
		// Rows the widget cannot draw: an item whose day has no date.
		const broken = {
			...answer,
			recent: {
				items: [{ ...answer.recent.items[0]!, occurredAt: "not a time" }],
				groups: [],
			},
		};
		renderPage("?month=2026-10", { seed: broken });
		await waitFor(() =>
			expect(
				within(region("Recent Transactions")).getByText(
					"This could not be loaded.",
				),
			).toBeVisible(),
		);
		expect(within(region("Budgets")).getByText("Total budgeted")).toBeVisible();
		expect(screen.getByText("Spent in October 2026")).toBeVisible();
	});
});

describe("views and Customize (BR-F08-25 to BR-F08-28, AC-F08-35, AC-F08-36)", () => {
	const VIEW = layoutAnswer().views[0]!;
	const october = () =>
		dashboardAnswer({ month: "2026-10", recent: goldenRecent() });
	const page = (
		options: {
			views?: LayoutAnswer["views"];
			viewId?: string | null;
			seed?: DashboardAnswer;
		} = {},
	) =>
		renderPage("?month=2026-10", {
			seed: options.seed ?? october(),
			views: options.views ?? [VIEW],
			viewId: options.viewId ?? null,
		});
	const order = () =>
		[...document.querySelectorAll("[data-widget]")].map((box) =>
			box.getAttribute("data-widget"),
		);
	const cookie = () =>
		document.cookie
			.split("; ")
			.find((entry) => entry.startsWith(`${DASHBOARD_VIEW_COOKIE}=`))
			?.split("=")[1];
	const customize = () => screen.getByRole("button", { name: "Customize" });
	const newView = () => screen.getByRole("button", { name: "New view" });
	const pillsList = () =>
		within(
			screen.getByRole("radiogroup", { name: "Dashboard views" }),
		).getAllByRole("radio");
	const bar = () => screen.getByRole("region", { name: /^Editing/ });
	const live = () => screen.getByRole("status", { name: "Dashboard changes" });
	const box = (id: string) =>
		document.querySelector<HTMLElement>(`[data-widget="${id}"]`)!;
	const toolbar = (title: string) =>
		screen.getByRole("toolbar", { name: `${title} layout` });
	const OVERVIEW = defaultWidgets().map((entry) => entry.id);
	const withoutInvestments = OVERVIEW.filter((id) => id !== "investments");
	const FIVE = [1, 2, 3, 4, 5].map((n) => ({
		...VIEW,
		id: `0192f0c4-7a1e-7c3b-9d2a-00000000000${n}`,
		name: `View ${n}`,
	}));

	afterEach(() => {
		document.cookie = `${DASHBOARD_VIEW_COOKIE}=; Max-Age=0; Path=/`;
	});

	describe("the pills", () => {
		test("are Overview and the user's views, above the summary, with New view after them and Customize at the end", () => {
			page({ viewId: VIEW.id });
			const group = screen.getByRole("radiogroup", {
				name: "Dashboard views",
			});
			expect(
				within(group)
					.getAllByRole("radio")
					.map((radio) => radio.textContent),
			).toEqual(["Overview", "Budget watch"]);
			const summary = screen.getByText("Spent in October 2026");
			expect(
				group.compareDocumentPosition(summary)
					& Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
			expect(
				group.compareDocumentPosition(newView())
					& Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
			expect(
				newView().compareDocumentPosition(customize())
					& Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
		});

		test("on Overview there is New view and no Customize, since Overview has nothing to edit", () => {
			page();
			expect(newView()).toBeVisible();
			expect(screen.queryByRole("button", { name: "Customize" })).toBeNull();
		});

		test("without a cookie Overview shows, and the cookie says so", () => {
			page();
			expect(screen.getByRole("radio", { name: "Overview" })).toBeChecked();
			expect(order()).toEqual(OVERVIEW);
			expect(cookie()).toBe("overview");
		});

		test("the view the cookie names shows from the start, with its own order, sizes and hidden widgets", () => {
			page({ viewId: VIEW.id });
			expect(
				screen.getByRole("radio", { name: "Budget watch" }),
			).toBeChecked();
			expect(order()).toEqual(withoutInvestments);
			expect(box("budgets")).toHaveAttribute("data-size", "4");
			expect(cookie()).toBe(VIEW.id);
		});

		test("a cookie that names a view the user does not have shows Overview, and is rewritten", () => {
			document.cookie = `${DASHBOARD_VIEW_COOKIE}=0192f0c4-7a1e-7c3b-9d2a-0000000000ff; Path=/`;
			page({ viewId: "0192f0c4-7a1e-7c3b-9d2a-0000000000ff" });
			expect(screen.getByRole("radio", { name: "Overview" })).toBeChecked();
			expect(cookie()).toBe("overview");
		});

		test("choosing a pill shows its view and writes the cookie; choosing Overview again shows Overview", async () => {
			const { user } = page();
			await user.click(screen.getByRole("radio", { name: "Budget watch" }));
			expect(order()).toEqual(withoutInvestments);
			expect(cookie()).toBe(VIEW.id);
			await user.click(screen.getByRole("radio", { name: "Overview" }));
			expect(order()).toEqual(OVERVIEW);
			expect(cookie()).toBe("overview");
		});

		test("the view's widgets keep following the month", async () => {
			const { user } = page({ viewId: VIEW.id });
			route(network, "get", "/api/dashboard", () =>
				ok(dashboardAnswer({ month: "2026-09" })),
			);
			await user.click(previous());
			await waitFor(() =>
				expect(
					within(
						screen.getByRole("region", { name: "Budgets" }),
					).getByRole("link", { name: "View all" }),
				).toHaveAttribute("href", "/budgets?month=2026-09"),
			);
			expect(order()).toEqual(withoutInvestments);
		});

		test("are not there for an empty account, which shows the onboarding panel", () => {
			renderPage("", { seed: emptyAccount("2026-11"), views: [VIEW] });
			expect(screen.queryByRole("radiogroup")).toBeNull();
			expect(screen.queryByRole("button", { name: "Customize" })).toBeNull();
			expect(welcome()).toBeVisible();
		});

		test("stay, with New view and Customize, when the dashboard read fails (AC-F08-22)", async () => {
			renderPage("?month=2026-10", {
				answer: () => refuse(500, "internal"),
				views: [VIEW],
				viewId: VIEW.id,
			});
			await screen.findAllByText("This could not be loaded.");
			expect(
				screen.getByRole("radiogroup", { name: "Dashboard views" }),
			).toBeVisible();
			expect(newView()).toBeVisible();
			expect(customize()).toBeVisible();
		});

		test("stay while the month loads", () => {
			renderPage("?month=2026-10", {
				answer: async (month) => {
					await delay(30);
					return ok(dashboardAnswer({ month }));
				},
				views: [VIEW],
			});
			expect(skeleton()).not.toBeNull();
			expect(
				screen.getByRole("radiogroup", { name: "Dashboard views" }),
			).toBeVisible();
		});
	});

	describe("New view", () => {
		test("makes My view, shows it, opens the bar, and says it is a copy in a toast", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(screen.getByRole("radio", { name: "My view" })).toBeChecked();
			expect(bar()).toHaveAccessibleName("Editing “My view”");
			expect(
				await screen.findByText(
					"Overview is ours, so you are editing your own copy of it.",
				),
			).toBeInTheDocument();
			// It is a toast, which a screen reader reads itself, so the live region stays out of it.
			expect(live()).not.toHaveTextContent("Overview is ours");
			expect(order()).toEqual(OVERVIEW);
		});

		test("the copy's id is a UUIDv7 and the cookie names it", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(cookie()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab]/);
		});

		test("its button gives way to the bar, which sits under the pills and over the summary", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(screen.queryByRole("button", { name: "Customize" })).toBeNull();
			const pills = screen.getByRole("radiogroup", {
				name: "Dashboard views",
			});
			const summary = screen.getByText("Spent in October 2026");
			expect(
				pills.compareDocumentPosition(bar())
					& Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
			expect(
				bar().compareDocumentPosition(summary)
					& Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
		});

		test("every widget gets its toolbar", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(screen.getAllByRole("toolbar")).toHaveLength(8);
		});

		test("focus starts on the bar's title", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(screen.getByText("Editing “My view”")).toHaveFocus();
		});

		test("at 5 views of the user's own New view rests and says why, in sight, before it is pressed", async () => {
			const { user } = page({ views: FIVE });
			expect(newView()).toHaveAttribute("aria-disabled", "true");
			expect(
				screen.getByText("You can save up to 5 views of your own."),
			).toBeVisible();
			expect(newView()).toHaveAccessibleDescription(
				"You can save up to 5 views of your own.",
			);
			await user.click(newView());
			expect(screen.queryByRole("region", { name: /^Editing/ })).toBeNull();
			expect(screen.getByRole("radio", { name: "Overview" })).toBeChecked();
			expect(pillsList()).toHaveLength(6);
		});

		test("the reason sits under the pills, near the button, not at the end of the page", () => {
			page({ views: FIVE });
			const group = screen.getByRole("radiogroup", {
				name: "Dashboard views",
			});
			const reason = screen.getByText(
				"You can save up to 5 views of your own.",
			);
			const summary = screen.getByText("Spent in October 2026");
			expect(
				group.compareDocumentPosition(reason)
					& Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
			expect(
				reason.compareDocumentPosition(summary)
					& Node.DOCUMENT_POSITION_FOLLOWING,
			).toBeTruthy();
		});

		test("the reason stays whichever view is shown, and goes when a view is deleted", async () => {
			const { user } = page({ views: FIVE, viewId: FIVE[0]!.id });
			expect(
				screen.getByText("You can save up to 5 views of your own."),
			).toBeVisible();
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Delete" }));
			await user.click(
				within(screen.getByRole("alertdialog")).getByRole("button", {
					name: "Delete view",
				}),
			);
			await waitFor(() =>
				expect(
					screen.queryByText("You can save up to 5 views of your own."),
				).toBeNull(),
			);
			expect(newView()).not.toHaveAttribute("aria-disabled");
		});

		test("on one of the 5 own views Customize still opens", async () => {
			const { user } = page({ views: FIVE, viewId: FIVE[0]!.id });
			await user.click(customize());
			expect(bar()).toHaveAccessibleName("Editing “View 1”");
		});
	});

	describe("Customize on an own view", () => {
		test("opens it with no notice, and hidden widgets as chips", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			expect(bar()).toHaveAccessibleName("Editing “Budget watch”");
			expect(screen.queryByText(/Overview is ours/)).toBeNull();
			expect(
				screen.getByRole("button", { name: "+ Investments" }),
			).toBeVisible();
			expect(screen.getAllByRole("toolbar")).toHaveLength(7);
		});

		test("a change is read by the live region and shown by the screen, with no line or toast of its own, and Done clears it", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			expect(live()).toHaveTextContent("Goals hidden.");
			expect(screen.getAllByText("Goals hidden.")).toHaveLength(1);
			await user.click(screen.getByRole("button", { name: "Done" }));
			expect(screen.queryByText("Goals hidden.")).toBeNull();
			expect(screen.queryByRole("region", { name: /^Editing/ })).toBeNull();
			expect(screen.queryAllByRole("toolbar")).toHaveLength(0);
		});

		test("hiding a widget moves focus to the bar's title, not to nothing, and a refused hide leaves it where it is (D-669)", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			expect(screen.getByText(/^Editing/)).toHaveFocus();
			expect(document.body).not.toHaveFocus();
			// Keyboard: Enter on a toolbar's Hide does the same.
			screen.getByRole("button", { name: "Hide Coming up" }).focus();
			await user.keyboard("{Enter}");
			expect(screen.getByText(/^Editing/)).toHaveFocus();
			// A size or a move keeps focus on the widget's own button.
			const size = screen.getByRole("button", { name: "Budgets size Full" });
			await user.click(size);
			expect(size).toHaveFocus();
		});

		test("Done returns focus to Customize", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Done" }));
			expect(customize()).toHaveFocus();
		});

		test("the pills and New view rest while Customize is open: the view leaves with Done or Cancel (D-661)", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			for (const radio of pillsList()) expect(radio).toBeDisabled();
			expect(newView()).toHaveAttribute("aria-disabled", "true");
			await user.click(screen.getByRole("radio", { name: "Overview" }));
			await user.click(newView());
			expect(bar()).toHaveAccessibleName("Editing “Budget watch”");
			expect(
				screen.getByRole("radio", { name: "Budget watch" }),
			).toBeChecked();
			expect(pillsList()).toHaveLength(2);
			expect(order()).toEqual(withoutInvestments);
		});

		test("after Done the pills work again", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Done" }));
			await user.click(screen.getByRole("radio", { name: "Overview" }));
			expect(order()).toEqual(OVERVIEW);
			expect(newView()).not.toHaveAttribute("aria-disabled");
		});

		test("changing the month keeps Customize open on the same view", async () => {
			const { user } = page({ viewId: VIEW.id });
			route(network, "get", "/api/dashboard", () =>
				ok(dashboardAnswer({ month: "2026-09" })),
			);
			await user.click(customize());
			await user.click(previous());
			await screen.findAllByRole("toolbar");
			expect(bar()).toHaveAccessibleName("Editing “Budget watch”");
		});
	});

	describe("moving, sizing, hiding and adding widgets", () => {
		test("Move earlier puts Budgets first, and the order follows; the live region says where", async () => {
			const { user } = page();
			await user.click(newView());
			await user.click(
				screen.getByRole("button", { name: "Move Budgets earlier" }),
			);
			expect(order().slice(0, 2)).toEqual(["budgets", "recent"]);
			expect(live()).toHaveTextContent("Budgets moved to position 1 of 8.");
		});

		test("Move later, and the first and last widgets cannot go further", async () => {
			const { user } = page();
			await user.click(newView());
			expect(
				screen.getByRole("button", {
					name: "Move Recent Transactions earlier",
				}),
			).toHaveAttribute("aria-disabled", "true");
			expect(
				screen.getByRole("button", { name: "Move Calendar heat map later" }),
			).toHaveAttribute("aria-disabled", "true");
			await user.click(
				screen.getByRole("button", {
					name: "Move Recent Transactions later",
				}),
			);
			expect(order().slice(0, 2)).toEqual(["budgets", "recent"]);
			expect(
				screen.getByRole("button", { name: "Move Budgets earlier" }),
			).toHaveAttribute("aria-disabled", "true");
		});

		test("Alt+Down on a focused widget moves it, and focus stays on it", async () => {
			const { user } = page();
			await user.click(newView());
			const link = within(box("recent")).getByRole("link", {
				name: "View all",
			});
			link.focus();
			await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
			expect(order().slice(0, 2)).toEqual(["budgets", "recent"]);
			expect(live()).toHaveTextContent(
				"Recent Transactions moved to position 2 of 8.",
			);
			expect(link).toHaveFocus();
		});

		test("Alt+Up moves it back", async () => {
			const { user } = page();
			await user.click(newView());
			const link = within(box("budgets")).getByRole("link", {
				name: "View all",
			});
			link.focus();
			await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
			expect(order().slice(0, 2)).toEqual(["budgets", "recent"]);
		});

		test("Alt+Up on the first widget does nothing", async () => {
			const { user } = page();
			await user.click(newView());
			within(box("recent")).getByRole("link", { name: "View all" }).focus();
			await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
			expect(order()).toEqual(OVERVIEW);
		});

		test("Budgets size Full makes it full width, announces it, and marks the button", async () => {
			const { user } = page();
			await user.click(newView());
			await user.click(
				screen.getByRole("button", { name: "Budgets size Full" }),
			);
			expect(box("budgets")).toHaveAttribute("data-size", "6");
			expect(live()).toHaveTextContent("Budgets is now Full width.");
			expect(
				within(toolbar("Budgets")).getByRole("button", {
					name: "Budgets size Full",
					pressed: true,
				}),
			).toBeVisible();
		});

		test("a half becomes two thirds, and the widget keeps that size", async () => {
			const { user } = page();
			await user.click(newView());
			expect(box("budgets")).toHaveAttribute("data-size", "3");
			await user.click(screen.getByRole("button", { name: "Budgets size ⅔" }));
			expect(live()).toHaveTextContent("Budgets is now ⅔ width.");
			expect(box("budgets")).toHaveAttribute("data-size", "4");
		});

		test("the size it has changes nothing and announces nothing", async () => {
			const { user } = page();
			await user.click(newView());
			await user.click(screen.getByRole("button", { name: "Budgets size ½" }));
			expect(live()).not.toHaveTextContent(/width/);
		});

		test("Hide removes the widget, announces it, and adds its chip", async () => {
			const { user } = page();
			await user.click(newView());
			await user.click(
				screen.getByRole("button", { name: "Hide Recent Transactions" }),
			);
			expect(order()).not.toContain("recent");
			expect(live()).toHaveTextContent("Recent Transactions hidden.");
			expect(
				screen.getByRole("button", { name: "+ Recent Transactions" }),
			).toBeVisible();
		});

		test("the chip adds it back at the end, announces it, and focus returns to the bar", async () => {
			const { user } = page();
			await user.click(newView());
			await user.click(
				screen.getByRole("button", { name: "Hide Recent Transactions" }),
			);
			await user.click(
				screen.getByRole("button", { name: "+ Recent Transactions" }),
			);
			expect(order().at(-1)).toBe("recent");
			expect(live()).toHaveTextContent("Recent Transactions added.");
			expect(
				screen.queryByRole("button", { name: "+ Recent Transactions" }),
			).toBeNull();
			expect(screen.getByText(/^Editing/)).toHaveFocus();
		});

		test("hiding the last visible widget is refused with a toast, which is in sight", async () => {
			const only = {
				...VIEW,
				widgets: defaultWidgets().map((entry) => ({
					...entry,
					hidden: entry.id !== "goals",
				})),
			};
			const { user } = page({ views: [only], viewId: only.id });
			await user.click(customize());
			expect(order()).toEqual(["goals"]);
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			expect(order()).toEqual(["goals"]);
			expect(
				await screen.findByText(
					"Keep at least one widget on your dashboard.",
				),
			).toBeInTheDocument();
		});

		test("the heat map card gets a toolbar too, and can be hidden and added", async () => {
			const { user } = page();
			await user.click(newView());
			await user.click(
				screen.getByRole("button", { name: "Hide Calendar heat map" }),
			);
			expect(screen.queryByText("Part of Daybook Premium")).toBeNull();
			await user.click(
				screen.getByRole("button", { name: "+ Calendar heat map" }),
			);
			expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
		});

		test("each box is outlined while editing, and the outline goes with Done", async () => {
			const { user } = page();
			await user.click(newView());
			expect(box("recent").className).toContain("outline");
			await user.click(screen.getByRole("button", { name: "Done" }));
			expect(box("recent").className).not.toContain("outline");
		});
	});

	describe("Reset, Rename and Delete", () => {
		test("Reset asks, then sets Overview's widgets and sizes, keeps the name, and announces it", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(
				screen.getByRole("button", { name: "Reset to default" }),
			);
			await user.click(
				within(
					screen.getByRole("alertdialog", {
						name: "Reset your dashboard to the default layout?",
					}),
				).getByRole("button", { name: "Reset" }),
			);
			expect(order()).toEqual(OVERVIEW);
			expect(box("budgets")).toHaveAttribute("data-size", "3");
			expect(bar()).toHaveAccessibleName("Editing “Budget watch”");
			expect(live()).toHaveTextContent("Reset to the default layout.");
		});

		test("Cancel on the reset question changes nothing", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(
				screen.getByRole("button", { name: "Reset to default" }),
			);
			await user.click(
				within(screen.getByRole("alertdialog")).getByRole("button", {
					name: "Cancel",
				}),
			);
			expect(order()).toEqual(withoutInvestments);
		});

		test("Rename changes the title and the pill", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Rename" }));
			const dialog = screen.getByRole("dialog", { name: "Rename view" });
			const field = within(dialog).getByRole("textbox", { name: "Name" });
			await user.clear(field);
			await user.type(field, "Weekly");
			await user.click(within(dialog).getByRole("button", { name: "Save" }));
			await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
			expect(bar()).toHaveAccessibleName("Editing “Weekly”");
			expect(screen.getByRole("radio", { name: "Weekly" })).toBeChecked();
			expect(screen.queryByRole("radio", { name: "Budget watch" })).toBeNull();
		});

		test("Rename refuses an empty name", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Rename" }));
			const dialog = screen.getByRole("dialog", { name: "Rename view" });
			await user.clear(within(dialog).getByRole("textbox", { name: "Name" }));
			await user.click(within(dialog).getByRole("button", { name: "Save" }));
			await waitFor(() =>
				expect(
					within(dialog).getByRole("textbox", { name: "Name" }),
				).toHaveAccessibleDescription("Enter a name for this view."),
			);
		});

		test("Delete asks, then shows Overview, removes the pill, ends Customize and returns focus", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Delete" }));
			const dialog = screen.getByRole("alertdialog", {
				name: "Delete “Budget watch”?",
			});
			expect(
				within(dialog).getByText("This view is removed on every device."),
			).toBeVisible();
			await user.click(
				within(dialog).getByRole("button", { name: "Delete view" }),
			);
			await waitFor(() =>
				expect(screen.queryByRole("alertdialog")).toBeNull(),
			);
			expect(screen.getByRole("radio", { name: "Overview" })).toBeChecked();
			expect(screen.queryByRole("radio", { name: "Budget watch" })).toBeNull();
			expect(screen.queryByRole("region", { name: /^Editing/ })).toBeNull();
			expect(order()).toEqual(OVERVIEW);
			expect(cookie()).toBe("overview");
			await waitFor(() => expect(newView()).toHaveFocus());
		});

		test("Cancel on the delete question keeps the view", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Delete" }));
			await user.click(
				within(screen.getByRole("alertdialog")).getByRole("button", {
					name: "Cancel",
				}),
			);
			expect(
				screen.getByRole("radio", { name: "Budget watch" }),
			).toBeChecked();
			expect(bar()).toBeVisible();
		});

		test("a copy of Overview can be deleted at once, leaving the pills as they were", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			await user.click(screen.getByRole("button", { name: "Delete" }));
			await user.click(
				within(screen.getByRole("alertdialog")).getByRole("button", {
					name: "Delete view",
				}),
			);
			await waitFor(() => expect(pillsList()).toHaveLength(1));
			expect(screen.getByRole("radio", { name: "Overview" })).toBeChecked();
		});
	});

	describe("Cancel and New view (D-660)", () => {
		const cancel = () => screen.getByRole("button", { name: "Cancel" });

		test("Cancel puts the view back as it was when Customize opened: order, sizes, visibility and name", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(
				screen.getByRole("button", { name: "Move Budgets later" }),
			);
			await user.click(
				screen.getByRole("button", { name: "Budgets size Full" }),
			);
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			await user.click(screen.getByRole("button", { name: "+ Investments" }));
			await user.click(screen.getByRole("button", { name: "Rename" }));
			const dialog = screen.getByRole("dialog", { name: "Rename view" });
			const field = within(dialog).getByRole("textbox", { name: "Name" });
			await user.clear(field);
			await user.type(field, "Weekly");
			await user.click(within(dialog).getByRole("button", { name: "Save" }));
			await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
			await user.click(cancel());
			expect(order()).toEqual(withoutInvestments);
			expect(box("budgets")).toHaveAttribute("data-size", "4");
			expect(
				screen.getByRole("radio", { name: "Budget watch" }),
			).toBeChecked();
			expect(screen.queryByRole("radio", { name: "Weekly" })).toBeNull();
			expect(screen.queryByRole("region", { name: /^Editing/ })).toBeNull();
		});

		test("says the changes are discarded in a toast, returns focus to Customize, and the next Customize starts from the restored view", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			await user.click(cancel());
			expect(
				await screen.findByText("Changes discarded."),
			).toBeInTheDocument();
			expect(customize()).toHaveFocus();
			await user.click(customize());
			expect(order()).toEqual(withoutInvestments);
			expect(
				screen.getByRole("button", { name: "+ Investments" }),
			).toBeVisible();
			expect(screen.queryByRole("button", { name: "+ Goals" })).toBeNull();
		});

		test("with nothing changed it only closes, and says nothing", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(cancel());
			expect(order()).toEqual(withoutInvestments);
			expect(screen.queryByRole("region", { name: /^Editing/ })).toBeNull();
			// Nothing was discarded: no toast, now or a moment later.
			await new Promise((resolve) => setTimeout(resolve, 100));
			expect(screen.queryByText("Changes discarded.")).toBeNull();
		});

		test("Cancel on a view New view just made discards it and shows Overview", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			await user.click(cancel());
			expect(pillsList()).toHaveLength(1);
			expect(screen.getByRole("radio", { name: "Overview" })).toBeChecked();
			expect(screen.queryByRole("radio", { name: "My view" })).toBeNull();
			expect(cookie()).toBe("overview");
			expect(
				await screen.findByText("New view discarded."),
			).toBeInTheDocument();
			expect(newView()).toHaveFocus();
		});

		test("a message right after another replaces it: the old toast is dismissed, the new one shows", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(
				await screen.findByText(/^Overview is ours, so you are editing/),
			).toBeInTheDocument();
			await user.click(cancel());
			expect(
				await screen.findByText("New view discarded."),
			).toBeInTheDocument();
			await waitFor(() =>
				expect(
					screen.queryByText(/^Overview is ours, so you are editing/),
				).toBeNull(),
			);
			expect(screen.getAllByText("New view discarded.")).toHaveLength(1);
		});

		test("Done keeps a new view, which Cancel can then no longer take back", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			await user.click(screen.getByRole("button", { name: "Done" }));
			expect(screen.getByRole("radio", { name: "My view" })).toBeChecked();
			expect(customize()).toBeVisible();
			expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
		});

		test("New view from an own view, once Done, starts from Overview's widgets, and the view left keeps what was kept", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			await user.click(screen.getByRole("button", { name: "Done" }));
			await user.click(newView());
			expect(bar()).toHaveAccessibleName("Editing “My view”");
			expect(order()).toEqual(OVERVIEW);
			await user.click(screen.getByRole("button", { name: "Done" }));
			await user.click(screen.getByRole("radio", { name: "Budget watch" }));
			expect(order()).toEqual(
				withoutInvestments.filter((id) => id !== "goals"),
			);
		});

		test("at 5 views New view rests from an own view too, and the reason shows", async () => {
			const { user } = page({ views: FIVE, viewId: FIVE[0]!.id });
			await user.click(newView());
			expect(
				screen.getByText("You can save up to 5 views of your own."),
			).toBeVisible();
			expect(pillsList()).toHaveLength(6);
			expect(screen.getByRole("radio", { name: "View 1" })).toBeChecked();
			expect(screen.queryByRole("region", { name: /^Editing/ })).toBeNull();
		});

		test("every new view is named apart: My view, My view 2, My view 3", async () => {
			const { user } = page({ views: [] });
			for (let n = 0; n < 3; n++) {
				await user.click(newView());
				await user.click(screen.getByRole("button", { name: "Done" }));
			}
			expect(pillsList().map((pill) => pill.textContent)).toEqual([
				"Overview",
				"My view",
				"My view 2",
				"My view 3",
			]);
		});

		test("the Customize bar stays in sight while the page scrolls", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(bar()).toHaveClass("md:sticky");
		});

		test("the bar has Cancel before Done", async () => {
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			const buttons = within(bar()).getAllByRole("button");
			expect(buttons.at(-2)).toHaveAccessibleName("Cancel");
			expect(buttons.at(-1)).toHaveAccessibleName("Done");
		});
	});

	describe("the messages do not pile up (D-663)", () => {
		test("a new notice replaces the one on the screen", async () => {
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(
				await screen.findByText(
					"Overview is ours, so you are editing your own copy of it.",
				),
			).toBeInTheDocument();
			await user.click(screen.getByRole("button", { name: "Cancel" }));
			expect(
				await screen.findByText("New view discarded."),
			).toBeInTheDocument();
			await waitFor(() =>
				expect(
					screen.queryByText(
						"Overview is ours, so you are editing your own copy of it.",
					),
				).toBeNull(),
			);
		});
	});

	// AC-F08-20, AC-F08-37
	describe("saving the views (BR-F08-22, D-641, D-665, D-666, D-667, AC-F08-20)", () => {
		const putsOf = (calls: { method: string }[]) =>
			calls.filter((call) => call.method === "PUT");
		const stored = (...views: LayoutAnswer["views"]) => ({ views });
		const THROUGH = { timeout: 4000 };

		test("an edit is applied at once and sent one second later as one PUT with the changed view", async () => {
			const sent = route(network, "put", "/api/layout", () =>
				ok({ views: [VIEW], results: [{ id: VIEW.id, applied: true }] }),
			);
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			expect(order()).not.toContain("goals");
			expect(sent).toHaveLength(0);
			await waitFor(() => expect(putsOf(sent)).toHaveLength(1), THROUGH);
			const body = sent[0]!.body as {
				formatVersion: number;
				views: { id: string; widgets: { id: string; hidden: boolean }[] }[];
			};
			expect(body.formatVersion).toBe(1);
			expect(body.views.map((each) => each.id)).toEqual([VIEW.id]);
			expect(
				body.views[0]!.widgets.find((entry) => entry.id === "goals")?.hidden,
			).toBe(true);
			expect(order()).not.toContain("goals");
		});

		test("opening Customize and pressing Done sends nothing", async () => {
			const sent = route(network, "put", "/api/layout", () =>
				ok({ views: [VIEW], results: [] }),
			);
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Done" }));
			await new Promise((resolve) => setTimeout(resolve, 1300));
			expect(sent).toHaveLength(0);
		});

		test("New view is sent as a view of its own with Overview's widgets", async () => {
			const sent = route(network, "put", "/api/layout", (call) => {
				const [made] = (call.body as { views: { id: string }[] }).views;
				return ok({ views: [], results: [{ id: made!.id, applied: true }] });
			});
			const { user } = page({ views: [] });
			await user.click(newView());
			await waitFor(() => expect(putsOf(sent)).toHaveLength(1), THROUGH);
			const [made] = (
				sent[0]!.body as {
					views: {
						name: string;
						deleted: boolean;
						widgets: { id: string }[];
					}[];
				}
			).views;
			expect(made).toMatchObject({ name: "My view", deleted: false });
			expect(made!.widgets.map((entry) => entry.id)).toEqual(OVERVIEW);
		});

		test("a failed send shows the toast and the views as the server holds them, and the edit is gone", async () => {
			route(network, "put", "/api/layout", () => refuse(500, "internal"));
			route(network, "get", "/api/layout", () => ok(stored(VIEW)));
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			expect(order()).not.toContain("goals");
			expect(
				await screen.findByText(
					"Your dashboard layout couldn't be saved.",
					{},
					THROUGH,
				),
			).toBeInTheDocument();
			await waitFor(() => expect(order()).toContain("goals"));
		});

		test("a view deleted on another device while it is open: Overview shows with a notice", async () => {
			route(network, "put", "/api/layout", () =>
				ok({ views: [], results: [{ id: VIEW.id, applied: false }] }),
			);
			const { user } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			expect(
				await screen.findByText(
					"This view was deleted on another device.",
					{},
					THROUGH,
				),
			).toBeInTheDocument();
			expect(pillsList().map((pill) => pill.textContent)).toEqual([
				"Overview",
			]);
			expect(screen.queryByRole("region", { name: /^Editing/ })).toBeNull();
			expect(cookie()).toBe("overview");
		});

		test("the limit refuses the view and says why", async () => {
			route(network, "put", "/api/layout", (call) => {
				const [made] = (call.body as { views: { id: string }[] }).views;
				return ok({
					views: [],
					results: [{ id: made!.id, applied: false, reason: "limit" }],
				});
			});
			const { user } = page({ views: [] });
			await user.click(newView());
			expect(
				await screen.findByText(
					"You can save up to 5 views of your own.",
					{},
					THROUGH,
				),
			).toBeInTheDocument();
			expect(pillsList()).toHaveLength(1);
		});

		test("going to another page sends a waiting change at once", async () => {
			const sent = route(network, "put", "/api/layout", () =>
				ok({ views: [VIEW], results: [{ id: VIEW.id, applied: true }] }),
			);
			const { user, unmount } = page({ viewId: VIEW.id });
			await user.click(customize());
			await user.click(screen.getByRole("button", { name: "Hide Goals" }));
			unmount();
			await waitFor(() => expect(putsOf(sent)).toHaveLength(1));
		});

		describe("with no connection", () => {
			const offline = () => {
				vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
				act(() => {
					window.dispatchEvent(new Event("offline"));
				});
			};
			const online = () => {
				vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
				act(() => {
					window.dispatchEvent(new Event("online"));
				});
			};
			const aria = (name: string) =>
				screen.getByRole("button", { name }).getAttribute("aria-disabled");

			test("Customize and New view rest with the reason under the pills, and the pills still work", async () => {
				page({ viewId: VIEW.id });
				offline();
				expect(aria("Customize")).toBe("true");
				expect(aria("New view")).toBe("true");
				expect(
					screen.getByText("You are offline. Connect to save."),
				).toBeInTheDocument();
				expect(customize()).toHaveAccessibleDescription(
					"You are offline. Connect to save.",
				);
				online();
				expect(aria("Customize")).toBeNull();
				expect(
					screen.queryByText("You are offline. Connect to save."),
				).toBeNull();
			});

			test("with Customize open the bar, the toolbars and the chips rest, and Done stays", async () => {
				const { user } = page({ viewId: VIEW.id });
				await user.click(customize());
				offline();
				const editing = within(bar());
				expect(
					editing.getByText("You are offline. Connect to save."),
				).toBeVisible();
				for (const name of [
					"Rename",
					"Delete",
					"Reset to default",
					"Cancel",
				])
					expect(aria(name)).toBe("true");
				expect(
					(
						screen.getByRole("button", {
							name: "+ Investments",
						}) as HTMLButtonElement
					).disabled,
				).toBe(true);
				expect(aria("Hide Goals")).toBe("true");
				expect(aria("Move Goals later")).toBe("true");
				expect(
					(
						screen.getByRole("button", {
							name: "Goals size Full",
						}) as HTMLButtonElement
					).disabled,
				).toBe(true);
				expect(aria("Done")).toBeNull();
				// The reason is in the bar, not twice.
				expect(
					screen.getAllByText("You are offline. Connect to save."),
				).toHaveLength(1);
				await user.click(screen.getByRole("button", { name: "Done" }));
				expect(
					screen.queryByRole("region", { name: /^Editing/ }),
				).toBeNull();
			});

			test("Alt+Down does not move a widget", async () => {
				const { user } = page({ viewId: VIEW.id });
				await user.click(customize());
				offline();
				const before = order();
				box("recent").focus();
				await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
				expect(order()).toEqual(before);
			});

			test("a change made just before the connection dropped is sent when it returns, and the changes stay on screen", async () => {
				const sent = route(network, "put", "/api/layout", () =>
					ok({ views: [VIEW], results: [{ id: VIEW.id, applied: true }] }),
				);
				const { user } = page({ viewId: VIEW.id });
				await user.click(customize());
				await user.click(screen.getByRole("button", { name: "Hide Goals" }));
				offline();
				await new Promise((resolve) => setTimeout(resolve, 1500));
				expect(sent).toHaveLength(0);
				expect(order()).not.toContain("goals");
				online();
				await waitFor(() => expect(putsOf(sent)).toHaveLength(1), THROUGH);
			});
		});
	});
});

describe("what the page hands to its parts", () => {
	const october = () => dashboardAnswer({ month: "2026-10" });

	test("the header's month and the menu's figures follow the profile's locales", async () => {
		const { user } = renderPage("?month=2026-10", {
			seed: october(),
			locale: { ...IN, dateLocale: "de-DE", numberLocale: "de-DE" },
		});
		await user.click(monthButton("Oktober 2026"));
		expect(
			within(screen.getByRole("dialog")).getAllByText(/31\.168/)[0],
		).toBeInTheDocument();
	});

	test("the last widget shown can go no further, with a hidden one after it", async () => {
		const [stored] = layoutAnswer().views;
		const { user } = renderPage("?month=2026-10", {
			seed: october(),
			views: [
				{
					...stored!,
					widgets: defaultWidgets().map((entry) => ({
						...entry,
						hidden: ["recent", "heatmap"].includes(entry.id),
					})),
				},
			],
			viewId: stored!.id,
		});
		await user.click(screen.getByRole("button", { name: "Customize" }));
		const move = (name: string) =>
			isDisabled(screen.getByRole("button", { name }));
		expect(move("Move Budgets earlier")).toBe(true);
		expect(move("Move Budgets later")).toBe(false);
		expect(move("Move Coming up later")).toBe(false);
		expect(move("Move Investments later")).toBe(true);
		expect(move("Move Investments earlier")).toBe(false);
	});
});

describe("the page as the server draws it, before anything is measured", () => {
	const serverPage = (initialWide: boolean) => {
		const queryClient = testClient();
		queryClient.setQueryData(
			dashboardKeys.month("2026-10"),
			dashboardAnswer({ month: "2026-10" }),
		);
		queryClient.setQueryData(layoutKeys.views(), { views: [] });
		const { Url } = urlHarness("?month=2026-10", "/dashboard");
		return renderToString(
			<AppProviders
				navigate={vi.fn()}
				queryClient={queryClient}
			>
				<InRouter
					pathname="/dashboard"
					router={routerFake()}
				>
					<Url>
						<WithEntryDialog api={entryApi()}>
							<DashboardPage
								locale={IN}
								initialWide={initialWide}
								initialViewId={null}
							/>
						</WithEntryDialog>
					</Url>
				</InRouter>
			</AppProviders>,
		);
	};

	test.each([
		[true, 6],
		[false, 1],
	])("a device whose cookie says wide: %s gets %i columns", (wide, columns) => {
		expect(serverPage(wide)).toContain(`data-columns="${columns}"`);
	});
});

test("both live regions wait their turn to speak", () => {
	renderPage("?month=2026-10", { seed: dashboardAnswer({ month: "2026-10" }) });
	for (const name of ["Dashboard changes", "Month"])
		expect(screen.getByRole("status", { name })).toHaveAttribute(
			"aria-live",
			"polite",
		);
});
