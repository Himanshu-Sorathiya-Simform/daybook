import { onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay } from "msw";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import {
	ok,
	refuse,
	route,
	testClient,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import { goalKeys } from "@/lib/api/goals";
import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalList, GoalSummary } from "@/lib/goals/answers";
import { GoalsPage } from "../GoalsPage";

const network = testNetwork();
afterEach(() => {
	onlineManager.setOnline(true);
	vi.useRealTimers();
	vi.restoreAllMocks();
});

const listOf = (
	items: GoalItem[],
	summary: Partial<GoalSummary> = {},
): GoalList => ({
	...GOLDEN_GOAL_LIST,
	items,
	summary: { ...GOLDEN_GOAL_LIST.summary, ...summary },
});

const completed = goalItem("vacation", {
	record: {
		id: "0192f1a0-0000-7000-8001-0000000000c1",
		name: "New phone",
		state: "completed",
		completedAt: "2026-06-20T06:00:00.000Z",
		completedMinor: 3000000,
	},
	money: { progressMinor: 200000 },
});
const archived = goalItem("vacation", {
	record: {
		id: "0192f1a0-0000-7000-8001-0000000000a1",
		name: "Film camera",
		state: "archived",
		archivedAt: "2026-07-04T06:00:00.000Z",
	},
	money: { progressMinor: 0 },
});

function page(queryClient: ReturnType<typeof testClient>) {
	return (
		<AppProviders
			navigate={vi.fn()}
			queryClient={queryClient}
		>
			<GoalsPage locale={GOLDEN_FORMATS} />
		</AppProviders>
	);
}

/** Renders the page. With `seed`, the list is in the cache as the server render leaves it. */
function renderPage({
	answer = () => ok(GOLDEN_GOAL_LIST),
	seed,
}: { answer?: () => Response | Promise<Response>; seed?: GoalList } = {}) {
	const reads = route(network, "get", "/api/goals", answer);
	const queryClient = testClient();
	if (seed) queryClient.setQueryData(goalKeys.list(), seed);
	const view = render(page(queryClient));
	return { ...view, queryClient, reads, user: userEvent.setup() };
}

function goOffline() {
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
	onlineManager.setOnline(false);
	act(() => {
		window.dispatchEvent(new Event("offline"));
	});
}

const loading = () => screen.queryByRole("status", { name: "Loading Goals" });
const rowOf = (name: string) =>
	screen.getByText(name).closest<HTMLElement>('[role="row"]')!;
const rowNames = (grid: string) =>
	within(screen.getByRole("grid", { name: grid }))
		.getAllByRole("row")
		.map((row) => row.getAttribute("aria-label")?.split(",")[0]);

describe("golden at 2 November (BR-F06-22)", () => {
	test("the header, the summary and both rows", () => {
		const { reads } = renderPage({ seed: GOLDEN_GOAL_LIST });
		expect(
			screen.getByRole("heading", { level: 1, name: "Goals" }),
		).toBeVisible();
		expect(screen.getByText("2 of 3 active")).toBeVisible();
		expect(
			screen.getByText(
				"₹1,15,000.00 to go · ₹7,000.00 added in October, nothing yet in November",
			),
		).toBeVisible();
		expect(screen.getByText("₹1,04,363.00")).toBeVisible();
		expect(screen.getByText("₹89,363.00")).toBeVisible();
		expect(screen.getByText("Active · 2")).toBeVisible();
		expect(screen.getByText("₹1,15,000.00 to go")).toBeVisible();
		expect(rowNames("Active")).toEqual(["Vacation", "Emergency fund"]);
		expect(reads).toHaveLength(0);
	});

	test("Vacation's row", () => {
		renderPage({ seed: GOLDEN_GOAL_LIST });
		const row = rowOf("Vacation");
		expect(row).toHaveTextContent("₹5,000.00 of ₹30,000.00");
		expect(within(row).getByText("16.7% · by 31 Mar 2027")).toBeVisible();
		expect(
			within(row).getByText("₹6,250.00 a month to make March"),
		).toBeVisible();
		expect(row).toHaveTextContent(
			"Behind. At your pace, about Sept 2027, 6 months late.",
		);
		// The name first, then everything the row shows.
		expect(row).toHaveAccessibleName(
			"Vacation, ₹5,000.00 of ₹30,000.00, 16.7% · by 31 Mar 2027, ₹6,250.00 a month to make March, Behind. At your pace, about Sept 2027, 6 months late.",
		);
	});

	test("Emergency fund's row has no date and no monthly need", () => {
		renderPage({ seed: GOLDEN_GOAL_LIST });
		const row = rowOf("Emergency fund");
		expect(row).toHaveTextContent("10.0% · no date");
		expect(row).toHaveTextContent("At your pace, about May 2028.");
		expect(row).not.toHaveTextContent("a month to make");
	});

	test("no part of the page is a button that does nothing yet", () => {
		renderPage({ seed: GOLDEN_GOAL_LIST });
		expect(screen.queryAllByRole("button")).toEqual([]);
	});

	test("Premium counts without a limit", () => {
		renderPage({ seed: listOf(GOLDEN_GOAL_LIST.items, { limit: null }) });
		expect(screen.getByText("2 active")).toBeVisible();
	});

	test("the arrows move between the rows", async () => {
		const { user } = renderPage({ seed: GOLDEN_GOAL_LIST });
		await user.tab();
		expect(rowOf("Vacation")).toHaveFocus();
		await user.keyboard("{ArrowDown}");
		expect(rowOf("Emergency fund")).toHaveFocus();
	});
});

