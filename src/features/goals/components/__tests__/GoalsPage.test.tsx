import { getHotkeyManager } from "@tanstack/react-hotkeys";
import { onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay } from "msw";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import {
	media,
	ok,
	focusSettled,
	refuse,
	resetPageTest,
	route,
	testClient,
	testNetwork,
	urlHarness,
} from "@/hooks/__tests__/helpers";
import { goalKeys } from "@/lib/api/goals";
import { QUERY_ROOTS } from "@/lib/api/query-keys";
import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalList, GoalSummary } from "@/lib/goals/answers";
import { lockedGoalIds } from "@/lib/goals/locks";
import { moved, pageOf } from "../../lib/__tests__/transactions";
import { VIEW_KEY } from "../../lib/view";
import { GoalsPage, type GoalsPageProps } from "../GoalsPage";

const network = testNetwork();
afterEach(() => resetPageTest(network, "daybook_view_goals"));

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

function page(
	queryClient: ReturnType<typeof testClient>,
	{ Url } = urlHarness("", "/goals"),
	device: Pick<GoalsPageProps, "initialView" | "initialWide"> = {},
	week: GoalsPageProps["firstDayOfWeek"] = "monday",
) {
	return (
		<Url>
			<AppProviders
				navigate={vi.fn()}
				queryClient={queryClient}
			>
				<GoalsPage
					locale={GOLDEN_FORMATS}
					firstDayOfWeek={week}
					{...device}
				/>
			</AppProviders>
		</Url>
	);
}

