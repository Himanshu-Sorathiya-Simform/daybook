import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { I18nProvider } from "react-aria-components";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { renderInApp } from "@/components/app/__tests__/helpers";
import { testNetwork } from "@/hooks/__tests__/helpers";
import {
	DEFAULT_LIST,
	type ListParams,
	type TransactionFilter,
} from "@/lib/transactions/url";
import { ok, route } from "../../hooks/__tests__/helpers";
import type { FilterLocale } from "../../lib/filter-labels";
import { FilterBar, type FilterBarProps } from "../FilterBar";

const network = testNetwork({ restoreMocks: true });

// The golden clock (TST-3); the timers tick with real time too.
beforeEach(() => {
	vi.useFakeTimers({ shouldAdvanceTime: true });
	vi.setSystemTime(new Date("2026-11-02T06:30:00Z"));
});
afterEach(() => vi.useRealTimers());

const IN: FilterLocale = {
	today: "2026-11-02",
	dateLocale: "en-IN",
	numberLocale: "hi-IN-u-nu-latn",
	currency: "INR",
};

const COUNTS = {
	type: { expense: 4, income: 1, refund: 2 },
	category: { food: 3 },
	date: {
		all: 7,
		this_month: 1,
		last_month: 4,
		last_3_months: 7,
		year_to_date: 7,
		last_12_months: 7,
	},
	source: { manual: 5, subscription: 2 },
};

/** The bar on a page that keeps what it commits, with every commit written down. */
function show(
	start: TransactionFilter = {},
	props: Partial<FilterBarProps> = {},
	facets: () => Response | Promise<Response> = () => ok(COUNTS),
) {
	const asked = route(network, "get", "/api/transactions/facets", facets);
	const filters: [TransactionFilter, string][] = [];
	const lists: [ListParams, string][] = [];
	function Held() {
		const [filter, setFilter] = useState(start);
		const [list, setList] = useState(DEFAULT_LIST);
		return (
			<FilterBar
				filter={filter}
				list={list}
				onFilterChange={(next, mode) => {
					filters.push([next, mode]);
					setFilter(next);
				}}
				onListChange={(next, mode) => {
					lists.push([next, mode]);
					setList(next);
				}}
				locale={IN}
				firstDayOfWeek="monday"
				count={4}
				isOffline={false}
				{...props}
			/>
		);
	}
	renderInApp(
		<I18nProvider locale="en-IN">
			<Held />
		</I18nProvider>,
	);
	const user = userEvent.setup({
		advanceTimers: vi.advanceTimersByTime.bind(vi),
	});
	return { asked, filters, lists, user };
}

type User = ReturnType<typeof userEvent.setup>;
async function open(user: User, name: string) {
	await user.click(
		screen.getByRole("button", { name: new RegExp(`^${name}`), hidden: true }),
	);
	return screen.findByRole("dialog", { name });
}
const box = () => screen.getByRole("searchbox", { name: "Search Transactions" });
const wait = (ms: number) =>
	act(async () => {
		await vi.advanceTimersByTimeAsync(ms);
	});

describe("the Date menu in the bar (BR-F03-39)", () => {
	test("a preset replaces the dates and keeps every other filter", async () => {
		const { filters, user } = show({
			from: "2026-11-01",
			to: "2026-11-30",
			cat: ["food"],
			minMinor: 100,
		});
		const menu = await open(user, "Date");
		await user.click(within(menu).getByRole("radio", { name: /^Last month/ }));
		expect(filters).toStrictEqual([
			[
				{
					from: "2026-10-01",
					to: "2026-10-31",
					cat: ["food"],
					minMinor: 100,
				},
				"push",
			],
		]);
	});

	test("All time takes both dates away and keeps every other filter", async () => {
		const { filters, user } = show({
			from: "2026-10-01",
			to: "2026-10-31",
			cat: ["food"],
		});
		const menu = await open(user, "Date");
		await user.click(within(menu).getByRole("radio", { name: /^All time/ }));
		expect(filters).toStrictEqual([[{ cat: ["food"] }, "push"]]);
	});

	test("shows each preset's count once it has loaded, and holds its place until then", async () => {
		let answer: () => void = () => {};
		const { user } = show(
			{},
			{},
			() =>
				new Promise((resolve) => {
					answer = () => resolve(ok(COUNTS));
				}),
		);
		const menu = await open(user, "Date");
		await waitFor(() =>
			expect(menu.querySelectorAll(".bg-track")).toHaveLength(6),
		);
		answer();
		expect(
			await within(menu).findByRole("radio", { name: "Last month 4" }),
		).toBeVisible();
		expect(menu.querySelectorAll(".bg-track")).toHaveLength(0);
	});

	test("asks for the counts only once it is open", async () => {
		const asked = vi.fn(() => ok(COUNTS));
		const { user } = show({}, {}, asked);
		await wait(50);
		expect(asked).not.toHaveBeenCalled();
		await open(user, "Date");
		await waitFor(() => expect(asked).toHaveBeenCalledOnce());
	});

	test("Custom range starts its weeks on the profile's day and says how many match", async () => {
		const { user } = show(
			{ from: "2026-10-05", to: "2026-10-20" },
			{ firstDayOfWeek: "monday", count: 12 },
		);
		const menu = await open(user, "Date");
		// India's own week starts on Sunday, so Monday can only come from the profile.
		const [first] = within(menu).getAllByRole("grid", { hidden: true });
		expect(first!.querySelector("th")).toHaveTextContent(/^M/);
		expect(within(menu).getByText("16 days · 12 Transactions")).toBeVisible();
	});
});