describe("Completed and Archived (BR-F06-22)", () => {
	const all = listOf([...GOLDEN_GOAL_LIST.items, completed, archived]);
	const group = (name: string) =>
		screen.getByRole("button", { name: new RegExp(`^${name} · `) });

	test("closed at first, naming the money left; with none, nothing", () => {
		renderPage({ seed: all });
		expect(group("Completed")).toHaveAccessibleName(
			"Completed · 1 ₹2,000.00 still in it",
		);
		expect(group("Archived")).toHaveAccessibleName("Archived · 1");
		expect(screen.getByText("New phone")).not.toBeVisible();
	});

	test("each opens and closes on its own", async () => {
		const { user } = renderPage({ seed: all });
		await user.click(group("Completed"));
		expect(group("Completed")).toHaveAccessibleName(
			"Completed · 1 Newest first",
		);
		const row = rowOf("New phone");
		expect(row).toBeVisible();
		expect(row).toHaveTextContent("Reached ₹30,000.00");
		expect(row).toHaveTextContent(
			"Completed 20 Jun 2026 · ₹2,000.00 still in it",
		);
		expect(screen.getByText("Film camera")).not.toBeVisible();

		await user.click(group("Archived"));
		expect(rowOf("Film camera")).toHaveTextContent(
			"Archived 4 Jul 2026 · Nothing left in it",
		);
		await user.click(group("Completed"));
		expect(screen.getByText("New phone")).not.toBeVisible();
		expect(screen.getByText("Film camera")).toBeVisible();
	});

	test("a group stays open when the list is read again", async () => {
		const { user, queryClient } = renderPage({
			seed: all,
			answer: () => ok(all),
		});
		await user.click(group("Archived"));
		await act(() => queryClient.refetchQueries({ queryKey: goalKeys.all }));
		expect(screen.getByText("Film camera")).toBeVisible();
	});

	test("ended rows have no bar, need or status", async () => {
		const { user } = renderPage({ seed: listOf([archived]) });
		await user.click(group("Archived"));
		const row = rowOf("Film camera");
		expect(row.querySelector('[data-part="fill"]')).toBeNull();
		expect(row).not.toHaveTextContent(/%|a month|pace/);
	});

	test("a group with no Goal is left out", () => {
		renderPage({ seed: listOf([...GOLDEN_GOAL_LIST.items, archived]) });
		expect(screen.queryByText(/^Completed · /)).toBeNull();
	});

	test("with none active it says so, above the groups, and keeps the summary", () => {
		renderPage({ seed: listOf([completed, archived], { activeCount: 0 }) });
		expect(screen.getByText("No active Goals.")).toBeVisible();
		expect(
			screen.getByText("Reopen one below, or start a new one."),
		).toBeVisible();
		expect(screen.getByText("0 of 3 active")).toBeVisible();
		expect(screen.getByText("Saved in Goals")).toBeVisible();
		expect(screen.queryByText(/^Active · /)).toBeNull();
		expect(group("Completed")).toBeVisible();
	});
});

