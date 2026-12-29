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
	refuse,
	resetPageTest,
	route,
	testClient,
	testNetwork,
	urlHarness,
} from "@/hooks/__tests__/helpers";
import { goalKeys } from "@/lib/api/goals";
import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalList, GoalSummary } from "@/lib/goals/answers";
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
) {
	return (
		<Url>
			<AppProviders
				navigate={vi.fn()}
				queryClient={queryClient}
			>
				<GoalsPage
					locale={GOLDEN_FORMATS}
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
		expect(screen.getByRole("radio", { name: "List" })).toHaveFocus();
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
			// Past the view switch.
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

		test("letters do nothing yet, and never jump to a row", async () => {
			const { user } = docked();
			await user.click(rowOf("Vacation"));
			await user.keyboard("ate{Delete}{Backspace}");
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
		await user.keyboard("e");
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