/** Renders the page. With `seed`, the list is in the cache as the server render leaves it. */
function renderPage({
	answer = () => ok(GOLDEN_GOAL_LIST),
	seed,
	search = "",
}: {
	answer?: () => Response | Promise<Response>;
	seed?: GoalList;
	/** The URL's query, such as "?open=<id>". */
	search?: string;
} = {}) {
	const reads = route(network, "get", "/api/goals", answer);
	const queryClient = testClient();
	if (seed) queryClient.setQueryData(goalKeys.list(), seed);
	const rows = route(network, "get", "/api/transactions", () =>
		ok(pageOf([moved(1, "2026-10-15", 300000)])),
	);
	const url = urlHarness(search, "/goals");
	const view = render(page(queryClient, url));
	return {
		...view,
		queryClient,
		reads,
		rows,
		calls: url.calls,
		user: userEvent.setup(),
	};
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
	screen
		.getByText(name, { selector: "[role=row] *" })
		.closest<HTMLElement>('[role="row"]')!;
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
		// What it does not have leaves no gap in the reading.
		expect(row).toHaveAccessibleName(
			"Emergency fund, ₹10,000.00 of ₹1,00,000.00, 10.0% · no date, At your pace, about May 2028.",
		);
	});

	test("the page's buttons, each of which does something", () => {
		renderPage({ seed: GOLDEN_GOAL_LIST });
		expect(
			screen.getAllByRole("button").map((each) => each.textContent),
		).toEqual(["New Goal", "Share it out"]);
	});

	test("Premium counts without a limit", () => {
		renderPage({ seed: listOf(GOLDEN_GOAL_LIST.items, { limit: null }) });
		expect(screen.getByText("2 active")).toBeVisible();
	});

	test("the arrows move between the rows", async () => {
		const { user } = renderPage({ seed: GOLDEN_GOAL_LIST });
		await user.tab();
		expect(screen.getByRole("radio", { name: "List" })).toHaveFocus();
		await user.tab();
		expect(screen.getByRole("button", { name: "New Goal" })).toHaveFocus();
		await user.tab();
		expect(screen.getByRole("button", { name: "Share it out" })).toHaveFocus();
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
		expect(row).toHaveAccessibleName(
			"New phone, Reached ₹30,000.00, Completed 20 Jun 2026 · ₹2,000.00 still in it",
		);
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

	test("opening one leaves the other open, and its words with it", async () => {
		const { user } = renderPage({ seed: all });
		await user.click(group("Completed"));
		await user.click(group("Archived"));
		for (const name of ["Completed", "Archived"]) {
			expect(group(name)).toHaveAttribute("aria-expanded", "true");
			expect(group(name)).toHaveAccessibleName(/Newest first$/);
		}
	});

	test("a link to an ended Goal opens its group and leaves the other as it was", async () => {
		media({ wide: true, docked: true });
		const { user } = renderPage({ seed: all });
		await user.click(group("Archived"));
		act(() => window.history.pushState(null, "", `/goals?open=${completed.id}`));
		await waitFor(() =>
			expect(group("Completed")).toHaveAttribute("aria-expanded", "true"),
		);
		expect(group("Archived")).toHaveAttribute("aria-expanded", "true");
		expect(group("Archived")).toHaveAccessibleName(/Newest first$/);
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

	test("a group with no Goal is left out, and with neither so is their card", () => {
		const { container, unmount } = renderPage({ seed: GOLDEN_GOAL_LIST });
		// The summary and the active Goals.
		expect(container.querySelectorAll("section")).toHaveLength(2);
		unmount();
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

	test("no Goal at all: the message, with what is saved", () => {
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

describe("selection and the panel (BR-F06-23, BR-F06-39)", () => {
	const all = listOf([...GOLDEN_GOAL_LIST.items, completed, archived]);
	const panel = () => screen.queryByRole("complementary", { name: "Goal" });
	const drawer = () => screen.queryByRole("dialog", { name: "Goal" });
	/** The Goal the panel or the drawer shows, or `null`. */
	const shownGoal = () =>
		screen.queryByRole("heading", {
			level: 3,
			name: /^(?!How Goals work|Money in|On the way to|So far|How it went)/,
		})?.textContent ?? null;
	const isSelected = (name: string) =>
		rowOf(name).getAttribute("aria-selected") === "true";

	describe("docked", () => {
		const docked = (options: Parameters<typeof renderPage>[0] = {}) => {
			media({ wide: true, docked: true });
			return renderPage({ seed: all, ...options });
		};

		test("shows the overview until a Goal is selected, and reads no rows", () => {
			const { rows } = docked();
			expect(
				screen.getByRole("heading", { name: "Your Goals" }),
			).toBeVisible();
			expect(rows).toHaveLength(0);
		});

		test("a row selects, another moves it, the same one again clears it", async () => {
			const { user, rows } = docked();
			await user.click(rowOf("Vacation"));
			expect(isSelected("Vacation")).toBe(true);
			expect(shownGoal()).toBe("Vacation");
			await user.click(rowOf("Emergency fund"));
			expect(isSelected("Vacation")).toBe(false);
			expect(shownGoal()).toBe("Emergency fund");
			await waitFor(() => expect(rows).toHaveLength(2));
			await user.click(rowOf("Emergency fund"));
			expect(shownGoal()).toBeNull();
			expect(
				screen.getByRole("heading", { name: "Your Goals" }),
			).toBeVisible();
		});

		test("Down and Up select through the rows shown, and stop at the ends", async () => {
			const { user } = docked();
			await user.keyboard("{ArrowDown}");
			expect(shownGoal()).toBe("Vacation");
			expect(rowOf("Vacation")).toHaveFocus();
			// Closed groups are passed over: Emergency fund is the last row shown.
			await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
			expect(shownGoal()).toBe("Emergency fund");
			await user.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}");
			expect(shownGoal()).toBe("Vacation");
		});

		test("the arrows cross into an open group, and back", async () => {
			const { user } = docked();
			await user.click(screen.getByRole("button", { name: /^Archived/ }));
			await user.click(rowOf("Emergency fund"));
			await user.keyboard("{ArrowDown}");
			// Completed is closed between them.
			expect(shownGoal()).toBe("Film camera");
			expect(rowOf("Film camera")).toHaveFocus();
			await user.keyboard("{ArrowUp}");
			expect(shownGoal()).toBe("Emergency fund");
		});

		test("Enter and Space select the focused row", async () => {
			const { user } = docked();
			// Past the view switch, New Goal and Share it out.
			await user.tab();
			await user.tab();
			await user.tab();
			await user.tab();
			await user.keyboard("{Enter}");
			expect(shownGoal()).toBe("Vacation");
			await user.keyboard(" ");
			expect(shownGoal()).toBeNull();
		});

		test("Escape clears, and the row keeps the focus", async () => {
			const { user } = docked();
			await user.click(rowOf("Vacation"));
			await user.keyboard("{Escape}");
			expect(shownGoal()).toBeNull();
			expect(rowOf("Vacation")).toHaveFocus();
			await user.keyboard("{Escape}");
			expect(shownGoal()).toBeNull();
		});

		test.each(["click", "Enter", "Escape"])(
			"Close details by %s gives the focus back to the row",
			async (how) => {
				const { user } = docked();
				await user.click(rowOf("Emergency fund"));
				const button = screen.getByRole("button", {
					name: "Close details",
				});
				if (how === "click") await user.click(button);
				else {
					act(() => button.focus());
					await user.keyboard(`{${how}}`);
				}
				expect(shownGoal()).toBeNull();
				expect(rowOf("Emergency fund")).toHaveFocus();
			},
		);

		test("Escape is listed under Goals", () => {
			docked();
			const listed = [...getHotkeyManager().registrations.state.values()].map(
				(each) => each.options.meta,
			);
			expect(listed).toContainEqual({
				name: "Clear the selection",
				group: "Goals",
			});
		});

		test("letters never jump to a row", async () => {
			const { user } = docked();
			await user.click(rowOf("Vacation"));
			await user.keyboard("vm");
			expect(shownGoal()).toBe("Vacation");
			expect(rowOf("Vacation")).toHaveFocus();
		});

		test("a Goal gone after a read is cleared, and stays so if it returns", async () => {
			let items = all.items.slice(1);
			const { user, queryClient } = docked({
				answer: () => ok(listOf(items)),
			});
			await user.click(rowOf("Vacation"));
			const again = () =>
				act(() => queryClient.refetchQueries({ queryKey: goalKeys.list() }));
			await again();
			await waitFor(() => expect(shownGoal()).toBeNull());
			expect(rowNames("Active")).toEqual(["Emergency fund"]);
			items = all.items;
			await again();
			await waitFor(() => expect(isSelected("Vacation")).toBe(false));
			expect(shownGoal()).toBeNull();
		});

		test("a Goal that changed stays selected, with its new figures", async () => {
			const { user, queryClient } = docked({
				answer: () =>
					ok(
						listOf([
							goalItem("vacation", {
								money: { progressMinor: 1500000 },
							}),
						]),
					),
			});
			await user.click(rowOf("Vacation"));
			await act(() =>
				queryClient.refetchQueries({ queryKey: goalKeys.list() }),
			);
			await waitFor(() =>
				expect(panel()).toHaveTextContent("of ₹30,000.00 · 50.0%"),
			);
			expect(shownGoal()).toBe("Vacation");
		});

		test("the panel is left out while loading, on error and with no Goal", async () => {
			media({ wide: true, docked: true });
			const first = renderPage({
				answer: () => refuse(500, "internal_error"),
			});
			expect(panel()).toBeNull();
			await screen.findByText("Goals could not be loaded.");
			expect(panel()).toBeNull();
			first.unmount();
			docked({ seed: listOf([]) });
			expect(screen.getByText("No Goals yet.")).toBeVisible();
			expect(panel()).toBeNull();
		});
	});

	describe("below 1180 px", () => {
		test("a row opens the drawer; closing it gives the focus back", async () => {
			const { user } = renderPage({ seed: all });
			expect(drawer()).toBeNull();
			await user.click(rowOf("Emergency fund"));
			expect(drawer()).toHaveTextContent("Emergency fund");
			await user.click(screen.getByRole("button", { name: "Close details" }));
			await waitFor(() => expect(drawer()).toBeNull());
			expect(isSelected("Emergency fund")).toBe(false);
			await waitFor(() => expect(rowOf("Emergency fund")).toHaveFocus());
		});

		test("Escape closes it", async () => {
			const { user } = renderPage({ seed: all });
			await user.click(rowOf("Vacation"));
			await user.keyboard("{Escape}");
			await waitFor(() => expect(drawer()).toBeNull());
			expect(isSelected("Vacation")).toBe(false);
		});

		test("the arrows only move the focus", async () => {
			const { user } = renderPage({ seed: all });
			await user.keyboard("{ArrowDown}{ArrowDown}");
			expect(rowOf("Emergency fund")).toHaveFocus();
			expect(drawer()).toBeNull();
		});

		test("inside the open drawer the arrows leave the list alone", async () => {
			const { user } = renderPage({ seed: all });
			await user.click(rowOf("Vacation"));
			// No row takes the focus, not even for a moment before the drawer takes it back.
			const rowFocused = vi.fn();
			for (const name of ["Vacation", "Emergency fund"])
				rowOf(name).addEventListener("focus", rowFocused);
			await user.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}");
			expect(rowFocused).not.toHaveBeenCalled();
			expect(shownGoal()).toBe("Vacation");
			expect(drawer()).toContainElement(document.activeElement as HTMLElement);
		});
	});

	// AC-F06-25
	describe("the deep link", () => {
		const groupOf = (name: string) =>
			screen.getByRole("button", { name: new RegExp(`^${name} · `) });
		const search = (id: string) => `?open=${id}&from=chart`;
		const dropped = [{ mode: "replace", href: "/goals?from=chart" }];

		test.each([
			["an active Goal", all.items[0]!, "false", "false"],
			["a completed one", completed, "true", "false"],
			["an archived one", archived, "false", "true"],
		])(
			"%s is selected with only its group open",
			async (_what, goal, inCompleted, inArchived) => {
				media({ wide: true, docked: true });
				const { calls } = renderPage({
					seed: all,
					search: search(goal.id),
				});
				await waitFor(() => expect(calls).toEqual(dropped));
				expect(shownGoal()).toBe(goal.name);
				expect(isSelected(goal.name)).toBe(true);
				expect(groupOf("Completed")).toHaveAttribute(
					"aria-expanded",
					inCompleted,
				);
				expect(groupOf("Archived")).toHaveAttribute(
					"aria-expanded",
					inArchived,
				);
			},
		);

		test.each(["nope", "%3Cb%3E", `${completed.id}0`])(
			"an unknown id, %s, selects nothing and is dropped",
			async (id) => {
				media({ wide: true, docked: true });
				const { calls } = renderPage({ seed: all, search: search(id) });
				await waitFor(() => expect(calls).toEqual(dropped));
				expect(shownGoal()).toBeNull();
			},
		);

		test("it waits for a list still loading", async () => {
			media({ wide: true, docked: true });
			const { calls } = renderPage({
				answer: () => ok(all),
				search: search(archived.id),
			});
			expect(calls).toEqual([]);
			await waitFor(() => expect(shownGoal()).toBe("Film camera"));
			await waitFor(() => expect(calls).toEqual(dropped));
		});

		test("below 1180 px it opens the drawer", async () => {
			renderPage({ seed: all, search: search(completed.id) });
			await waitFor(() => expect(drawer()).toHaveTextContent("New phone"));
		});

		test("once closed, it does not open again on the next read", async () => {
			media({ wide: true, docked: true });
			const { calls, user, queryClient } = renderPage({
				seed: all,
				answer: () => ok(all),
				search: search(archived.id),
			});
			await waitFor(() => expect(calls).toEqual(dropped));
			await user.click(screen.getByRole("button", { name: "Close details" }));
			await act(() =>
				queryClient.refetchQueries({ queryKey: goalKeys.list() }),
			);
			expect(shownGoal()).toBeNull();
		});
	});
});

// D-689, D-629
describe("List and Timeline (BR-F06-22, BR-F06-37)", () => {
	const all = listOf([...GOLDEN_GOAL_LIST.items, completed, archived]);
	const choice = (name: string) => screen.getByRole("radio", { name });
	const shows = () => (key() ? "timeline" : "list");
	const key = () => screen.queryByText("Dots: at your pace");
	const wide = (options: Parameters<typeof renderPage>[0] = {}) => {
		media({ wide: true, docked: true });
		return renderPage({ seed: all, ...options });
	};

	test("List at first; a choice shows at once and is remembered", async () => {
		const { user } = wide();
		expect(
			screen.getByRole("radiogroup", { name: "Show Goals as" }),
		).toBeVisible();
		expect(
			screen
				.getAllByRole("radio")
				.map((each) => each.closest("label")?.textContent),
		).toEqual(["List", "Timeline"]);
		expect(choice("List")).toBeChecked();
		expect(shows()).toBe("list");
		await user.click(choice("Timeline"));
		expect(choice("Timeline")).toBeChecked();
		expect(shows()).toBe("timeline");
		expect(window.localStorage.getItem("daybook.goals.view")).toBe("timeline");
		expect(document.cookie).toContain("daybook_view_goals=timeline");
		expect(document.cookie).toContain("daybook_wide=wide");
		await user.click(choice("List"));
		expect(shows()).toBe("list");
		expect(document.cookie).toContain("daybook_view_goals=list");
	});

	test.each([
		["timeline", true, "timeline"],
		["list", true, "list"],
		["calendar", true, "list"],
		["", true, "list"],
		["timeline", false, "list"],
	])("remembered %j, wide %s: %s", (stored, isWide, view) => {
		media({ wide: isWide });
		window.localStorage.setItem(VIEW_KEY, stored);
		renderPage({ seed: all });
		expect(shows()).toBe(view);
		expect(window.localStorage.getItem(VIEW_KEY)).toBe(stored);
	});

	test("below 768 px CSS hides the switch, and the cookie says narrow", () => {
		media({ wide: false });
		renderPage({ seed: all });
		expect(
			screen
				.getByRole("radiogroup", { name: "Show Goals as" })
				.closest(".max-md\\:hidden"),
		).not.toBeNull();
		expect(document.cookie).toContain("daybook_wide=narrow");
	});

	test("storage that refuses a write still switches the view", async () => {
		const { user } = wide();
		vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new DOMException("full", "QuotaExceededError");
		});
		await user.click(choice("Timeline"));
		expect(shows()).toBe("timeline");
	});

	test("there is no switch without an active Goal, while loading or with none", async () => {
		const group = () => screen.queryByRole("radiogroup");
		const ended = wide({ seed: listOf([completed, archived]) });
		expect(group()).toBeNull();
		ended.unmount();
		const empty = wide({ seed: listOf([]) });
		expect(group()).toBeNull();
		empty.unmount();
		media({ wide: true, docked: true });
		renderPage({ answer: async () => (await delay("infinite"), ok({})) });
		expect(group()).toBeNull();
	});

	test("the Timeline takes the active rows' place alone, under the same heading", async () => {
		const { user } = wide();
		await user.click(choice("Timeline"));
		expect(screen.getByText("Active · 2")).toBeVisible();
		expect(rowNames("Active")).toEqual(["Vacation", "Emergency fund"]);
		await user.click(screen.getByRole("button", { name: /^Completed · / }));
		// An ended Goal is a row in both views.
		expect(rowOf("New phone")).toHaveTextContent("Reached ₹30,000.00");
		expect(rowNames("Active")).toEqual(["Vacation", "Emergency fund"]);
	});

	test("a selection stays when the view changes, both ways", async () => {
		const { user } = wide();
		await user.click(rowOf("Vacation"));
		await user.click(choice("Timeline"));
		expect(rowOf("Vacation")).toHaveAttribute("aria-selected", "true");
		expect(rowOf("Emergency fund")).toHaveAttribute("aria-selected", "false");
		await user.click(rowOf("Emergency fund"));
		await user.click(choice("List"));
		expect(rowOf("Emergency fund")).toHaveAttribute("aria-selected", "true");
	});

	test("on the Timeline: press, press again, the arrows and Escape", async () => {
		const { user } = wide();
		await user.click(choice("Timeline"));
		await user.click(rowOf("Vacation"));
		await user.keyboard("{ArrowDown}");
		expect(rowOf("Emergency fund")).toHaveFocus();
		expect(rowOf("Emergency fund")).toHaveAttribute("aria-selected", "true");
		await user.keyboard("{Escape}");
		expect(rowOf("Emergency fund")).toHaveAttribute("aria-selected", "false");
		await user.click(rowOf("Vacation"));
		await user.click(rowOf("Vacation"));
		expect(rowOf("Vacation")).toHaveAttribute("aria-selected", "false");
	});

	test("letters never jump to a row", async () => {
		const { user } = wide();
		await user.click(choice("Timeline"));
		await user.click(rowOf("Vacation"));
		await user.keyboard("m");
		expect(rowOf("Vacation")).toHaveFocus();
	});

	test("from 768 to 1180 px a row opens the drawer and gets the focus back", async () => {
		media({ wide: true });
		const { user } = renderPage({ seed: all });
		await user.click(choice("Timeline"));
		await user.click(rowOf("Vacation"));
		expect(screen.getByRole("dialog", { name: "Goal" })).toBeVisible();
		await user.click(screen.getByRole("button", { name: "Close details" }));
		await waitFor(() => expect(rowOf("Vacation")).toHaveFocus());
	});

	test("a link to a completed Goal opens its group and leaves the Timeline", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		wide({ search: `?open=${completed.id}` });
		expect(shows()).toBe("timeline");
		expect(rowOf("New phone")).toHaveAttribute("aria-selected", "true");
	});

	test("a row is named with everything its picture says", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		wide();
		expect(rowOf("Vacation")).toHaveAccessibleName(
			"Vacation, ₹25,000.00 to go. Behind. At your pace, about Sept 2027, 6 months late. Your date: 31 Mar 2027.",
		);
		for (const text of [
			"₹25,000.00 to go",
			"31 Mar 2027",
			"Sept 2027 at your pace, 6 months late",
		])
			expect(within(rowOf("Vacation")).getByText(text)).toBeVisible();
	});

	test("its marks: a bar, dots, the month reached and the date, along one axis", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		const { container } = wide();
		const part = (row: string, name: string) =>
			rowOf(row).querySelector<HTMLElement>(`[data-part="${name}"]`);
		// 1 September 2026 to 30 June 2028 is 668 days; today is the 62nd after the first.
		expect(part("Vacation", "bar")!.style.left).toBe("0%");
		expect(part("Vacation", "bar")!.style.width).toBe("9.28%");
		expect(part("Vacation", "bar")!.style.background).toBe("var(--goal-teal)");
		// 30 September 2027 is the 394th.
		expect(part("Vacation", "dots")!.style.left).toBe("9.28%");
		expect(part("Vacation", "dots")!.style.width).toBe("49.7%");
		expect(part("Vacation", "reached")!.style.left).toBe("58.98%");
		// 31 March 2027 is the 211th.
		expect(part("Vacation", "date")!.style.left).toBe("31.59%");
		expect(part("Emergency fund", "date")).toBeNull();
		const today = container.querySelectorAll<HTMLElement>('[data-part="today"]');
		expect([...today].map((each) => each.style.left)).toEqual(["9.28%"]);
		expect(
			[...container.querySelectorAll('[data-part="tick"]')].map(
				(tick) => tick.textContent,
			),
		).toEqual([
			"Sept 2026",
			"Dec",
			"Mar 2027",
			"Jun",
			"Sept",
			"Dec",
			"Mar 2028",
		]);
	});

	test("a bar starts where its Goal does", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		const later = goalItem("emergencyFund", {
			record: { createdAt: "2026-10-01T06:00:00.000Z" },
		});
		wide({ seed: listOf([goalItem("vacation"), later]) });
		const bar =
			rowOf("Emergency fund").querySelector<HTMLElement>('[data-part="bar"]')!;
		// The 30th day to the 62nd, on an axis of its own length.
		const [left, width] = [bar.style.left, bar.style.width].map(parseFloat);
		expect(left! + width!).toBeCloseTo((left! / 30) * 62, 1);
		expect(left).toBeGreaterThan(0);
	});

	test("a row's texts stay apart when read as one", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		wide();
		expect(rowOf("Vacation").textContent).toContain(
			"Vacation ₹25,000.00 to go 31 Mar 2027 Sept 2027 at your pace",
		);
	});

	test("past 36 months: no ring and no mark, only the date at the edge", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		const far = goalItem("vacation", {
			record: { targetDate: "2036-11-30" },
			item: { projectedMonth: "2034-01" },
		});
		wide({ seed: listOf([far]) });
		const row = rowOf("Vacation");
		expect(row.querySelector('[data-part="dots"]')).not.toBeNull();
		expect(row.querySelector('[data-part="reached"]')).toBeNull();
		expect(row.querySelector('[data-part="date"]')).toBeNull();
		expect(within(row).getByText("30 Nov 2036")).toBeVisible();
	});

	test("a Goal without a pace has no dots", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		const idle = goalItem("emergencyFund", {
			money: { recentMonthsMinor: [0, 0, 0] },
		});
		wide({ seed: listOf([idle]) });
		const row = rowOf("Emergency fund");
		expect(row.querySelector('[data-part="dots"]')).toBeNull();
		expect(row.querySelector('[data-part="bar"]')).not.toBeNull();
	});

	/** The share of the axis kept free before a text, or after it when it ends at its place. */
	const roomFor = (row: string, text: string) => {
		const line = within(rowOf(row)).getByText(text).parentElement!;
		return {
			room: (line.firstElementChild as HTMLElement).style.flexBasis,
			isAfter: line.classList.contains("flex-row-reverse"),
			hasGap: line.classList.contains("ps-2"),
		};
	};

	test("a date ahead starts at its mark, and a passed one ends there", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		const passed = goalItem("vacation", {
			record: {
				id: "0192f1a0-0000-7000-8001-0000000000d1",
				name: "Course fee",
				targetDate: "2026-10-20",
			},
		});
		wide({ seed: listOf([passed, ...GOLDEN_GOAL_LIST.items]) });
		expect(roomFor("Vacation", "31 Mar 2027")).toMatchObject({
			room: "31.59%",
			isAfter: false,
		});
		// 20 October is the 49th day of 668.
		expect(roomFor("Course fee", "20 Oct")).toMatchObject({
			room: "92.66%",
			isAfter: true,
		});
	});

	test("a note starts under the month it names, or just past the line of today", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		const idle = goalItem("emergencyFund", {
			money: { recentMonthsMinor: [0, 0, 0] },
		});
		wide({ seed: listOf([goalItem("vacation"), idle]) });
		expect(
			roomFor("Vacation", "Sept 2027 at your pace, 6 months late").hasGap,
		).toBe(false);
		expect(
			roomFor("Emergency fund", "Nothing added in the last 2 full months."),
		).toMatchObject({ isAfter: false, hasGap: true });
	});

	test("the key says what each mark is", () => {
		window.localStorage.setItem(VIEW_KEY, "timeline");
		wide();
		expect(key()!.parentElement).toHaveTextContent(
			"Bar: saving so farDots: at your paceMark: your dateLine: today",
		);
	});

	describe("the server's draw", () => {
		const server = (device: Parameters<typeof page>[2]) => {
			const queryClient = testClient();
			queryClient.setQueryData(goalKeys.list(), all);
			return {
				queryClient,
				html: renderToString(
					page(queryClient, urlHarness("", "/goals"), device),
				),
			};
		};

		test.each([
			["timeline", true, true],
			["timeline", false, false],
			["list", true, false],
			["timeline", undefined, false],
			[undefined, undefined, false],
		] as const)("cookies %s and wide %s: Timeline %s", (view, isWide, drawn) => {
			const { html } = server({
				...(view === undefined ? {} : { initialView: view }),
				...(isWide === undefined ? {} : { initialWide: isWide }),
			});
			expect(html.includes("Dots: at your pace")).toBe(drawn);
			expect(html).toContain("Vacation");
		});

		test("a remembered Timeline is the browser's first draw too", async () => {
			media({ wide: true, docked: true });
			const device = { initialView: "timeline", initialWide: true } as const;
			const { queryClient, html } = server(device);
			const container = document.createElement("div");
			document.body.append(container);
			container.innerHTML = html;
			const onRecoverableError = vi.fn();
			const root = await act(async () =>
				hydrateRoot(
					container,
					page(queryClient, urlHarness("", "/goals"), device),
					{ onRecoverableError },
				),
			);
			expect(onRecoverableError).not.toHaveBeenCalled();
			expect(shows()).toBe("timeline");
			act(() => root.unmount());
			container.remove();
		});
	});
});