describe("rows at the edges", () => {
	const only = (goal: GoalItem) => renderPage({ seed: listOf([goal]) });

	test("a locked Goal has the badge, and says why nothing can be done", () => {
		only(goalItem("vacation", { item: { locked: true } }));
		const row = rowOf("Vacation");
		expect(within(row).getByText("Locked")).toBeVisible();
		expect(row).toHaveTextContent("Locked. Its Transactions can't change.");
		expect(row).not.toHaveTextContent("Behind.");
	});

	test("over its target: the real percent, a full bar and by how much", () => {
		only(goalItem("vacation", { money: { progressMinor: 3360000 } }));
		const row = rowOf("Vacation");
		expect(row).toHaveTextContent("112.0%");
		expect(row).toHaveTextContent("Target reached. Over target by ₹3,600.00.");
		expect(
			row.querySelector<HTMLElement>('[data-part="fill"]')?.style.width,
		).toBe("100%");
		// Nothing is left to go, so no line says "₹0.00 to go".
		expect(screen.queryByText(/to go/)).toBeNull();
	});

	test("nothing in it draws an empty bar", () => {
		only(
			goalItem("emergencyFund", {
				money: { progressMinor: 0, recentMonthsMinor: [0, 0, 0] },
			}),
		);
		const row = rowOf("Emergency fund");
		expect(row).toHaveTextContent("₹0.00 of ₹1,00,000.00");
		expect(row.querySelector('[data-part="fill"]')).toBeNull();
	});

	test("a 60-character word breaks instead of widening the page", () => {
		const name = "W".repeat(60);
		only(goalItem("vacation", { record: { name } }));
		expect(screen.getByText(name)).toHaveClass("wrap-anywhere");
	});

	test("the largest amount, and a name that looks like markup, are text", () => {
		only(
			goalItem("vacation", {
				record: { name: "<b>घर 🏡</b>", targetMinor: 999999999999 },
			}),
		);
		expect(rowOf("<b>घर 🏡</b>")).toHaveTextContent(
			"₹5,000.00 of ₹9,99,99,99,999.99",
		);
	});
});

describe("the summary's split (BR-F06-22)", () => {
	const parts = (container: HTMLElement) => ({
		goals: container.querySelector<HTMLElement>('[data-part="goals"]'),
		rest: container.querySelector('[data-part="unallocated"]'),
	});

	test("golden's bar is in Goals' share of everything saved", () => {
		const { container } = renderPage({ seed: GOLDEN_GOAL_LIST });
		const { goals, rest } = parts(container);
		// 15,000.00 of 1,04,363.00.
		expect(Number.parseFloat(goals!.style.width)).toBeCloseTo(14.373, 3);
		expect(rest).not.toBeNull();
		expect(screen.queryByText(/More is set aside/)).toBeNull();
	});

	test("more in Goals than saved says so, in red, with the bar full", () => {
		const { container } = renderPage({
			seed: listOf(GOLDEN_GOAL_LIST.items, {
				unallocatedAllTimeMinor: -500050,
				netSavingsAllTimeMinor: 999950,
			}),
		});
		expect(screen.getByText("−₹5,000.50")).toHaveClass("text-neg");
		expect(
			screen.getByText("More is set aside in Goals than you've saved."),
		).toBeVisible();
		const { goals, rest } = parts(container);
		expect(goals?.style.width).toBe("100%");
		expect(rest).toBeNull();
	});

	test("exactly nothing unallocated is no warning", () => {
		renderPage({
			seed: listOf(GOLDEN_GOAL_LIST.items, {
				unallocatedAllTimeMinor: 0,
				netSavingsAllTimeMinor: 1500000,
			}),
		});
		expect(screen.getByText("₹0.00")).not.toHaveClass("text-neg");
		expect(screen.queryByText(/More is set aside/)).toBeNull();
	});
});