describe("a filter with nothing left leaves the filter whole (BR-F03-33)", () => {
	test("unticking the last type drops the type itself", async () => {
		const { filters, user } = show({ type: ["income"], cat: ["food"] });
		const menu = await open(user, "Type");
		await user.click(within(menu).getByRole("checkbox", { name: /^Income/ }));
		expect(filters).toStrictEqual([[{ cat: ["food"] }, "push"]]);
	});
});

describe("one visit is one history entry (D-547)", () => {
	test("a menu's first change adds one, its next replaces it, and a new visit adds one again", async () => {
		const { filters, user } = show();
		let menu = await open(user, "Type");
		await user.click(within(menu).getByRole("checkbox", { name: /^Income/ }));
		await user.click(within(menu).getByRole("checkbox", { name: /^Refund/ }));
		await user.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		menu = await open(user, "Type");
		await user.click(within(menu).getByRole("checkbox", { name: /^Refund/ }));
		expect(filters.map(([, mode]) => mode)).toEqual(["push", "replace", "push"]);
	});

	test("a search still on its way when the box is left belongs to that visit", async () => {
		const { filters, user } = show();
		await user.click(box());
		await user.keyboard("swi");
		await wait(1000);
		expect(filters).toEqual([[{ q: "swi" }, "push"]]);
		await user.keyboard("g");
		await user.tab();
		expect(box()).not.toHaveFocus();
		await wait(1000);
		expect(filters.slice(1)).toEqual([[{ q: "swig" }, "replace"]]);
	});

	test("a typed date still on its way when the menu closes belongs to that visit", async () => {
		const { filters, user } = show({ from: "2026-10-05", to: "2026-10-20" });
		const menu = await open(user, "Date");
		const day = within(menu).getByRole("spinbutton", { name: "day, To" });
		await user.click(day);
		await user.keyboard("{ArrowUp}");
		await wait(1500);
		expect(filters).toEqual([
			[{ from: "2026-10-05", to: "2026-10-21" }, "push"],
		]);
		await user.keyboard("{ArrowUp}{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await wait(1500);
		expect(filters.slice(1)).toEqual([
			[{ from: "2026-10-05", to: "2026-10-22" }, "replace"],
		]);
	});

	test("coming back to the search box starts a new entry", async () => {
		const { filters, user } = show();
		await user.click(box());
		await user.keyboard("swi");
		await wait(1000);
		await user.tab();
		await user.click(box());
		await user.keyboard("g");
		await wait(1000);
		expect(filters.map(([, mode]) => mode)).toEqual(["push", "push"]);
	});
});

describe("the search box in the bar", () => {
	test("reads an amount in the profile's currency: yen has no half", async () => {
		const { filters, user } = show({}, { locale: { ...IN, currency: "JPY" } });
		await user.click(box());
		await user.keyboard(".5");
		await wait(1000);
		expect(filters).toEqual([]);
		expect(
			screen.getByText("Type at least 3 characters, or an amount."),
		).toBeVisible();
	});

	test("takes one figure as an amount, though a word needs three letters", async () => {
		const { filters, user } = show();
		await user.click(box());
		await user.keyboard("5");
		await wait(1000);
		expect(filters).toEqual([[{ q: "5" }, "push"]]);
	});
});

/** Never answers, so what waits for it stays as it is. */
const pending = () => new Promise<Response>(() => {});
const HISTOGRAM = { edges: [10000, 20000, 30000], counts: [1, 2], currency: "INR" };
const histogram = (respond: () => Response | Promise<Response>) =>
	route(network, "get", "/api/transactions/amount-histogram", respond);

describe("the Type, Category and More menus in the bar", () => {
	test.each([
		["Type", "checkbox", "Income", 1, { type: ["income"] }],
		["Category", "checkbox", "Food", 3, { cat: ["food"] }],
		["More", "radio", "Subscription", 2, { src: "subscription" }],
	] as const)(
		"%s shows its counts and commits its choice beside the other filters",
		async (menu, role, choice, count, committed) => {
			const { asked, filters, user } = show({ minMinor: 100 });
			const dialog = await open(user, menu);
			const option = await within(dialog).findByRole(role, {
				name: new RegExp(`^${choice}.* ${count}$`),
			});
			expect(asked).toHaveLength(1);
			await user.click(option);
			expect(filters).toStrictEqual([
				[{ minMinor: 100, ...committed }, "push"],
			]);
		},
	);

	test.each(["Type", "Category", "More"])(
		"%s holds each count's place until it has loaded",
		async (menu) => {
			const { user } = show({}, {}, pending);
			expect(
				(await open(user, menu)).querySelector(".bg-track"),
			).not.toBeNull();
		},
	);

	test("offline no count is on its way, so none has its place held", async () => {
		const { user } = show({}, { isOffline: true }, pending);
		expect((await open(user, "Type")).querySelector(".bg-track")).toBeNull();
	});

	test.each([
		["Type", { type: ["income"] }, "checkbox", /^Income/],
		["Category", { cat: ["food"] }, "checkbox", /^Food/],
		["More", { src: "manual" }, "radio", /^Added by you/],
	] as const)(
		"%s opens with the filter's choice on",
		async (menu, start, role, name) => {
			const { user } = show(start as TransactionFilter);
			const dialog = await open(user, menu);
			const options = within(dialog).getAllByRole(role);
			const on = options.filter(
				(option) => (option as HTMLInputElement).checked,
			);
			expect(on).toHaveLength(1);
			expect(on[0]).toHaveAccessibleName(name);
		},
	);

	test.each([
		["Category", "checkbox", /^Food/, /^Health/],
		["More", "radio", /^Subscription/, /^Any/],
	] as const)(
		"a second visit to %s adds a history entry of its own",
		async (menu, role, first, second) => {
			const { filters, user } = show();
			await user.click(
				within(await open(user, menu)).getByRole(role, { name: first }),
			);
			if (screen.queryByRole("dialog")) await user.keyboard("{Escape}");
			await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
			await user.click(
				within(await open(user, menu)).getByRole(role, { name: second }),
			);
			expect(filters.map(([, mode]) => mode)).toEqual(["push", "push"]);
		},
	);
});

describe("the Amount menu in the bar", () => {
	const chart = (dialog: HTMLElement) =>
		within(dialog).queryByTestId("amountBars");
	const loading = (dialog: HTMLElement) =>
		within(dialog).queryByTestId("amountLoading");

	test("asks for its chart when it opens, and never for the counts", async () => {
		const charts = histogram(() => ok(HISTOGRAM));
		const { asked, user } = show();
		await wait(50);
		expect(charts).toEqual([]);
		const dialog = await open(user, "Amount");
		await waitFor(() => expect(chart(dialog)).not.toBeNull());
		expect(charts).toHaveLength(1);
		expect(asked).toEqual([]);
		expect(loading(dialog)).toBeNull();
		expect(within(dialog).getByText("4 Transactions")).toBeVisible();
	});

	test("the other menus never ask for the chart", async () => {
		const charts = histogram(() => ok(HISTOGRAM));
		const { asked, user } = show();
		await open(user, "Type");
		await waitFor(() => expect(asked).toHaveLength(1));
		await wait(50);
		expect(charts).toEqual([]);
	});

	test("holds the chart's place while it loads", async () => {
		histogram(pending);
		const { user } = show();
		expect(loading(await open(user, "Amount"))).not.toBeNull();
	});

	test("offline nothing is on its way, so there is no placeholder", async () => {
		histogram(pending);
		const { user } = show({}, { isOffline: true });
		expect(loading(await open(user, "Amount"))).toBeNull();
	});

	test("new bounds take the place of both old ones and keep the other filters", async () => {
		histogram(() => ok(HISTOGRAM));
		const { filters, user } = show({
			cat: ["food"],
			minMinor: 10000,
			maxMinor: 20000,
		});
		const dialog = await open(user, "Amount");
		await user.clear(within(dialog).getByRole("textbox", { name: "Max" }));
		await wait(1500);
		expect(filters).toStrictEqual([
			[{ cat: ["food"], minMinor: 10000 }, "push"],
		]);
		await user.clear(within(dialog).getByRole("textbox", { name: "Min" }));
		await wait(1500);
		expect(filters.slice(1)).toStrictEqual([[{ cat: ["food"] }, "replace"]]);
	});

	test("a second visit adds a history entry of its own", async () => {
		histogram(() => ok(HISTOGRAM));
		const { filters, user } = show({ minMinor: 10000, maxMinor: 20000 });
		let dialog = await open(user, "Amount");
		await user.clear(within(dialog).getByRole("textbox", { name: "Max" }));
		await wait(1500);
		await user.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		dialog = await open(user, "Amount");
		await user.clear(within(dialog).getByRole("textbox", { name: "Min" }));
		await wait(1500);
		expect(filters.map(([, mode]) => mode)).toEqual(["push", "push"]);
	});
});

describe("the Group and sort menu in the bar", () => {
	test("commits the list, not the filter, as one entry a visit", async () => {
		const { filters, lists, user } = show({ cat: ["food"] });
		let dialog = await open(user, "Group and sort");
		const pick = async (group: string, name: RegExp) =>
			user.click(
				within(
					within(dialog).getByRole("radiogroup", { name: group }),
				).getByRole("radio", { name }),
			);
		await pick("Group by", /^Category/);
		await pick("Group by", /^Payee/);
		await user.keyboard("{Escape}");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		dialog = await open(user, "Group and sort");
		await pick("Group by", /^Category/);
		expect(lists.map(([list, mode]) => [list.group, mode])).toEqual([
			["category", "push"],
			["payee", "replace"],
			["category", "push"],
		]);
		expect(filters).toEqual([]);
	});
});

describe("the Filters sheet in the bar", () => {
	test("counts the active filters, starts from the filter and adds one entry", async () => {
		route(network, "get", "/api/transactions/summary", () =>
			ok({
				count: 3,
				incomeMinor: 0,
				spendingMinor: 0,
				toGoalsMinor: 0,
				firstOn: null,
				lastOn: null,
				currency: "INR",
			}),
		);
		const { filters, user } = show({ cat: ["food"], type: ["expense"] });
		await user.click(screen.getByRole("button", { name: "Filters (2)" }));
		const sheet = await screen.findByRole("dialog", { name: "Filters" });
		await user.click(within(sheet).getByRole("button", { name: "Income" }));
		await user.click(
			await within(sheet).findByRole("button", { name: /^Show 3/ }),
		);
		expect(filters).toEqual([
			[{ cat: ["food"], type: ["expense", "income"] }, "push"],
		]);
	});

	test("its Custom range starts the week on the profile's day", async () => {
		route(network, "get", "/api/transactions/summary", pending);
		const { user } = show({ from: "2026-10-05", to: "2026-10-20" });
		await user.click(screen.getByRole("button", { name: "Filters (1)" }));
		const sheet = await screen.findByRole("dialog", { name: "Filters" });
		const [first] = within(sheet).getAllByRole("grid", { hidden: true });
		expect(first!.querySelector("th")).toHaveTextContent(/^M/);
	});
});

describe("the active filters under the bar", () => {
	const chips = () => screen.getByRole("grid", { name: "Active filters" });

	test("none are shown while no filter is on", () => {
		show();
		expect(screen.queryByRole("grid", { name: "Active filters" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
	});

	test("removing one keeps the others, and each removal is an entry of its own", async () => {
		const { filters, user } = show({
			cat: ["food"],
			type: ["income"],
			q: "rent",
		});
		expect(within(chips()).getAllByRole("row")).toHaveLength(3);
		await user.click(
			within(within(chips()).getByRole("row", { name: /Income/ })).getByRole(
				"button",
			),
		);
		await user.click(
			within(within(chips()).getByRole("row", { name: /Food/ })).getByRole(
				"button",
			),
		);
		expect(filters).toStrictEqual([
			[{ cat: ["food"], q: "rent" }, "push"],
			[{ q: "rent" }, "push"],
		]);
	});

	test("Clear all takes every filter away in one entry", async () => {
		const { filters, user } = show({ cat: ["food"], q: "rent" });
		await user.click(screen.getByRole("button", { name: "Clear all" }));
		expect(filters).toStrictEqual([[{}, "push"]]);
	});
});

test("takes a className beside its own", () => {
	show({}, { className: "probe" });
	expect(document.querySelector(".probe")).toHaveClass("flex", "flex-col");
});
