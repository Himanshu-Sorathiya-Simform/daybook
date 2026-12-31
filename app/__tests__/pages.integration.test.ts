import { type DehydratedState, HydrationBoundary } from "@tanstack/react-query";
import type { Client } from "pg";
import type { ComponentType, ReactElement } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

import { AppShell } from "@/components/app/AppShell";
import { Landing } from "@/features/auth/components/Landing";
import { BudgetsPage } from "@/features/budgets/components/BudgetsPage";
import { budgetKeys } from "@/features/budgets/lib/keys";
import { DashboardPage } from "@/features/dashboard/components/DashboardPage";
import { dashboardKeys, layoutKeys } from "@/features/dashboard/lib/keys";
import { GoalsPage } from "@/features/goals/components/GoalsPage";
import { OnboardingScreen } from "@/features/profile/components/OnboardingScreen";
import { SubscriptionsPage } from "@/features/subscriptions/components/SubscriptionsPage";
import { subscriptionKeys } from "@/features/subscriptions/lib/keys";
import { EntryDialogHost } from "@/features/transactions/components/EntryDialogHost";
import { TransactionDeletesHost } from "@/features/transactions/components/TransactionDeletesHost";
import { TransactionsPage } from "@/features/transactions/components/TransactionsPage";
import {
	transactionListOptions,
	transactionSummaryOptions,
	viewsOptions,
} from "@/features/transactions/lib/queries";
import { PAGE_BREAKDOWNS } from "@/features/transactions/lib/types";
import { goalKeys } from "@/lib/api/goals";
import { readFilterParams } from "@/lib/transactions/url";
import {
	closeOwner,
	connectOwner,
	freezeGoldenClock,
	type GoldenSignedIn,
	routeUsers,
	type SignedIn,
} from "@/server/api/__tests__/endpoint";
import AppLayout from "../(app)/layout";
import * as budgets from "../(app)/budgets/page";
import * as dashboard from "../(app)/dashboard/page";
import * as goals from "../(app)/goals/page";
import * as subscriptions from "../(app)/subscriptions/page";
import * as transactions from "../(app)/transactions/page";
import * as onboarding from "../onboarding/page";
import Home from "../page";

// The request a page is rendered for, which Next gives it: nothing of ours is faked.
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
	headers: () => Promise.resolve(request.headers),
	cookies: () =>
		Promise.resolve({
			get: (name: string) => {
				const found = (request.headers.get("cookie") ?? "")
					.split("; ")
					.find((each) => each.startsWith(`${name}=`));
				return found && { name, value: found.slice(name.length + 1) };
			},
		}),
}));

let owner: Client;
let golden: GoldenSignedIn;
let noProfile: SignedIn;
const users: string[] = [];

beforeAll(async () => {
	owner = await connectOwner();
	({ golden, noProfile } = await routeUsers(owner, users, "pages"));
});
afterAll(() => closeOwner(owner, users));
beforeEach(() => visit(golden.cookie));
freezeGoldenClock();

/** The next page is asked for with this session, and these device cookies. */
function visit(session: string | null, ...device: string[]) {
	const cookie = [session, ...device].filter(Boolean).join("; ");
	request.headers = new Headers({
		"x-daybook-path": "/goals?x=1",
		...(cookie ? { cookie } : {}),
	});
}

type Query = Record<string, string | string[]>;
type Page = (props: never) => ReactElement | Promise<ReactElement>;
const open = (page: Page, query: Query = {}) =>
	(page as (props: unknown) => ReactElement | Promise<ReactElement>)({
		params: Promise.resolve({}),
		searchParams: Promise.resolve(query),
	});