describe("the other states (F06 section 6)", () => {
	test("loading shows the title and a skeleton, no count and no figure", async () => {
		renderPage({ answer: async () => (await delay("infinite"), ok({})) });
		expect(screen.getByRole("heading", { name: "Goals" })).toBeVisible();
		expect(loading()).toHaveAttribute("aria-busy", "true");
		expect(loading()!.querySelectorAll('[data-part="row"]')).toHaveLength(3);
		expect(loading()).toHaveTextContent("");
		expect(screen.queryByText(/active/)).toBeNull();
	});

	test("the list takes the skeleton's place, from one request", async () => {
		const { reads } = renderPage();
		expect(loading()).toBeInTheDocument();
		expect(await screen.findByText("Vacation")).toBeVisible();
		expect(loading()).toBeNull();
		expect(reads.map((each) => each.path)).toEqual(["/api/goals"]);
	});

	test("no Goal at all: the message alone, with what is saved", () => {
		renderPage({
			seed: listOf([], {
				activeCount: 0,
				savedMinor: 0,
				unallocatedAllTimeMinor: 10436300,
			}),
		});
		expect(screen.getByText("No Goals yet.")).toBeVisible();
		expect(
			screen.getByText(
				"Save toward a trip, a car or an emergency fund. You have ₹1,04,363.00 saved that isn't set aside for anything.",
			),
		).toBeVisible();
		expect(screen.queryByText(/active/i)).toBeNull();
		expect(screen.queryByText("Saved in Goals")).toBeNull();
	});

	test("a failed load says so, and Retry reads again", async () => {
		let healthy = false;
		const { user, reads } = renderPage({
			answer: () =>
				healthy ? ok(GOLDEN_GOAL_LIST) : refuse(500, "internal_error"),
		});
		expect(await screen.findByText("Goals could not be loaded.")).toBeVisible();
		expect(
			screen.getByText(
				"Check your connection, then try again. Your Goals are safe.",
			),
		).toBeVisible();
		expect(loading()).toBeNull();
		await user.click(screen.getByRole("button", { name: "Retry" }));
		await waitFor(() => expect(reads).toHaveLength(2));
		expect(await screen.findByText("Goals could not be loaded.")).toBeVisible();
		healthy = true;
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(await screen.findByText("Vacation")).toBeVisible();
		expect(screen.queryByText("Goals could not be loaded.")).toBeNull();
	});

	test("a failed refresh keeps the list that was shown", async () => {
		const { queryClient, reads } = renderPage({
			seed: GOLDEN_GOAL_LIST,
			answer: () => refuse(500, "internal_error"),
		});
		await act(() => queryClient.refetchQueries({ queryKey: goalKeys.all }));
		expect(reads).toHaveLength(1);
		expect(screen.getByText("Vacation")).toBeVisible();
		expect(screen.queryByText("Goals could not be loaded.")).toBeNull();
	});

	test('offline, the list stays with "as of" its time; online it goes', () => {
		vi.useFakeTimers({
			toFake: ["Date"],
			now: new Date("2026-11-02T08:35:00.000Z"),
		});
		renderPage({ seed: GOLDEN_GOAL_LIST });
		expect(screen.queryByText(/^as of/)).toBeNull();
		goOffline();
		expect(screen.getByText("as of 2:05 pm")).toBeVisible();
		expect(screen.getByText("Vacation")).toBeVisible();
		vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
		act(() => {
			window.dispatchEvent(new Event("online"));
		});
		expect(screen.queryByText(/^as of/)).toBeNull();
	});

	test("offline with nothing saved is the error, not an endless skeleton", async () => {
		vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
		onlineManager.setOnline(false);
		const { reads } = renderPage();
		expect(await screen.findByText("Goals could not be loaded.")).toBeVisible();
		expect(loading()).toBeNull();
		expect(reads).toHaveLength(0);
	});
});

test("the server's first draw is the browser's: nothing is drawn again on load", async () => {
	const queryClient = testClient();
	queryClient.setQueryData(
		goalKeys.list(),
		listOf([...GOLDEN_GOAL_LIST.items, completed, archived]),
	);
	const container = document.createElement("div");
	document.body.append(container);
	container.innerHTML = renderToString(page(queryClient));
	expect(container).toHaveTextContent("Behind. At your pace, about Sept 2027");
	const onRecoverableError = vi.fn();
	const root = await act(async () =>
		hydrateRoot(container, page(queryClient), { onRecoverableError }),
	);
	expect(onRecoverableError).not.toHaveBeenCalled();
	act(() => root.unmount());
	container.remove();
});