describe("creating and editing", () => {
	const VACATION = goalItem("vacation");
	const FUND = goalItem("emergencyFund");
	const passed = goalItem("vacation", {
		record: {
			id: "0192f1a0-0000-7000-8001-0000000000d1",
			name: "Diwali gifts",
			targetDate: "2026-10-31",
		},
	});

	/** A page on a small server that keeps what is written to it. */
	function setup({
		items = GOLDEN_GOAL_LIST.items,
		wide = true,
		docked = true,
		undo = () => ok({ goals: [], deletedTransactions: 0, currency: "INR" }),
	}: {
		items?: GoalItem[];
		wide?: boolean;
		docked?: boolean;
		undo?: () => Response;
	} = {}) {
		media({ wide, docked });
		let saved = items;
		const first = items;
		const view = renderPage({
			seed: listOf(items),
			answer: () => ok(listOf(saved)),
		});
		const posts = route(network, "post", "/api/goals", ({ body }) => {
			const { id, name } = body as GoalItem;
			const goal = goalItem("vacation", { record: { id, name, version: 1 } });
			saved = [...saved, goal];
			return ok({ goal, transactions: [], currency: "INR" }, 201);
		});
		const patches = items.map((item) =>
			route(network, "patch", `/api/goals/${item.id}`, ({ body }) => {
				const changes = body as Partial<GoalItem>;
				const goal = { ...item, ...changes, version: item.version + 1 };
				saved = saved.map((each) => (each.id === item.id ? goal : each));
				return ok({ goal, transactions: [], currency: "INR" });
			}),
		);
		const undos = route(network, "post", "/api/goals/undo", () => {
			const answer = undo();
			if (answer.ok) saved = first;
			return answer;
		});
		return { ...view, posts, patches, undos };
	}
	type User = ReturnType<typeof setup>["user"];

	const panel = () => screen.getByRole("complementary", { name: "Goal" });
	const form = (name: string) => screen.findByRole("dialog", { name });
	const button = (name: string) => screen.getByRole("button", { name });
	const closed = () =>
		waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: /New Goal|^Edit/ }),
			).toBeNull(),
		);
	const create = async (user: User, name: string) => {
		await form("New Goal");
		await user.type(
			screen.getByRole("textbox", { name: "What are you saving for?" }),
			name,
		);
		const target = screen.getByRole("textbox", { name: "Target" });
		await user.clear(target);
		await user.type(target, "80000");
		await user.click(button("Create Goal"));
		await closed();
	};
	const isSelected = (name: string) =>
		rowOf(name).getAttribute("aria-selected") === "true";

	test("docked, a new Goal is selected and its notice is in the panel", async () => {
		const { user } = setup();
		await user.click(button("New Goal"));
		await create(user, "New laptop");
		expect(isSelected("New laptop")).toBe(true);
		expect(within(panel()).getByText("New laptop created.")).toBeVisible();
		expect(screen.getAllByText("New laptop created.")).toHaveLength(1);
		await waitFor(() => expect(button("New Goal")).toHaveFocus());
	});

	test("selecting another Goal moves the notice above the list, and back", async () => {
		const { user } = setup();
		await user.click(button("New Goal"));
		await create(user, "New laptop");
		await user.click(rowOf("Vacation"));
		expect(within(panel()).queryByText("New laptop created.")).toBeNull();
		const notice = screen.getByText("New laptop created.");
		expect(notice.compareDocumentPosition(rowOf("Vacation"))).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
		await user.click(rowOf("New laptop"));
		expect(within(panel()).getByText("New laptop created.")).toBeVisible();
	});

	// D-704
	test("below 1180 px with nothing selected, no drawer opens: the notice is above the list", async () => {
		const { user } = setup({ docked: false });
		await user.click(button("New Goal"));
		await create(user, "New laptop");
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(screen.getByText("New laptop created.")).toBeVisible();
		expect(isSelected("New laptop")).toBe(false);
	});

	test("Undo takes the Goal away, and New Goal takes the focus", async () => {
		const { user, undos } = setup();
		await user.click(button("New Goal"));
		await create(user, "New laptop");
		await user.click(button("Undo"));
		await waitFor(() =>
			expect(screen.queryByText("New laptop created.")).toBeNull(),
		);
		expect(undos).toHaveLength(1);
		expect(screen.queryByRole("row", { name: /^New laptop/ })).toBeNull();
		expect(screen.getByRole("heading", { name: "Your Goals" })).toBeVisible();
		await waitFor(() => expect(button("New Goal")).toHaveFocus());
	});

	test("an Undo that fails says why in the same place, and can be dismissed", async () => {
		const { user } = setup({ undo: () => refuse(422, "validation_failed") });
		await user.click(button("New Goal"));
		await create(user, "New laptop");
		await focusSettled();
		await user.click(button("Undo"));
		const failure = await within(panel()).findByRole("alert");
		expect(failure).toHaveTextContent("This change can't be undone any more.");
		expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
		// Undo had the focus and is gone; Dismiss, once it is gone too, gives it to the row again.
		await waitFor(() => expect(rowOf("New laptop")).toHaveFocus());
		await user.click(button("Dismiss"));
		expect(screen.queryByRole("alert")).toBeNull();
		await waitFor(() => expect(rowOf("New laptop")).toHaveFocus());
	});

	test("an Undo that meets a change asks, and Keep theirs ends it", async () => {
		const { user } = setup({
			undo: () =>
				refuse(409, "version_conflict", {
					details: {
						current: goalItem("vacation", {
							record: { name: "Goa", version: 7 },
						}),
					},
				}),
		});
		await user.click(button("New Goal"));
		await create(user, "New laptop");
		await user.click(button("Undo"));
		const view = await form("This Goal changed on another device");
		expect(
			within(view).getByText(
				"It changed after you chose to undo it. Delete it anyway, or keep it as it is saved now.",
			),
		).toBeVisible();
		expect(
			within(view).getByRole("button", { name: "Delete anyway" }),
		).toBeEnabled();
		// The page's keys rest under it.
		await user.keyboard("e");
		expect(screen.queryByRole("dialog", { name: /^Edit/ })).toBeNull();
		await user.click(within(view).getByRole("button", { name: "Keep it" }));
		await waitFor(() =>
			expect(screen.queryByText("New laptop created.")).toBeNull(),
		);
		expect(rowOf("New laptop")).toBeVisible();
	});

	test("while an Undo that met a change is sent again, its button waits", async () => {
		const answers: ((answer: Response) => void)[] = [];
		const { user } = setup();
		await user.click(button("New Goal"));
		await create(user, "New laptop");
		route(
			network,
			"post",
			"/api/goals/undo",
			() => new Promise<Response>((resolve) => answers.push(resolve)),
		);
		await user.click(button("Undo"));
		await waitFor(() =>
			expect(button("Undo")).toHaveAttribute("data-pending", "true"),
		);
		expect(button("Dismiss")).toHaveAttribute("aria-disabled", "true");
		await waitFor(() => expect(answers).toHaveLength(1));
		answers[0]!(
			refuse(409, "version_conflict", {
				details: { current: goalItem("vacation") },
			}),
		);
		await user.click(
			await screen.findByRole("button", { name: "Delete anyway" }),
		);
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /Delete anyway/ }),
			).toHaveAttribute("data-pending", "true"),
		);
		await waitFor(() => expect(answers).toHaveLength(2));
		answers[1]!(ok({ goals: [], deletedTransactions: 0, currency: "INR" }));
		await closed();
	});

	test("New Goal starts at the name, not at the date", async () => {
		const { user } = setup();
		await user.click(button("New Goal"));
		await form("New Goal");
		await waitFor(() =>
			expect(
				screen.getByRole("textbox", { name: "What are you saving for?" }),
			).toHaveFocus(),
		);
	});

	describe("the first Goal (BR-F06-45)", () => {
		const cards = () =>
			screen.getAllByRole("listitem").map((each) => each.textContent);

		test("the empty page has four ideas and New Goal", () => {
			setup({ items: [] });
			expect(cards()).toEqual([
				"Emergency fund 3 months of your spending, about ₹90,000",
				"Vacation A trip with a date",
				"Car A bigger target, by what you can save",
				"Something else Start from blank",
			]);
			expect(button("New Goal")).toBeEnabled();
		});

		test.each([
			["Emergency fund", "Emergency fund", "90,000.00", "No plan"],
			["Vacation", "Vacation", "", "By a date"],
			["Car", "Car", "", "By a monthly amount"],
			["Something else", "", "", "By a date"],
		])("%s fills in the form", async (idea, name, target, plan) => {
			const { user } = setup({ items: [] });
			await user.click(
				screen.getByRole("button", { name: new RegExp(`^${idea}`) }),
			);
			await form("New Goal");
			expect(
				screen.getByRole("textbox", { name: "What are you saving for?" }),
			).toHaveValue(name);
			expect(screen.getByRole("textbox", { name: "Target" })).toHaveValue(
				target,
			);
			expect(screen.getByRole("radio", { name: plan })).toBeChecked();
		});

		test("New Goal after an idea was closed is blank again", async () => {
			const { user } = setup({ items: [] });
			await user.click(screen.getByRole("button", { name: /^Car/ }));
			await form("New Goal");
			await user.click(button("Cancel"));
			await closed();
			await user.click(button("New Goal"));
			await form("New Goal");
			expect(
				screen.getByRole("textbox", { name: "What are you saving for?" }),
			).toHaveValue("");
		});

		test("its card is gone after the save, so its row takes the focus", async () => {
			const { user } = setup({ items: [] });
			await user.click(
				screen.getByRole("button", { name: /^Something else/ }),
			);
			await create(user, "Bike");
			await waitFor(() => expect(rowOf("Bike")).toHaveFocus());
			// Undone, the empty page is back.
			await user.click(button("Undo"));
			expect(await screen.findByText("No Goals yet.")).toBeVisible();
			await waitFor(() => expect(button("New Goal")).toHaveFocus());
		});

		test("an Undo that fails on the empty page still shows", async () => {
			let isGone = false;
			const { user, queryClient } = setup({
				items: [],
				undo: () => {
					isGone = true;
					return refuse(404, "not_found");
				},
			});
			await user.click(button("New Goal"));
			await create(user, "Bike");
			await user.click(button("Undo"));
			await screen.findByRole("alert");
			expect(isGone).toBe(true);
			act(() => queryClient.setQueryData(goalKeys.list(), listOf([])));
			expect(await screen.findByText("No Goals yet.")).toBeVisible();
			expect(screen.getByRole("alert")).toHaveTextContent(
				"This Goal was deleted on another device.",
			);
		});
	});

	test("with none active, the message offers New Goal too", async () => {
		const { user } = setup({ items: [archived] });
		const [, inMessage] = screen.getAllByRole("button", { name: "New Goal" });
		await user.click(inMessage!);
		expect(await form("New Goal")).toBeVisible();
	});

	test("there is no New Goal while loading or after a failed load", async () => {
		renderPage({ answer: () => refuse(500, "internal") });
		expect(screen.queryByRole("button", { name: "New Goal" })).toBeNull();
		expect(await screen.findByText("Goals could not be loaded.")).toBeVisible();
		expect(screen.queryByRole("button", { name: "New Goal" })).toBeNull();
	});

	describe("Edit", () => {
		test("the panel's Edit, then its notice, the row and Undo", async () => {
			const { user, patches, undos } = setup();
			await user.click(rowOf("Vacation"));
			await user.click(button("Edit"));
			await form("Edit Vacation");
			const name = screen.getByRole("textbox", { name: "Name" });
			await user.clear(name);
			await user.type(name, "Japan");
			await user.click(button("Save changes"));
			await closed();
			expect(patches[0]?.map((each) => each.body)).toEqual([
				{ name: "Japan" },
			]);
			expect(within(panel()).getByText("Japan saved.")).toBeVisible();
			expect(isSelected("Japan")).toBe(true);
			await waitFor(() => expect(button("Edit")).toHaveFocus());
			await user.click(button("Undo"));
			await waitFor(() => expect(rowOf("Vacation")).toHaveFocus());
			expect(undos[0]?.body).toMatchObject({
				goal: { id: VACATION.id, previous: { name: "Vacation" } },
			});
		});

		test("E edits the selected Goal; without one, or typed in a box, nothing", async () => {
			const { user } = setup();
			await user.keyboard("e");
			expect(screen.queryByRole("dialog")).toBeNull();
			await user.click(rowOf("Vacation"));
			await user.keyboard("e");
			await form("Edit Vacation");
			await user.keyboard("e");
			expect(screen.getAllByRole("dialog")).toHaveLength(1);
			expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
				"Vacatione",
			);
			// Escape closes the form and leaves the selection.
			await user.keyboard("{Escape}");
			await closed();
			expect(isSelected("Vacation")).toBe(true);
		});

		test("E with a modifier is the browser's", async () => {
			const { user } = setup();
			await user.click(rowOf("Vacation"));
			await user.keyboard("{Control>}e{/Control}");
			await user.keyboard("{Alt>}e{/Alt}");
			expect(screen.queryByRole("dialog")).toBeNull();
		});

		test("E does nothing on a Goal that can't be edited", async () => {
			const locked = goalItem("vacation", { item: { locked: true } });
			const { user } = setup({ items: [locked, archived] });
			await user.click(rowOf("Vacation"));
			await user.keyboard("e");
			expect(screen.queryByRole("dialog")).toBeNull();
			await user.click(button("Archived · 1"));
			await user.click(rowOf("Film camera"));
			await user.keyboard("e");
			expect(screen.queryByRole("dialog")).toBeNull();
		});

		test("E is listed under Goals", async () => {
			const { user } = setup();
			await user.click(rowOf("Vacation"));
			const listed = [...getHotkeyManager().registrations.state.values()].map(
				(each) => each.options.meta,
			);
			expect(listed).toContainEqual({
				name: "Edit the selected Goal",
				group: "Goals",
			});
		});

		// AC-F06-44
		test("Set a date in the panel saves the date alone, and stays in the panel", async () => {
			const { user, patches } = setup();
			await user.click(rowOf("Emergency fund"));
			await user.click(button("Set a date"));
			await form("Edit Emergency fund");
			expect(
				screen.getByRole("button", { name: /Reach it by/ }),
			).toHaveFocus();
			await user.click(button("Save changes"));
			await closed();
			expect(patches[1]?.map((each) => each.body)).toEqual([
				{ targetDate: "2027-05-31" },
			]);
			expect(within(panel()).getByText("Emergency fund saved.")).toBeVisible();
		});

		test("in the drawer, E and Edit open the form over it", async () => {
			const { user } = setup({ docked: false });
			await user.click(rowOf("Vacation"));
			const drawer = await screen.findByRole("dialog", { name: "Goal" });
			await user.click(within(drawer).getByRole("button", { name: "Edit" }));
			await form("Edit Vacation");
			await user.keyboard("{Escape}");
			await closed();
			expect(screen.getByRole("dialog", { name: "Goal" })).toBeVisible();
			await user.keyboard("e");
			const name = within(await form("Edit Vacation")).getByRole("textbox", {
				name: "Name",
			});
			await user.type(name, " 2");
			await user.click(button("Save changes"));
			await closed();
			const shown = screen.getByRole("dialog", { name: "Goal" });
			expect(within(shown).getByText("Vacation 2 saved.")).toBeVisible();
			expect(screen.getAllByText("Vacation 2 saved.")).toHaveLength(1);
		});
	});

	describe("Choose a new date, in the row (BR-F06-22)", () => {
		test("only a Goal whose date passed has it", () => {
			setup({ items: [passed, VACATION, FUND] });
			expect(
				within(rowOf("Diwali gifts")).getByRole("button", {
					name: "Choose a new date",
				}),
			).toBeVisible();
			expect(within(rowOf("Vacation")).queryByRole("button")).toBeNull();
			expect(within(rowOf("Emergency fund")).queryByRole("button")).toBeNull();
		});

		test("it opens Edit at the date without selecting the row", async () => {
			const { user, patches } = setup({
				items: [passed, VACATION],
				docked: false,
			});
			await user.click(button("Choose a new date"));
			await form("Edit Diwali gifts");
			const date = screen.getByRole("button", { name: /Reach it by/ });
			expect(date).toHaveFocus();
			expect(date).toHaveTextContent("31 Oct 2026");
			expect(screen.queryByRole("dialog", { name: "Goal" })).toBeNull();
			await user.click(screen.getByRole("radio", { name: "No plan" }));
			await user.click(button("Save changes"));
			await closed();
			expect(patches[0]?.map((each) => each.body)).toEqual([
				{ targetDate: null },
			]);
			expect(screen.queryByRole("dialog")).toBeNull();
			expect(screen.getByText("Diwali gifts saved.")).toBeVisible();
		});

		test("a locked Goal has none", () => {
			setup({ items: [{ ...passed, locked: true }] });
			expect(
				screen.queryByRole("button", { name: "Choose a new date" }),
			).toBeNull();
		});
	});
});