/** Where a page sends the visitor instead of showing anything. */
async function sentTo(asked: () => ReactElement | Promise<ReactElement>) {
	try {
		await asked();
	} catch (error) {
		const { digest } = error as { digest?: string };
		if (digest?.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
		throw error;
	}
	return null;
}

/** What a page draws: its component's props, and what was read for it, by query key. */
async function drawn(page: Page, of: ComponentType<never>, query?: Query) {
	const root = await open(page, query);
	expect(root.type).toBe(HydrationBoundary);
	const { state, children } = root.props as {
		state: DehydratedState;
		children: ReactElement;
	};
	expect(children.type).toBe(of);
	return {
		props: children.props as Record<string, unknown>,
		keys: state.queries.map((each) => each.queryKey),
		data: state.queries.map(
			(each) => each.state.data as Record<string, unknown>,
		),
	};
}

const LOCALE = {
	today: "2026-11-02",
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
};
const PAGES = [
	["Budgets", budgets],
	["Dashboard", dashboard],
	["Goals", goals],
	["Subscriptions", subscriptions],
	["Transactions", transactions],
] as [string, { default: Page; metadata: unknown }][];

describe.each(PAGES)("%s", (name, page) => {
	test("has its name in the tab", () => {
		expect(page.metadata).toEqual({ title: name });
	});

	// BR-F02-01
	test("sends a user without a profile to onboarding", async () => {
		visit(noProfile.cookie);
		expect(await sentTo(() => open(page.default))).toBe("/onboarding");
	});

	// BR-P2-39
	test("sends a visitor without a session to log in, and back here after", async () => {
		visit(null);
		expect(await sentTo(() => open(page.default))).toBe(
			"/api/session/expired?next=%2Fgoals%3Fx%3D1",
		);
	});
});

// STATE-5, D-629
describe("what each page reads before it is drawn", () => {
	test("Goals: the list", async () => {
		const { props, keys, data } = await drawn(goals.default as Page, GoalsPage);
		expect(props).toEqual({
			initialView: "list",
			initialWide: false,
			firstDayOfWeek: "monday",
			locale: LOCALE,
		});
		expect(keys).toEqual([goalKeys.list()]);
		expect(data[0]).toMatchObject({
			items: [{ name: "Vacation" }, { name: "Emergency fund" }],
			currency: "INR",
		});
	});

	test("Subscriptions: the list", async () => {
		const { props, keys, data } = await drawn(
			subscriptions.default as Page,
			SubscriptionsPage,
		);
		expect(props).toEqual({
			initialView: "list",
			initialWide: false,
			locale: { ...LOCALE, weekStart: "monday" },
		});
		expect(keys).toEqual([subscriptionKeys.list()]);
		expect(data[0]!["items"]).not.toHaveLength(0);
	});

	test("Budgets: this month, or the one the address names", async () => {
		const { props, keys } = await drawn(budgets.default as Page, BudgetsPage);
		expect(props).toEqual({
			initialView: "list",
			initialWide: false,
			locale: LOCALE,
		});
		expect(keys).toEqual([budgetKeys.month("2026-11")]);
		const october = await drawn(budgets.default as Page, BudgetsPage, {
			month: "2026-10",
		});
		expect(october.keys).toEqual([budgetKeys.month("2026-10")]);
		expect(october.data[0]).toMatchObject({ month: "2026-10" });
	});

	test("Dashboard: the month's figures and the user's views", async () => {
		const { props, keys, data } = await drawn(
			dashboard.default as Page,
			DashboardPage,
		);
		expect(props).toEqual({
			initialWide: false,
			initialViewId: null,
			locale: LOCALE,
		});
		expect(keys).toEqual([dashboardKeys.month("2026-11"), layoutKeys.views()]);
		expect(data[1]).toEqual({ views: [] });
		const october = await drawn(dashboard.default as Page, DashboardPage, {
			month: "2026-10",
		});
		expect(october.keys[0]).toEqual(dashboardKeys.month("2026-10"));
	});

	test("Transactions: the first page, the summary and the saved views, as filtered", async () => {
		const asked = { cat: "food" };
		const { props, keys, data } = await drawn(
			transactions.default as Page,
			TransactionsPage,
			asked,
		);
		expect(props).toEqual({ locale: LOCALE, weekStart: "monday" });
		const { filter, list } = readFilterParams(new URLSearchParams(asked), {
			currency: "INR",
		});
		expect(filter).not.toEqual(
			readFilterParams(new URLSearchParams(), { currency: "INR" }).filter,
		);
		expect(keys).toEqual([
			transactionListOptions({ filter, list, currency: "INR" }).queryKey,
			transactionSummaryOptions({
				filter,
				by: PAGE_BREAKDOWNS,
				currency: "INR",
			}).queryKey,
			viewsOptions().queryKey,
		]);
		const { pages, pageParams } = data[0] as {
			pages: { items: { category: string }[] }[];
			pageParams: unknown[];
		};
		expect(pageParams).toEqual([null]);
		expect(pages).toHaveLength(1);
		expect(new Set(pages[0]!.items.map((row) => row.category))).toEqual(
			new Set(["food"]),
		);
		expect(data[1]).toMatchObject({ currency: "INR" });
	});

	test("the view and the width this device last had", async () => {
		visit(
			golden.cookie,
			"daybook_view_goals=timeline",
			"daybook_view_subscriptions=calendar",
			"daybook_view_budgets=table",
			"daybook_view_dashboard=overview",
			"daybook_wide=wide",
		);
		const seen = [
			await drawn(goals.default as Page, GoalsPage),
			await drawn(subscriptions.default as Page, SubscriptionsPage),
			await drawn(budgets.default as Page, BudgetsPage),
			await drawn(dashboard.default as Page, DashboardPage),
		].map(({ props }) => [
			props["initialView"] ?? props["initialViewId"],
			props["initialWide"],
		]);
		expect(seen).toEqual([
			["timeline", true],
			["calendar", true],
			["table", true],
			["overview", true],
		]);
	});
});

describe("the app shell around them (D-382)", () => {
	const shell = async () => {
		const root = (await AppLayout({
			children: "the page",
			params: Promise.resolve({}),
		})) as ReactElement;
		expect(root.type).toBe(AppShell);
		return root.props as Record<string, unknown> & { children: ReactElement };
	};

	test("knows the user, the device's choices, and where an offline logout logs in again", async () => {
		const props = await shell();
		expect(props).toMatchObject({
			user: { name: expect.any(String), email: expect.stringContaining("@") },
			dateLocale: "en-IN",
			rail: false,
			shortcutsOn: true,
			loggedOut: {
				props: {
					title: "Log in",
					children: { props: { destination: "/dashboard" } },
				},
			},
		});
		visit(golden.cookie, "daybook_sidebar=rail", "daybook_shortcuts=off");
		expect(await shell()).toMatchObject({ rail: true, shortcutsOn: false });
	});

	test("holds the page inside the entry dialog and the deletes that outlive it", async () => {
		const deletes = (await shell()).children;
		expect(deletes.type).toBe(TransactionDeletesHost);
		const { profile, children: dialog } = deletes.props as {
			profile: unknown;
			children: ReactElement;
		};
		expect(profile).toMatchObject({ country: "IN", currency: "INR" });
		expect(dialog.type).toBe(EntryDialogHost);
		expect(dialog.props).toEqual({ profile, children: "the page" });
	});

	test("a user without a profile goes to onboarding", async () => {
		visit(noProfile.cookie);
		expect(await sentTo(shell as never)).toBe("/onboarding");
	});
});

describe("/onboarding (F02 section 6)", () => {
	test("shows the user's email over the form", async () => {
		visit(noProfile.cookie);
		expect(onboarding.metadata).toEqual({ title: "Set up Daybook" });
		const root = await open(onboarding.default as Page);
		expect(root.type).toBe(OnboardingScreen);
		expect(root.props).toMatchObject({
			email: expect.stringContaining("@"),
			loggedOut: {
				props: {
					title: "Log in",
					children: { props: { destination: "/dashboard" } },
				},
			},
		});
	});

	// BR-F02-01
	test("a user who has a profile goes to the Dashboard", async () => {
		expect(await sentTo(() => open(onboarding.default as Page))).toBe(
			"/dashboard",
		);
	});
});

// BR-F01-27
describe("/", () => {
	test("sends a user on to the app, or to onboarding first", async () => {
		expect(await sentTo(() => open(Home as Page))).toBe("/dashboard");
		visit(noProfile.cookie);
		expect(await sentTo(() => open(Home as Page))).toBe("/onboarding");
	});

	test("shows the landing page to anyone else, and says when an account was deleted", async () => {
		visit(null);
		const root = await open(Home as Page);
		expect(root.type).toBe(Landing);
		expect(root.props).toEqual({ deleted: false });
		expect((await open(Home as Page, { deleted: "1" })).props).toEqual({
			deleted: true,
		});
	});
});