describe("moving money (BR-F06-24 to BR-F06-26, BR-F06-31, BR-F06-32)", () => {
	const VACATION = goalItem("vacation");
	const FUND = goalItem("emergencyFund");
	const SUMMARY = { savedMinor: 1500000, unallocatedAllTimeMinor: 8936300 };

	/** A page on a small server that moves the money it is sent. */
	function setup({
		docked = true,
		wide = true,
		items = [VACATION, FUND],
		unallocated = SUMMARY.unallocatedAllTimeMinor,
		undo = () => ok({ goals: [], deletedTransactions: 1, currency: "INR" }),
	}: {
		docked?: boolean;
		wide?: boolean;
		items?: GoalItem[];
		unallocated?: number;
		undo?: () => Response;
	} = {}) {
		media({ wide, docked });
		const first = listOf(items, { unallocatedAllTimeMinor: unallocated });
		let saved = first;
		const view = renderPage({ seed: first, answer: () => ok(saved) });
		/** Moves `minor` into a Goal, or out of it below 0. */
		const move = (goalId: string, minor: number, fromUnallocated = true) => {
			const { summary } = saved;
			saved = listOf(
				saved.items.map((goal) =>
					goal.id === goalId ?
						{
							...goal,
							progressMinor: goal.progressMinor + minor,
							remainingMinor: Math.max(0, goal.remainingMinor - minor),
						}
					:	goal,
				),
				{
					...summary,
					unallocatedAllTimeMinor:
						summary.unallocatedAllTimeMinor
						- (fromUnallocated ? minor : 0),
				},
			);
		};
		const row = (
			id: string,
			goalId: string,
			minor: number,
			createdAt: string,
		) => ({
			...moved(1, "2026-11-02", minor, goalId),
			id,
			createdAt,
		});
		type Sent = {
			id: string;
			goalId: string;
			amountMinor: number;
			createdAt: string;
		};
		const adds = route(network, "post", "/api/transactions", ({ body }) => {
			const { id, goalId, amountMinor, createdAt } = body as Sent;
			move(goalId, amountMinor);
			return ok(
				{ ...row(id, goalId, amountMinor, createdAt), currency: "INR" },
				201,
			);
		});
		const takes = items.map((goal) =>
			route(network, "post", `/api/goals/${goal.id}/take-out`, ({ body }) => {
				const { withdrawalId, amountMinor, createdAt } = body as Sent & {
					withdrawalId: string;
				};
				move(goal.id, -amountMinor);
				return ok(
					{
						goals: [],
						transactions: [
							row(withdrawalId, goal.id, -amountMinor, createdAt),
						],
						currency: "INR",
					},
					201,
				);
			}),
		);
		const shares = route(network, "post", "/api/goals/share", ({ body }) => {
			const { items: sent, createdAt } = body as Sent & { items: Sent[] };
			for (const { goalId, amountMinor } of sent) move(goalId, amountMinor);
			return ok(
				{
					goals: [],
					transactions: sent.map(({ id, goalId, amountMinor }) =>
						row(id, goalId, amountMinor, createdAt),
					),
					currency: "INR",
				},
				201,
			);
		});
		const undos = route(network, "post", "/api/goals/undo", () => {
			const answer = undo();
			if (answer.ok) saved = first;
			return answer;
		});
		return { ...view, adds, takes, shares, undos };
	}

	const panel = () => screen.getByRole("complementary", { name: "Goal" });
	const button = (name: string) => screen.getByRole("button", { name });
	const amount = () => screen.getByRole("textbox", { name: "Amount" });
	const closed = () =>
		waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: /money|savings/ }),
			).toBeNull(),
		);
	const isSelected = (name: string) =>
		rowOf(name).getAttribute("aria-selected") === "true";
	const ADDED = "Added ₹5,000.00 to Vacation.";
	const TOOK =
		"Took ₹2,000.00 out of Vacation. ₹2,000.00 is back in your unallocated savings.";
	const SHARED = "Added ₹10,000.00 to 2 Goals.";

	test("Add money: the notice is in the panel, the figures follow, and Undo takes it back", async () => {
		const { user, adds, undos } = setup();
		await user.click(rowOf("Vacation"));
		await user.click(button("Add money"));
		expect(
			screen.getByRole("dialog", { name: "Add money to Vacation" }),
		).toBeVisible();
		await user.click(button("Add ₹5,000.00"));
		await closed();
		expect(await within(panel()).findByText(ADDED)).toBeVisible();
		await waitFor(() =>
			expect(rowOf("Vacation")).toHaveTextContent("₹10,000.00"),
		);
		expect(screen.getByText("₹84,363.00")).toBeVisible();
		await user.click(button("Undo"));
		await waitFor(() => expect(screen.queryByText(ADDED)).toBeNull());
		const { id } = adds[0]?.body as { id: string };
		expect(undos[0]?.body).toEqual({
			transactions: [{ id, version: 1 }],
			goal: null,
		});
		await waitFor(() =>
			expect(rowOf("Vacation")).toHaveTextContent("₹5,000.00 of"),
		);
		expect(isSelected("Vacation")).toBe(true);
	});

	test.each(["Cancel", "Add ₹5,000.00"])(
		"with the dialog open and the focus on %s, A, T and E do nothing",
		async (name) => {
			const { user } = setup();
			await user.click(rowOf("Vacation"));
			await user.click(button("Add money"));
			act(() => button(name).focus());
			await user.keyboard("tea");
			expect(
				screen.getAllByRole("dialog").map((each) => each.textContent),
			).toEqual([expect.stringContaining("Add money to Vacation")]);
		},
	);

	test("Take money out, and the focus goes back to its button", async () => {
		const { user, takes } = setup();
		await user.click(rowOf("Vacation"));
		await user.click(button("Take money out"));
		await user.type(amount(), "2000");
		await user.click(button("Take out ₹2,000.00"));
		await closed();
		expect(await within(panel()).findByText(TOOK)).toBeVisible();
		expect(takes[0]).toHaveLength(1);
		await waitFor(() => expect(button("Take money out")).toHaveFocus());
	});

	test("taking the last of it: the button goes, and the focus finds the row", async () => {
		const { user } = setup();
		await user.click(rowOf("Vacation"));
		await user.click(button("Take money out"));
		await user.click(button("Take all of it"));
		await user.click(button("Take out ₹5,000.00"));
		await closed();
		await waitFor(() =>
			expect(
				screen.queryByRole("button", { name: "Take money out" }),
			).toBeNull(),
		);
		await waitFor(() => expect(rowOf("Vacation")).toHaveFocus());
	});

	// AC-F06-46
	test("Share it out with nothing selected: the notice is above the list, docked too", async () => {
		const { user, shares, undos } = setup();
		await user.click(button("Share it out"));
		await user.click(button("Add ₹10,000.00 to 2 Goals"));
		await closed();
		const notice = await screen.findByText(SHARED);
		expect(notice).toBeVisible();
		expect(panel()).not.toContainElement(notice);
		expect(screen.getByRole("heading", { name: "Your Goals" })).toBeVisible();
		await user.click(button("Undo"));
		await waitFor(() => expect(screen.queryByText(SHARED)).toBeNull());
		const { items } = shares[0]?.body as { items: { id: string }[] };
		expect(undos[0]?.body).toEqual({
			transactions: items.map(({ id }) => ({ id, version: 1 })),
			goal: null,
		});
	});

	test("Share it out leaves the selection as it was, and its notice out of the panel", async () => {
		const { user } = setup();
		await user.click(rowOf("Emergency fund"));
		await user.click(button("Share it out"));
		await user.click(button("Add ₹10,000.00 to 2 Goals"));
		await closed();
		expect(panel()).not.toContainElement(await screen.findByText(SHARED));
		expect(isSelected("Emergency fund")).toBe(true);
		expect(isSelected("Vacation")).toBe(false);
	});

	test("shared until none needs more: its button goes, and New Goal takes the focus", async () => {
		const nearly = goalItem("vacation", { money: { progressMinor: 2999900 } });
		const { user } = setup({ items: [nearly] });
		await user.click(button("Share it out"));
		const box = screen.getByRole("textbox", { name: "Amount for Vacation" });
		await user.clear(box);
		await user.type(box, "1");
		await user.click(button("Add ₹1.00 to 1 Goal"));
		await closed();
		await waitFor(() =>
			expect(
				screen.queryByRole("button", { name: "Share it out" }),
			).toBeNull(),
		);
		await waitFor(() => expect(button("New Goal")).toHaveFocus());
	});

	test("New Goal takes it also when a Goal's own dialog was open before", async () => {
		const nearly = goalItem("vacation", { money: { progressMinor: 2999900 } });
		const { user } = setup({ items: [nearly] });
		await user.click(rowOf("Vacation"));
		await user.click(button("Add money"));
		await user.click(button("Cancel"));
		await closed();
		await user.click(button("Share it out"));
		const box = screen.getByRole("textbox", { name: "Amount for Vacation" });
		await user.clear(box);
		await user.type(box, "1");
		await user.click(button("Add ₹1.00 to 1 Goal"));
		await closed();
		await waitFor(() => expect(button("New Goal")).toHaveFocus());
	});

	test.each([
		["nothing unallocated", 0, [VACATION], true],
		["more set aside than saved", -1, [VACATION], false],
		[
			"every Goal has its target",
			8936300,
			[goalItem("vacation", { money: { progressMinor: 3000000 } })],
			false,
		],
		[
			"every Goal is locked",
			8936300,
			[goalItem("vacation", { item: { locked: true } })],
			false,
		],
		["only an ended Goal", 8936300, [completed], false],
	])(
		"with %s, Share it out is offered: %#",
		(_name, unallocated, items, shown) => {
			setup({ items, unallocated });
			expect(
				screen.queryByRole("button", { name: "Share it out" }) !== null,
			).toBe(shown);
			expect(
				screen.queryByText("More is set aside in Goals than you've saved.")
					!== null,
			).toBe(unallocated < 0);
		},
	);

	test("A and T open them for the selected Goal, and rest while one is open", async () => {
		const { user } = setup();
		await user.keyboard("a");
		expect(screen.queryByRole("dialog")).toBeNull();
		await user.click(rowOf("Vacation"));
		await user.keyboard("a");
		expect(
			await screen.findByRole("dialog", { name: "Add money to Vacation" }),
		).toBeVisible();
		await user.keyboard("{Escape}");
		await closed();
		await user.keyboard("t");
		expect(
			await screen.findByRole("dialog", {
				name: "Take money out of Vacation",
			}),
		).toBeVisible();
		await user.click(
			screen.getByRole("radio", { name: "Back to my unallocated savings" }),
		);
		await user.keyboard("a");
		expect(screen.getAllByRole("dialog")).toHaveLength(1);
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"Take money out of Vacation",
		);
	});

	test("on a phone, from the sheet: the dialog closes and the sheet has the notice", async () => {
		const { user } = setup({ wide: false, docked: false });
		await user.click(rowOf("Vacation"));
		const sheet = await screen.findByRole("dialog", { name: "Goal" });
		await user.click(within(sheet).getByRole("button", { name: "Add money" }));
		await user.click(
			await screen.findByRole("button", { name: "Add ₹5,000.00" }),
		);
		await closed();
		expect(
			await within(screen.getByRole("dialog", { name: "Goal" })).findByText(
				ADDED,
			),
		).toBeVisible();
	});

	test("a row that changed since can't be undone, and the notice says so", async () => {
		const { user } = setup({
			undo: () =>
				refuse(409, "version_conflict", { details: { current: {} } }),
		});
		await user.click(rowOf("Vacation"));
		await user.click(button("Add money"));
		await user.click(button("Add ₹5,000.00"));
		await closed();
		await user.click(await screen.findByRole("button", { name: "Undo" }));
		expect(
			await screen.findByText(
				"This was changed on another device, so it can't be undone.",
			),
		).toBeVisible();
		expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
	});

	test("reaching the target says so", async () => {
		const { user } = setup();
		await user.click(rowOf("Vacation"));
		await user.click(button("Add money"));
		await user.click(await screen.findByRole("radio", { name: /finishes it/ }));
		await user.click(button("Add ₹25,000.00"));
		await closed();
		expect(
			await screen.findByText(
				"Added ₹25,000.00 to Vacation. It has reached its target.",
			),
		).toBeVisible();
	});
});

describe("Complete, Archive, Reopen, Delete and the limit (BR-F06-28, BR-F06-30, BR-F06-31)", () => {
	const VACATION = goalItem("vacation");
	const FUND = goalItem("emergencyFund");
	const make = (n: number, name: string, item: Partial<GoalItem> = {}) =>
		goalItem("vacation", {
			item: { id: `0192f1a0-0000-7000-8001-0000000000e${n}`, name, ...item },
		});
	const LAPTOP = make(1, "New laptop", { lastAddedOn: "2026-10-20" });
	const SCOOTER = goalItem("vacation", {
		record: { id: "0192f1a0-0000-7000-8001-0000000000e2", name: "Scooter" },
		money: { progressMinor: 3000000 },
	});
	type Sent = {
		state: GoalItem["state"];
		changedAt: string;
		money?: { withdrawalId: string; amountMinor: number };
	};

	/** A page on a small server that ends, reopens and deletes Goals, with a limit of 3. */
	function setup({
		items = [VACATION, FUND],
		docked = true,
		limit = 3,
		patch,
	}: {
		items?: GoalItem[];
		docked?: boolean;
		limit?: number | null;
		/** What a state change answers in place of being done, by its number. */
		patch?: (index: number) => Response | null;
	} = {}) {
		media({ wide: true, docked });
		let saved = items;
		const list = () =>
			listOf(saved, {
				activeCount: saved.filter((goal) => goal.state === "active").length,
				limit,
			});
		const view = renderPage({ seed: list(), answer: () => ok(list()) });
		route(network, "get", "/api/transactions/summary", () =>
			ok({ toGoalsMinor: 700000, currency: "INR" }),
		);
		const patches = items.map((item) =>
			route(network, "patch", `/api/goals/${item.id}`, ({ body }, index) => {
				const refused = patch?.(index);
				if (refused) return refused;
				const { state, changedAt, money } = body as Sent;
				const was = saved.find((goal) => goal.id === item.id)!;
				const goal: GoalItem = {
					...was,
					state,
					completedAt: state === "completed" ? changedAt : null,
					completedMinor: state === "completed" ? was.progressMinor : null,
					archivedAt: state === "archived" ? changedAt : null,
					progressMinor: money ? 0 : was.progressMinor,
					version: was.version + 1,
				};
				saved = saved.map((each) => (each.id === item.id ? goal : each));
				const rows =
					money ?
						[
							{
								...moved(
									9,
									"2026-11-02",
									-money.amountMinor,
									item.id,
								),
								id: money.withdrawalId,
							},
						]
					:	[];
				return ok({ goal, transactions: rows, currency: "INR" });
			}),
		);
		const deletes = items.map((item) =>
			route(network, "delete", `/api/goals/${item.id}`, () => {
				saved = saved.filter((goal) => goal.id !== item.id);
				return ok({ deletedTransactions: item.transactionCount });
			}),
		);
		const posts = route(network, "post", "/api/goals", ({ body }) => {
			if (limit !== null && list().summary.activeCount >= limit)
				return refuse(403, "premium_required", {
					message: "Free includes.",
				});
			const { id, name } = body as GoalItem;
			const goal = make(9, name, { id, version: 1 });
			saved = [...saved, goal];
			return ok({ goal, transactions: [], currency: "INR" }, 201);
		});
		const undos = route(network, "post", "/api/goals/undo", () => {
			saved = items;
			return ok({ goals: [], deletedTransactions: 0, currency: "INR" });
		});
		return {
			...view,
			patches,
			deletes,
			posts,
			undos,
			/** Another device adds a Goal; this page has not read it yet. */
			elsewhere: (goal: GoalItem) => {
				saved = [...saved, goal];
			},
		};
	}
	type User = ReturnType<typeof setup>["user"];

	const panel = () => screen.getByRole("complementary", { name: "Goal" });
	const button = (name: string | RegExp) => screen.getByRole("button", { name });
	const popover = () =>
		screen.queryByRole("dialog", { name: "Free includes 3 active Goals" });
	const noDialog = () =>
		waitFor(() => {
			expect(screen.queryByRole("dialog")).toBeNull();
			expect(screen.queryByRole("alertdialog")).toBeNull();
		});
	const isSelected = (name: string) =>
		rowOf(name).getAttribute("aria-selected") === "true";
	const inPanel = async (user: User, name: string, press: string) => {
		await user.click(rowOf(name));
		await user.click(within(panel()).getByRole("button", { name: press }));
	};
	const ARCHIVED =
		"Vacation archived. ₹5,000.00 is back in your unallocated savings.";

	test("Archive: its group opens, it stays selected with the notice, and Undo puts it back", async () => {
		const { user, undos } = setup();
		await inPanel(user, "Vacation", "Archive");
		await user.click(button("Archive and return ₹5,000.00"));
		await noDialog();
		expect(within(panel()).getByText(ARCHIVED)).toBeVisible();
		expect(rowNames("Archived")).toEqual(["Vacation"]);
		expect(isSelected("Vacation")).toBe(true);
		expect(
			within(panel()).getByRole("heading", { name: "Archived Goal" }),
		).toBeVisible();
		expect(screen.getByText("1 of 3 active")).toBeVisible();
		await waitFor(() => expect(rowOf("Vacation")).toHaveFocus());
		await user.click(button("Undo"));
		await waitFor(() => expect(screen.queryByText(ARCHIVED)).toBeNull());
		expect(undos).toHaveLength(1);
		expect(rowNames("Active")).toEqual(["Vacation", "Emergency fund"]);
	});

	test("the notice is scrolled to in the panel, once", async () => {
		const scrolled = vi.fn();
		Element.prototype.scrollIntoView = scrolled;
		try {
			const { user } = setup();
			await inPanel(user, "Vacation", "Archive");
			scrolled.mockClear();
			await user.click(button("Archive and return ₹5,000.00"));
			await noDialog();
			await within(panel()).findByText(ARCHIVED);
			const toNotice = () =>
				scrolled.mock.contexts.filter((each) =>
					(each as Element).textContent?.startsWith(ARCHIVED),
				).length;
			expect(toNotice()).toBe(1);
			expect(scrolled).toHaveBeenCalledWith({ block: "nearest" });
		} finally {
			// @ts-expect-error jsdom has none.
			delete Element.prototype.scrollIntoView;
		}
	});

	test("Complete, from the row: no row is selected by it, docked it is after", async () => {
		const { user, patches } = setup({ items: [SCOOTER, FUND] });
		await user.click(
			within(rowOf("Scooter")).getByRole("button", {
				name: /Mark as completed/,
			}),
		);
		expect(isSelected("Scooter")).toBe(false);
		expect(
			screen.getByRole("dialog", { name: "Scooter reached its target" }),
		).toBeVisible();
		await user.click(
			within(screen.getByRole("dialog")).getByRole("button", {
				name: "Mark as completed",
			}),
		);
		await noDialog();
		expect(patches[0]?.[0]?.body).toMatchObject({ state: "completed" });
		expect(rowNames("Completed")).toEqual(["Scooter"]);
		expect(within(panel()).getByText("Scooter completed.")).toBeVisible();
		expect(isSelected("Scooter")).toBe(true);
	});

	test("below 1180 px with nothing selected, no drawer opens after it", async () => {
		const { user } = setup({ items: [SCOOTER, FUND], docked: false });
		await user.click(
			within(rowOf("Scooter")).getByRole("button", {
				name: /Mark as completed/,
			}),
		);
		await user.click(
			within(screen.getByRole("dialog")).getByRole("button", {
				name: "Mark as completed",
			}),
		);
		await noDialog();
		expect(screen.getByText("Scooter completed.")).toBeVisible();
		expect(isSelected("Scooter")).toBe(false);
	});

	// AC-F06-35
	test("a locked Goal archived: the notice has Dismiss and no Undo", async () => {
		const many = [
			{ ...VACATION, locked: true },
			FUND,
			LAPTOP,
			make(3, "Camera"),
		];
		const { user } = setup({ items: many });
		await inPanel(user, "Vacation", "Archive");
		await user.click(button("Archive and return ₹5,000.00"));
		await noDialog();
		expect(within(panel()).getByText(ARCHIVED)).toBeVisible();
		expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
		await user.click(button("Dismiss"));
		expect(screen.queryByText(ARCHIVED)).toBeNull();
	});

	describe("Delete", () => {
		const DELETED = "Vacation deleted with its 3 Transactions.";
		const confirm = "Delete Goal and 3 Transactions";

		test("the Goal goes, the panel shows the overview, and the notice has no Undo", async () => {
			const { user, deletes } = setup();
			await inPanel(user, "Vacation", "Delete");
			await user.click(button(confirm));
			await noDialog();
			expect(deletes[0]).toHaveLength(1);
			expect(screen.getByText(DELETED)).toBeVisible();
			expect(within(panel()).queryByText(DELETED)).toBeNull();
			expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
			expect(rowNames("Active")).toEqual(["Emergency fund"]);
			expect(
				screen.getByRole("heading", { name: "Your Goals" }),
			).toBeVisible();
			await waitFor(() => expect(document.body).not.toHaveFocus());
		});

		test("the selection goes also when the page can't read again", async () => {
			let isDown = false;
			const { user, queryClient } = setup();
			route(network, "get", "/api/goals", () => {
				isDown = true;
				return refuse(500, "internal");
			});
			await inPanel(user, "Vacation", "Delete");
			await user.click(button(confirm));
			await noDialog();
			expect(isDown).toBe(true);
			expect(queryClient.isMutating()).toBe(0);
			expect(isSelected("Vacation")).toBe(false);
			expect(
				screen.getByRole("heading", { name: "Your Goals" }),
			).toBeVisible();
		});

		test("the last one: the empty page, with the notice, and New Goal has the focus", async () => {
			const { user } = setup({ items: [VACATION] });
			await inPanel(user, "Vacation", "Delete");
			await user.click(button(confirm));
			await noDialog();
			expect(screen.getByText(DELETED)).toBeVisible();
			expect(screen.queryByRole("grid")).toBeNull();
			await waitFor(() => expect(button("New Goal")).toHaveFocus());
		});

		test("the Delete key opens it for the selected Goal, and rests while it is open", async () => {
			const { user, deletes } = setup();
			await user.keyboard("{Delete}");
			expect(screen.queryByRole("alertdialog")).toBeNull();
			await user.click(rowOf("Vacation"));
			await user.keyboard("{Delete}");
			expect(
				screen.getByRole("alertdialog", { name: "Delete Vacation?" }),
			).toBeVisible();
			await user.keyboard("{Delete}{Backspace}");
			expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
			expect(deletes[0]).toHaveLength(0);
			await user.keyboard("{Escape}");
			await noDialog();
			expect(isSelected("Vacation")).toBe(true);
			await waitFor(() => expect(rowOf("Vacation")).toHaveFocus());
		});

		test("no other key opens a dialog in its place", async () => {
			const { user } = setup();
			await user.click(rowOf("Vacation"));
			await user.keyboard("{Delete}");
			await screen.findByRole("alertdialog");
			await user.keyboard("ate");
			expect(screen.getByRole("alertdialog")).toBeVisible();
			expect(screen.queryByRole("dialog")).toBeNull();
		});

		test("archive it instead: Archive takes its place, on the same Goal", async () => {
			const { user, deletes } = setup();
			await inPanel(user, "Vacation", "Delete");
			await user.click(button("archive it instead"));
			expect(
				await screen.findByRole("dialog", { name: "Archive Vacation?" }),
			).toBeVisible();
			await waitFor(() =>
				expect(screen.queryByRole("alertdialog")).toBeNull(),
			);
			expect(deletes[0]).toHaveLength(0);
		});

		test("it is listed under Goals", async () => {
			const { user } = setup();
			await user.click(rowOf("Vacation"));
			const keys = [...getHotkeyManager().registrations.state.values()]
				.filter(({ options }) => options.enabled !== false)
				.map(({ options }) => options.meta);
			expect(keys).toContainEqual({
				name: "Delete the selected Goal",
				group: "Goals",
			});
		});
	});

	describe("Reopen", () => {
		const DONE = make(4, "Road bike", {
			state: "archived",
			archivedAt: "2026-06-15T06:00:00.000Z",
			progressMinor: 1000000,
		});
		const start = async (
			options: NonNullable<Parameters<typeof setup>[0]> = {},
		) => {
			const view = setup({ items: [VACATION, FUND, DONE], ...options });
			await view.user.click(button(/^Archived · /));
			await view.user.click(rowOf("Road bike"));
			return view;
		};
		const reopen = () => within(panel()).getByRole("button", { name: /Reopen/ });

		test("it is active again at once, with its notice and Undo", async () => {
			const { user, patches, undos } = await start();
			await user.click(reopen());
			expect(
				await within(panel()).findByText("Road bike reopened."),
			).toBeVisible();
			expect(patches[2]?.[0]?.body).toEqual({
				state: "active",
				changedAt: expect.any(String) as string,
			});
			expect(patches[2]?.[0]?.headers.get("if-match")).toBe(
				`"${DONE.version}"`,
			);
			expect(rowNames("Active")).toContain("Road bike");
			expect(isSelected("Road bike")).toBe(true);
			await waitFor(() => expect(rowOf("Road bike")).toHaveFocus());
			await user.click(button("Undo"));
			await waitFor(() => expect(undos).toHaveLength(1));
			expect(undos[0]?.body).toMatchObject({
				goal: {
					previous: { state: "archived", archivedAt: DONE.archivedAt },
				},
			});
		});

		test("at the limit it opens the popover that names it, and sends nothing", async () => {
			const { user, patches } = await start({
				items: [VACATION, FUND, LAPTOP, DONE],
			});
			await user.click(reopen());
			expect(popover()).toHaveTextContent(
				"To reopen Road bike, make room first:",
			);
			expect(patches[3]).toHaveLength(0);
			await user.keyboard("{Escape}");
			await noDialog();
			await waitFor(() => expect(reopen()).toHaveFocus());
		});

		test("completing one leaves Archived open", async () => {
			const { user } = await start({ items: [SCOOTER, DONE] });
			await user.click(button("Mark as completed"));
			await user.click(
				within(screen.getByRole("dialog")).getByRole("button", {
					name: "Mark as completed",
				}),
			);
			await noDialog();
			for (const name of [/^Completed · /, /^Archived · /]) {
				expect(button(name)).toHaveAttribute("aria-expanded", "true");
				expect(button(name)).toHaveAccessibleName(/Newest first/);
			}
		});

		test("the popover opens at New Goal when nothing has the focus", async () => {
			const { user, elsewhere } = await start();
			elsewhere(LAPTOP);
			let answer: (response: Response) => void = () => {};
			const sent = route(
				network,
				"patch",
				`/api/goals/${DONE.id}`,
				() => new Promise<Response>((resolve) => (answer = resolve)),
			);
			await user.click(reopen());
			await waitFor(() => expect(sent).toHaveLength(1));
			act(() => (document.activeElement as HTMLElement).blur());
			expect(document.body).toHaveFocus();
			const newGoal = vi.spyOn(button("New Goal"), "getBoundingClientRect");
			answer(refuse(403, "premium_required", { message: "Free." }));
			await waitFor(() => expect(popover()).not.toBeNull());
			expect(newGoal).toHaveBeenCalled();
		});

		test("the server finds no place: the page reads again, then the popover", async () => {
			const { user, elsewhere, reads } = await start({
				patch: () => refuse(403, "premium_required", { message: "Free." }),
			});
			elsewhere(LAPTOP);
			await user.click(reopen());
			await waitFor(() => expect(popover()).not.toBeNull());
			expect(reads).toHaveLength(1);
			expect(popover()).toHaveTextContent("New laptop");
			expect(popover()).toHaveTextContent(
				"To reopen Road bike, make room first:",
			);
		});

		test("offline, or refused: the notice in the panel says why", async () => {
			const { user, patches } = await start({
				patch: () => refuse(500, "internal"),
			});
			await user.click(reopen());
			expect(
				await within(panel()).findByText(
					"The Goal could not be saved. Check your connection and try again.",
				),
			).toBeVisible();
			expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
			goOffline();
			await user.click(reopen());
			expect(
				within(panel()).getByText("You are offline. Connect to save."),
			).toBeVisible();
			expect(patches[2]).toHaveLength(1);
		});

		test("a 422 reads the server's message there", async () => {
			const { user } = await start({
				patch: () =>
					refuse(422, "validation_failed", {
						fields: {
							changedAt: "The change time can't be in the future.",
						},
					}),
			});
			await user.click(reopen());
			expect(
				await within(panel()).findByText(
					"The change time can't be in the future.",
				),
			).toBeVisible();
		});

		test("signed out meanwhile: the app takes over, and no notice shows", async () => {
			const { user, patches } = await start({
				patch: () => refuse(401, "unauthenticated"),
			});
			await user.click(reopen());
			await waitFor(() => expect(patches[2]).toHaveLength(1));
			await waitFor(() =>
				expect(reopen()).not.toHaveAttribute("data-pending"),
			);
			expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
		});

		test("right after an Archive, with its notice still there: the row has the focus", async () => {
			const { user } = setup();
			await inPanel(user, "Vacation", "Archive");
			await user.click(button("Archive and return ₹5,000.00"));
			await noDialog();
			await focusSettled();
			await user.click(reopen());
			expect(
				await within(panel()).findByText("Vacation reopened."),
			).toBeVisible();
			await waitFor(() => expect(rowOf("Vacation")).toHaveFocus());
		});

		test("the page's keys rest under the conflict view", async () => {
			const { user } = await start({
				patch: () =>
					refuse(409, "version_conflict", {
						details: { current: { ...DONE, version: 9 } },
					}),
			});
			await user.click(reopen());
			await screen.findByRole("button", { name: "Keep theirs" });
			await user.keyboard("t{Delete}");
			expect(screen.getAllByRole("dialog")).toHaveLength(1);
			expect(screen.queryByRole("alertdialog")).toBeNull();
		});

		test("a change meanwhile asks, and Keep mine reopens it as it is now", async () => {
			const current = { ...DONE, name: "Bike", version: 9 };
			const { user, patches } = await start({
				patch: (index) =>
					index === 0 ?
						refuse(409, "version_conflict", { details: { current } })
					:	null,
			});
			await user.click(reopen());
			const view = await screen.findByRole("dialog", {
				name: "This Goal changed on another device",
			});
			expect(
				within(view).getByRole("row", { name: /^State/ }),
			).toHaveTextContent("ActiveArchived");
			await user.click(button("Keep mine"));
			await noDialog();
			expect(patches[2]?.[1]?.headers.get("if-match")).toBe('"9"');
			expect(rowNames("Active")).toContain("Road bike");
		});

		test("while it is on its way, Reopen and then Keep mine wait", async () => {
			const answers: ((answer: Response) => void)[] = [];
			const { user, patches } = await start();
			const sent: unknown[] = [];
			route(network, "patch", `/api/goals/${DONE.id}`, ({ body }) => {
				sent.push(body);
				return new Promise<Response>((resolve) => answers.push(resolve));
			});
			await user.click(reopen());
			await waitFor(() =>
				expect(reopen()).toHaveAttribute("data-pending", "true"),
			);
			await waitFor(() => expect(answers).toHaveLength(1));
			answers[0]!(
				refuse(409, "version_conflict", {
					details: { current: { ...DONE, version: 9 } },
				}),
			);
			await user.click(
				await screen.findByRole("button", { name: "Keep mine" }),
			);
			const keep = () => button(/Keep mine/);
			await waitFor(() =>
				expect(keep()).toHaveAttribute("data-pending", "true"),
			);
			await user.click(keep());
			await waitFor(() => expect(answers).toHaveLength(2));
			answers[1]!(refuse(500, "internal"));
			await noDialog();
			expect(sent).toHaveLength(2);
			expect(patches[2]).toHaveLength(0);
		});

		test("Keep theirs, and closing the view, send nothing more", async () => {
			const { user, patches } = await start({
				patch: () =>
					refuse(409, "version_conflict", {
						details: { current: { ...DONE, version: 9 } },
					}),
			});
			await user.click(reopen());
			await screen.findByRole("button", { name: "Keep theirs" });
			await user.keyboard("{Escape}");
			await noDialog();
			await user.click(reopen());
			await user.click(
				await screen.findByRole("button", { name: "Keep theirs" }),
			);
			await noDialog();
			expect(patches[2]).toHaveLength(2);
			expect(screen.queryByText("Road bike reopened.")).toBeNull();
		});
	});

	describe("at the limit", () => {
		const FULL = [VACATION, FUND, LAPTOP];

		test("New Goal opens the popover, and Escape gives the focus back", async () => {
			const { user } = setup({ items: FULL });
			await user.click(button("New Goal"));
			expect(popover()).toHaveTextContent(
				"Complete or archive one to make room:",
			);
			expect(screen.queryByRole("dialog", { name: "New Goal" })).toBeNull();
			// The page behind it rests.
			await user.keyboard("{Escape}");
			await noDialog();
			await waitFor(() => expect(button("New Goal")).toHaveFocus());
		});

		test("after it, Edit opens with the focus in the form, which stays there", async () => {
			const { user } = setup({ items: FULL });
			await user.click(rowOf("Vacation"));
			await user.click(button("New Goal"));
			await user.keyboard("{Escape}");
			await noDialog();
			const back = vi.spyOn(button("New Goal"), "focus");
			await user.click(within(panel()).getByRole("button", { name: "Edit" }));
			await screen.findByRole("dialog", { name: /^Edit/ });
			await focusSettled();
			await focusSettled();
			expect(back).not.toHaveBeenCalled();
		});

		test("the page's keys and arrows rest under it", async () => {
			const { user } = setup({ items: FULL });
			await user.click(rowOf("Vacation"));
			await user.click(button("New Goal"));
			await user.keyboard("a{ArrowDown}{Delete}");
			expect(popover()).not.toBeNull();
			expect(isSelected("Vacation")).toBe(true);
			expect(screen.queryByRole("alertdialog")).toBeNull();
			expect(screen.getAllByRole("dialog")).toHaveLength(1);
		});

		test("Premium has no limit: the form opens", async () => {
			const { user } = setup({ items: FULL, limit: null });
			await user.click(button("New Goal"));
			expect(
				await screen.findByRole("dialog", { name: "New Goal" }),
			).toBeVisible();
		});

		test("its Archive opens that dialog alone, and room is made", async () => {
			const { user } = setup({ items: FULL });
			await user.click(button("New Goal"));
			await user.click(button("Archive Vacation"));
			expect(popover()).toBeNull();
			await user.click(button("Archive and return ₹5,000.00"));
			await noDialog();
			expect(within(panel()).getByText(ARCHIVED)).toBeVisible();
			expect(button("Undo")).toBeVisible();
			await user.click(button("New Goal"));
			expect(
				await screen.findByRole("dialog", { name: "New Goal" }),
			).toBeVisible();
		});

		test("its Complete opens Complete", async () => {
			const { user } = setup({ items: [VACATION, FUND, SCOOTER] });
			await user.click(button("New Goal"));
			await user.click(button("Complete Scooter"));
			expect(
				screen.getByRole("dialog", { name: "Scooter reached its target" }),
			).toBeVisible();
			await user.click(button("Not now"));
			await noDialog();
			await waitFor(() => expect(rowOf("Scooter")).toHaveFocus());
		});

		// AC-F06-49
		test("found full only by the server: the form stays under it, and saves once there is room", async () => {
			const { user, elsewhere, posts } = setup();
			elsewhere(LAPTOP);
			await user.click(button("New Goal"));
			await user.type(
				await screen.findByRole("textbox", {
					name: "What are you saving for?",
				}),
				"Car",
			);
			await user.type(
				screen.getByRole("textbox", { name: "Target" }),
				"80000",
			);
			await user.click(button("Create Goal"));
			await waitFor(() => expect(popover()).not.toBeNull());
			expect(popover()).toHaveTextContent("New laptop");
			await user.click(button("Archive Vacation"));
			await user.click(
				await screen.findByRole("button", {
					name: "Archive and return ₹5,000.00",
				}),
			);
			await waitFor(() =>
				expect(
					screen.queryByRole("dialog", { name: "Archive Vacation?" }),
				).toBeNull(),
			);
			expect(
				screen.getByRole("textbox", { name: "What are you saving for?" }),
			).toHaveValue("Car");
			await waitFor(() => expect(button("Create Goal")).toHaveFocus());
			await user.click(button("Create Goal"));
			await noDialog();
			expect(posts).toHaveLength(2);
			expect((posts[1]?.body as GoalItem).id).toBe(
				(posts[0]?.body as GoalItem).id,
			);
			expect(screen.getByText("Car created.")).toBeVisible();
			expect(rowNames("Active")).toContain("Car");
		});

		test("closed without making room, the form is as it was", async () => {
			const { user, elsewhere } = setup();
			elsewhere(LAPTOP);
			await user.click(button("New Goal"));
			await user.type(
				await screen.findByRole("textbox", {
					name: "What are you saving for?",
				}),
				"Car",
			);
			await user.type(
				screen.getByRole("textbox", { name: "Target" }),
				"80000",
			);
			await user.click(button("Create Goal"));
			await waitFor(() => expect(popover()).not.toBeNull());
			await user.keyboard("{Escape}");
			await waitFor(() => expect(popover()).toBeNull());
			expect(screen.getByRole("dialog", { name: "New Goal" })).toBeVisible();
			expect(
				screen.getByRole("textbox", { name: "What are you saving for?" }),
			).toHaveValue("Car");
		});
	});
});

describe("locks after Premium ends (BR-F06-12 to BR-F06-15, BR-F06-40)", () => {
	const make = (n: number, name: string, item: Partial<GoalItem> = {}) =>
		goalItem("vacation", {
			item: {
				id: `0192f1a0-0000-7000-8001-0000000000d${n}`,
				name,
				createdAt: `2026-0${n}-05T06:00:00.000Z`,
				...item,
			},
		});
	const FIVE = [
		make(1, "Emergency fund"),
		make(2, "Vacation"),
		make(3, "New laptop"),
		make(4, "Baby fund"),
		make(5, "Scooter"),
	];
	const ASKS =
		"Premium ended, so 2 Goals are locked. Choose which 3 stay editable.";
	const CHOSEN = "2 Goals are locked.";
	const TITLE = "Choose 3 Goals to keep editable";

	/** A page on a small server that locks as the real one does, with a limit of 3. */
	function setup({
		items = FIVE,
		docked = true,
		search = "",
		seeded = true,
		chosen = false,
	}: {
		items?: GoalItem[];
		docked?: boolean;
		search?: string;
		seeded?: boolean;
		/** A choice was made before. */
		chosen?: boolean;
	} = {}) {
		media({ wide: true, docked });
		let saved = items;
		let hasChosen = chosen;
		const locks = () => lockedGoalIds(saved, 3);
		const list = () => {
			const locked = locks();
			return listOf(
				saved.map((goal) => ({ ...goal, locked: locked.has(goal.id) })),
				{
					activeCount: saved.filter((goal) => goal.state === "active")
						.length,
					limit: 3,
					lockedCount: locked.size,
					needsChoice: locked.size > 0 && !hasChosen,
				},
			);
		};
		const view = renderPage({
			...(seeded ? { seed: list() } : {}),
			answer: () => ok(list()),
			search,
		});
		const choices = route(network, "put", "/api/goals/editable", ({ body }) => {
			const { goalIds } = body as { goalIds: string[] };
			hasChosen = true;
			saved = saved.map((goal) => ({
				...goal,
				keepEditable: goalIds.includes(goal.id),
			}));
			return ok(list());
		});
		for (const item of items)
			route(network, "patch", `/api/goals/${item.id}`, ({ body }) => {
				const goal: GoalItem = {
					...saved.find((each) => each.id === item.id)!,
					...(body as Partial<GoalItem>),
					progressMinor: 0,
				};
				saved = saved.map((each) => (each.id === item.id ? goal : each));
				return ok({ goal, transactions: [], currency: "INR" });
			});
		return { ...view, choices };
	}
	const panel = () => screen.getByRole("complementary", { name: "Goal" });
	const button = (name: string | RegExp) => screen.getByRole("button", { name });
	const dialog = () => screen.queryByRole("dialog", { name: TITLE });
	const noDialog = () =>
		waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	const toggle = (user: ReturnType<typeof setup>["user"], name: string) =>
		user.click(screen.getByRole("checkbox", { name: new RegExp(`^${name} `) }));
	const lockedRows = () =>
		FIVE.map(({ name }) => name).filter((name) =>
			within(rowOf(name)).queryByText("Locked"),
		);

	// AC-F06-38
	test("the banner shows once, over the summary, and the newest two Goals are locked", () => {
		setup();
		expect(screen.getAllByText(ASKS)).toHaveLength(1);
		expect(
			screen
				.getByText(ASKS)
				.compareDocumentPosition(screen.getByText("Saved in Goals"))
				& Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
		expect(lockedRows()).toEqual(["Baby fund", "Scooter"]);
		expect(screen.getByText("5 of 3 active")).toBeVisible();
	});

	test("nothing locked: no banner and no notice", () => {
		setup({ items: FIVE.slice(0, 3), chosen: true });
		expect(screen.queryByText(/(is|are) locked\./)).toBeNull();
		// The badge alone: React Aria's announcement of another test's row may still be there.
		expect(screen.queryByText("Locked")).toBeNull();
		expect(screen.queryByRole("button", { name: "Change" })).toBeNull();
	});

	// AC-F06-51
	test("Choose, save: the locks move, the notice with Change stays and has the focus, and no Undo shows", async () => {
		const { user, choices, queryClient } = setup();
		const me = { user: { id: "u" } };
		let reads = 0;
		queryClient.setQueryDefaults([QUERY_ROOTS.me], {
			queryFn: () => {
				reads += 1;
				return me;
			},
		});
		await queryClient.prefetchQuery({ queryKey: [QUERY_ROOTS.me] });
		await user.click(button("Choose"));
		expect(dialog()).toBeVisible();
		await toggle(user, "Vacation");
		await toggle(user, "Scooter");
		await user.click(button("Save choice"));
		await noDialog();
		expect(choices.map(({ body }) => body)).toEqual([
			{ goalIds: [FIVE[0]!.id, FIVE[2]!.id, FIVE[4]!.id] },
		]);
		expect(lockedRows()).toEqual(["Vacation", "Baby fund"]);
		expect(screen.queryByText(ASKS)).toBeNull();
		expect(screen.getByText(CHOSEN)).toBeVisible();
		expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
		await waitFor(() => expect(button("Change")).toHaveFocus());
		expect(reads).toBe(1);
		expect(queryClient.getQueryState([QUERY_ROOTS.me])?.isInvalidated).toBe(
			true,
		);
	});

	test("Change opens it again with the choice as it is", async () => {
		const { user } = setup({
			items: FIVE.map((goal, n) => ({ ...goal, keepEditable: n > 1 })),
			chosen: true,
		});
		expect(lockedRows()).toEqual(["Emergency fund", "Vacation"]);
		await user.click(button("Change"));
		expect(
			screen
				.getAllByRole("checkbox", { checked: true })
				.map((each) => (each as HTMLInputElement).value),
		).toEqual(FIVE.slice(2).map(({ id }) => id));
		await user.click(button("Not now"));
		await noDialog();
		expect(screen.getByText(CHOSEN)).toBeVisible();
		await waitFor(() => expect(button("Change")).toHaveFocus());
	});

	test("Choose Goals in a locked Goal's panel: chosen, it can be edited, and the focus stays on its plan", async () => {
		const { user } = setup();
		await user.click(rowOf("Scooter"));
		expect(within(panel()).queryByRole("button", { name: "Edit" })).toBeNull();
		await user.click(
			within(panel()).getByRole("button", { name: "Choose Goals" }),
		);
		await toggle(user, "New laptop");
		await toggle(user, "Scooter");
		await user.click(button("Save choice"));
		await noDialog();
		expect(within(panel()).getByRole("button", { name: "Edit" })).toBeVisible();
		expect(
			within(panel()).queryByRole("button", { name: "Choose Goals" }),
		).toBeNull();
		await waitFor(() =>
			expect(button("Change the date or target")).toHaveFocus(),
		);
	});

	test("a locked Goal that reached its target has no plan once chosen: its row takes the focus", async () => {
		const { user } = setup({
			items: [
				...FIVE.slice(0, 4),
				goalItem("vacation", {
					record: {
						id: FIVE[4]!.id,
						name: "Scooter",
						createdAt: FIVE[4]!.createdAt,
					},
					money: { progressMinor: 3000000 },
				}),
			],
		});
		await user.click(rowOf("Scooter"));
		await user.click(button("Choose Goals"));
		await toggle(user, "New laptop");
		await toggle(user, "Scooter");
		await user.click(button("Save choice"));
		await noDialog();
		expect(
			within(panel()).getByRole("button", { name: "Mark as completed" }),
		).toBeVisible();
		await waitFor(() => expect(rowOf("Scooter")).toHaveFocus());
	});

	test("the page's keys do nothing under it", async () => {
		const { user } = setup();
		await user.click(rowOf("Vacation"));
		await user.click(button("Choose"));
		await user.keyboard("eat{Delete}");
		expect(screen.getAllByRole("dialog")).toEqual([dialog()]);
		expect(screen.queryByRole("alertdialog")).toBeNull();
	});

	test("A, T and E do nothing on a locked Goal; Archive and Delete are left", async () => {
		const { user } = setup();
		await user.click(rowOf("Scooter"));
		await user.keyboard("ate");
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(
			within(panel())
				.getAllByRole("button")
				.map((each) => each.textContent)
				.slice(-2),
		).toEqual(["Archive", "Delete"]);
	});

	// AC-F06-37
	test("archiving locked Goals: the count follows, and with the last one the banner goes", async () => {
		const { user } = setup();
		const archive = async (name: string) => {
			await user.click(rowOf(name));
			await user.click(
				within(panel()).getByRole("button", { name: "Archive" }),
			);
			await user.click(button(/^Archive and return/));
			await noDialog();
		};
		await archive("Scooter");
		expect(
			screen.getByText(
				"Premium ended, so 1 Goal is locked. Choose which 3 stay editable.",
			),
		).toBeVisible();
		await archive("Baby fund");
		expect(screen.queryByText(/Premium ended/)).toBeNull();
		expect(screen.queryByRole("button", { name: "Choose" })).toBeNull();
	});

	describe("the link from another page's banner, /goals?choose=1", () => {
		test("opens the dialog and drops the parameter", async () => {
			const { calls } = setup({ search: "?choose=1" });
			expect(dialog()).toBeVisible();
			await waitFor(() =>
				expect(calls).toEqual([{ mode: "replace", href: "/goals" }]),
			);
		});

		test("one locked Goal is enough to choose", () => {
			setup({ search: "?choose=1", items: FIVE.slice(0, 4) });
			expect(dialog()).toBeVisible();
		});

		test("waits for the Goals to load", async () => {
			setup({ search: "?choose=1", seeded: false });
			expect(dialog()).toBeNull();
			await waitFor(() => expect(dialog()).toBeVisible());
		});

		test("with nothing locked it opens nothing, and the parameter still goes", async () => {
			const { calls } = setup({
				search: "?choose=1",
				items: FIVE.slice(0, 3),
			});
			await waitFor(() => expect(calls).toHaveLength(1));
			expect(calls[0]?.href).toBe("/goals");
			expect(screen.queryByRole("dialog")).toBeNull();
		});

		test("closed, it stays closed when the Goals are read again, and the focus has a place", async () => {
			const { user, queryClient } = setup({ search: "?choose=1" });
			await user.click(button("Not now"));
			await noDialog();
			await waitFor(() => expect(button("New Goal")).toHaveFocus());
			await act(() =>
				queryClient.invalidateQueries({ queryKey: goalKeys.all }),
			);
			expect(screen.queryByRole("dialog")).toBeNull();
		});

		test("with ?open= too, the Goal is selected under it and both parameters go", async () => {
			const { calls } = setup({
				search: `?open=${FIVE[4]!.id}&choose=1`,
			});
			expect(dialog()).toBeVisible();
			await waitFor(() => expect(calls).toHaveLength(2));
			expect(calls[1]?.href).toBe("/goals");
			expect(
				screen.getByText("Scooter is locked.", { selector: "strong" }),
			).toBeInTheDocument();
		});
	});
});

// BR-F02-06: the user's first day of the week, in every calendar the page opens.
describe("a week that starts on Saturday", () => {
	function start() {
		media({ wide: true, docked: true });
		const queryClient = testClient();
		queryClient.setQueryData(goalKeys.list(), GOLDEN_GOAL_LIST);
		route(network, "get", "/api/goals", () => ok(GOLDEN_GOAL_LIST));
		route(network, "get", "/api/transactions", () => ok(pageOf([])));
		render(page(queryClient, undefined, {}, "saturday"));
		return userEvent.setup();
	}
	const firstDays = async () =>
		(await screen.findAllByRole("columnheader", { hidden: true }))
			.slice(0, 3)
			.map((day) => day.textContent?.[0])
			.join("");
	const openCalendar = async (user: ReturnType<typeof userEvent.setup>) => {
		const dialog = screen.getByRole("dialog");
		await user.click(
			within(dialog).getByRole("button", { name: /^(Reach it by|Date)/ }),
		);
	};

	test("in New Goal", async () => {
		const user = start();
		await user.click(screen.getByRole("button", { name: "New Goal" }));
		await openCalendar(user);
		expect(await firstDays()).toBe("SSM");
	});

	test("in Add money", async () => {
		const user = start();
		await user.click(rowOf("Vacation"));
		await user.click(screen.getByRole("button", { name: "Add money" }));
		await user.click(
			screen.getByRole("button", { name: "Change date or add a note" }),
		);
		await openCalendar(user);
		expect(await firstDays()).toBe("SSM");
	});
});
