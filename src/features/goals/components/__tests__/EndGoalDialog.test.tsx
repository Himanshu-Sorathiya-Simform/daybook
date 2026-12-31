import { screen, waitFor, within } from "@testing-library/react";
import { delay } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	resetPageTest,
	route,
	type Seen,
	testNetwork,
	watched,
} from "@/hooks/__tests__/helpers";
import { goalKeys } from "@/lib/api/goals";
import { QUERY_ROOTS } from "@/lib/api/query-keys";
import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalSummary } from "@/lib/goals/answers";
import type { EndedState } from "@/lib/goals/model";
import { type GoalStateInput, goalStateSchema } from "@/lib/goals/schemas";
import {
	GOLDEN_CATEGORIES,
	GOLDEN_PAYEES,
} from "@/lib/transactions/__tests__/payee-fixtures";
import { EndGoalDialog } from "../EndGoalDialog";
import {
	button,
	CAR,
	changes,
	freezeNow,
	FUND,
	goOffline,
	line,
	listOf,
	pressEnter,
	saveButton,
	showDialog,
	VACATION,
} from "./money";

const network = testNetwork();
beforeEach(() => {
	freezeNow();
});
afterEach(() => {
	vi.useRealTimers();
	resetPageTest(network, "daybook_view_goals");
});

/** What `/api/me` holds: the app reads whose session it is from it. */
const ME = { user: { id: "u" } };
const NOW = "2026-11-02T06:30:42.500Z";
/** Golden Vacation once it reached its 30,000.00. */
const REACHED = goalItem("vacation", { money: { progressMinor: 3000000 } });

function show(
	to: EndedState,
	goal: GoalItem = to === "completed" ? REACHED : VACATION,
	others: GoalItem[] = [FUND],
	summary: Partial<GoalSummary> = {},
) {
	route(network, "get", "/api/payees", () =>
		ok({
			items: GOLDEN_PAYEES,
			categories: GOLDEN_CATEGORIES,
			currency: "INR",
		}),
	);
	return showDialog(
		(list, on) => (
			<EndGoalDialog
				goal={goal}
				to={to}
				list={list}
				formats={GOLDEN_FORMATS}
				{...on}
			/>
		),
		listOf([goal, ...others], summary),
	);
}

/** The Goal as the server answers it once `body` ended it. */
const endedBy = (goal: GoalItem, { state, money }: GoalStateInput): GoalItem => ({
	...goal,
	state,
	progressMinor: money ? 0 : goal.progressMinor,
	version: goal.version + 1,
});
const patching = (
	answer: (seen: Seen, index: number) => Response | Promise<Response> = ({
		body,
	}) =>
		ok({
			goal: endedBy(VACATION, body as GoalStateInput),
			transactions: [],
			currency: "INR",
		}),
) => route(network, "patch", `/api/goals/${VACATION.id}`, answer);

const dialog = () => screen.getByRole("dialog");
const choice = (name: string) => screen.getByRole("radio", { name });
const choices = () =>
	within(screen.getByRole("radiogroup"))
		.getAllByRole("radio")
		.map((each) => [
			each.closest("label")?.textContent,
			each.matches(":checked"),
		]);
const footer = () =>
	within(dialog())
		.getAllByRole("button")
		.slice(-2)
		.map((each) => each.textContent);
const payee = () => screen.getByRole("combobox", { name: "Payee" });
const LEAVE = "Leave it in Vacation";
const RETURN = "Return it to my unallocated savings";
const UNALLOCATED = (to: string) => line("Unallocated savings", "₹89,363.00", to);
const NOVEMBER = (to: string) => line("To Goals in November", "₹0.00", to);

describe("Complete (BR-F06-28)", () => {
	test("how far it got, the question, its four choices, and keeping it first", () => {
		show("completed");
		expect(dialog()).toHaveAccessibleName("Vacation reached its target");
		expect(dialog()).toHaveTextContent(
			"₹30,000.00 of ₹30,000.00 Started 1 Sept 2026",
		);
		const fill = dialog().querySelector<HTMLElement>('[data-part="fill"]')!;
		expect(fill.style.width).toBe("100%");
		expect(fill.style.background).toBe("var(--goal-teal)");
		expect(
			screen.getByRole("radiogroup", {
				name: "What happens to the ₹30,000.00?",
			}),
		).toBeVisible();
		expect(choices().map(([, isOn]) => isOn)).toEqual([
			true,
			false,
			false,
			false,
		]);
		expect(choice("Keep it here until I spend it")).toBeChecked();
		expect(footer()).toEqual(["Not now", "Mark as completed"]);
		// The page's figures are not spelled out here.
		expect(changes()).toBeNull();
	});

	test("over its target the bar stays full and the amount is the real one", () => {
		show(
			"completed",
			goalItem("vacation", { money: { progressMinor: 3360000 } }),
		);
		expect(dialog()).toHaveTextContent("₹33,600.00 of ₹30,000.00");
		expect(
			screen.getByRole("radiogroup", {
				name: "What happens to the ₹33,600.00?",
			}),
		).toBeVisible();
	});

	test("kept: only the state and its time go", async () => {
		const sent = patching();
		const { user, onSaved, onClose } = show("completed");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent).toHaveLength(1);
		expect(sent[0]?.body).toEqual({ state: "completed", changedAt: NOW });
		expect(sent[0]?.headers.get("if-match")).toBe(`"${REACHED.version}"`);
		expect(sent[0]?.headers.get("idempotency-key")).toBeTruthy();
		expect(onSaved).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				kind: "complete",
				before: REACHED,
				canUndo: true,
			}),
		);
	});

	test.each([
		[RETURN, { kind: "unallocated" }],
		["Move it to Emergency fund", { kind: "goal", goalId: FUND.id }],
	])("%s: all of it leaves in the same request", async (name, to) => {
		const sent = patching();
		const { user, onClose } = show("completed");
		await user.click(choice(name));
		expect(saveButton()).toHaveTextContent("Mark as completed");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		const body = sent[0]?.body as GoalStateInput;
		expect(goalStateSchema.safeParse(body).error).toBeUndefined();
		expect(body).toMatchObject({
			state: "completed",
			money: { kind: "take-out", amountMinor: 3000000, to },
		});
	});

	test("spent: the payee and the category are needed, then it is one request", async () => {
		const sent = patching();
		const { user, onClose, queryClient } = show("completed");
		const budgets = watched(queryClient, [QUERY_ROOTS.budgets, "x"], {});
		await user.click(choice("I've spent it"));
		await user.click(saveButton());
		expect(
			await screen.findByText("Enter who you paid, or who paid you."),
		).toBeVisible();
		expect(screen.getByText("Choose a category.")).toBeVisible();
		await waitFor(() => expect(payee()).toHaveFocus());
		expect(sent).toHaveLength(0);
		await user.type(payee(), "IndiGo{Escape}");
		expect(
			screen.queryByText("Enter who you paid, or who paid you."),
		).toBeNull();
		await user.click(choice("Food"));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[0]?.body).toMatchObject({
			money: { to: { kind: "expense", payee: "IndiGo", category: "food" } },
		});
		// An expense was written, so what reads spending reads again.
		expect(budgets.fetches()).toBeGreaterThan(0);
	});

	test("only the category missing: it says so and sends nothing", async () => {
		const sent = patching();
		const { user } = show("completed");
		await user.click(choice("I've spent it"));
		await user.type(payee(), "IndiGo{Escape}");
		await user.click(saveButton());
		expect(await screen.findByText("Choose a category.")).toBeVisible();
		expect(sent).toHaveLength(0);
	});

	test("no choice spells out the page's figures", async () => {
		const { user } = show("completed");
		await user.click(choice(RETURN));
		expect(changes()).toBeNull();
	});

	test("the smallest amount in it is asked about", () => {
		show("completed", { ...REACHED, progressMinor: 1 });
		expect(
			screen.getByRole("radiogroup", { name: "What happens to the ₹0.01?" }),
		).toBeVisible();
	});

	test("Not now sends nothing", async () => {
		const sent = patching();
		const { user, onClose, onSaved } = show("completed");
		await user.click(button("Not now"));
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSaved).not.toHaveBeenCalled();
		expect(sent).toHaveLength(0);
	});

	test("Enter saves", async () => {
		const sent = patching();
		const { onClose } = show("completed");
		pressEnter();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent).toHaveLength(1);
	});

	test("below its target again: the server's words, and the page reads again (goal_not_reached)", async () => {
		patching(() =>
			refuse(422, "goal_not_reached", {
				message: "Vacation is below its target again.",
			}),
		);
		const { user, onClose, queryClient } = show("completed");
		const list = watched(queryClient, goalKeys.list(), GOLDEN_GOAL_LIST);
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Vacation is below its target again.",
		);
		expect(onClose).not.toHaveBeenCalled();
		await waitFor(() => expect(list.fetches()).toBe(1));
	});
});

describe("Archive (BR-F06-28)", () => {
	test("golden: returning it first, with what changes", () => {
		show("archived");
		expect(dialog()).toHaveAccessibleName("Archive Vacation?");
		expect(
			screen.getByText(
				"Vacation moves to Archived and frees a place for another Goal. You can reopen it later.",
			),
		).toBeVisible();
		expect(
			screen.getByRole("radiogroup", { name: "₹5,000.00 is still in it" }),
		).toBeVisible();
		expect(choice(RETURN)).toBeChecked();
		expect(changes()).toEqual([
			UNALLOCATED("₹94,363.00"),
			NOVEMBER("−₹5,000.00"),
		]);
		expect(footer()).toEqual(["Keep Vacation", "Archive and return ₹5,000.00"]);
		expect(dialog()).not.toHaveTextContent("Started");
	});

	test("each choice has its own lines and its own button", async () => {
		const { user } = show("archived");
		await user.click(choice(LEAVE));
		expect(changes()).toBeNull();
		expect(footer()[1]).toBe("Archive Vacation");
		await user.click(choice("I spent it"));
		expect(changes()).toEqual([
			"Unallocated savings: ₹89,363.00, no change",
			NOVEMBER("−₹5,000.00"),
		]);
		expect(footer()[1]).toBe("Archive Vacation");
		await user.click(choice("Move it to Emergency fund"));
		expect(changes()).toEqual([
			"Unallocated savings: ₹89,363.00, no change",
			"To Goals in November: ₹0.00, no change",
		]);
		expect(
			screen.getByRole("group", { name: "Move it to Emergency fund" }),
		).toHaveTextContent("Emergency fund: 10.0% → becomes 15.0%");
		expect(footer()[1]).toBe("Archive and move ₹5,000.00");
	});

	test("returned: one request, and what reads Transactions reads again", async () => {
		const sent = patching();
		const { user, onSaved, onClose, queryClient } = show("archived");
		const rows = watched(queryClient, [QUERY_ROOTS.transactions, "x"], {});
		const budgets = watched(queryClient, [QUERY_ROOTS.budgets, "x"], {});
		const me = watched(queryClient, [QUERY_ROOTS.me], ME, async () => ME);
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		const body = sent[0]?.body as GoalStateInput;
		expect(goalStateSchema.safeParse(body).error).toBeUndefined();
		expect(body).toMatchObject({
			state: "archived",
			changedAt: NOW,
			money: {
				amountMinor: 500000,
				occurredOn: "2026-11-02",
				to: { kind: "unallocated" },
			},
		});
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({
			kind: "archive",
			saved: { goal: { state: "archived" } },
		});
		expect(rows.fetches()).toBe(1);
		expect(budgets.fetches()).toBe(0);
		// The number of locked Goals may have changed (AC-F06-37).
		expect(me.fetches()).toBe(1);
	});

	test("left in it: no Transaction is written, and none is read again", async () => {
		const sent = patching();
		const { user, onClose, queryClient } = show("archived");
		const rows = watched(queryClient, [QUERY_ROOTS.transactions, "x"], {});
		await user.click(choice(LEAVE));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[0]?.body).toEqual({ state: "archived", changedAt: NOW });
		expect(rows.fetches()).toBe(0);
	});

	test("several other Goals: which one, and it goes there", async () => {
		const sent = patching();
		const { user, onClose } = show("archived", VACATION, [FUND, CAR]);
		await user.click(choice("Move it to another Goal"));
		await user.click(button(/Which Goal/));
		await user.click(await screen.findByRole("option", { name: "Car" }));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[0]?.body).toMatchObject({
			money: { to: { kind: "goal", goalId: CAR.id } },
		});
	});

	test("nothing in it: no question, and only the state goes", async () => {
		const empty = goalItem("vacation", { money: { progressMinor: 0 } });
		const sent = patching();
		const { user, onClose } = show("archived", empty);
		expect(screen.queryByRole("radiogroup")).toBeNull();
		expect(changes()).toBeNull();
		expect(footer()).toEqual(["Keep Vacation", "Archive Vacation"]);
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[0]?.body).toEqual({ state: "archived", changedAt: NOW });
	});

	test("no other Goal: no move among the choices", () => {
		show("archived", VACATION, []);
		expect(choices().map(([text]) => text)).toHaveLength(3);
		expect(screen.queryByRole("radio", { name: /^Move/ })).toBeNull();
	});

	// AC-F06-50
	test.each([
		["5 active on a limit of 3", 5, 3],
		["Premium", 2, null],
	])("%s: archiving frees no place, so it names none", (_name, active, limit) => {
		const others = Array.from({ length: active - 1 }, (_, index) => ({
			...FUND,
			id: `g${index}`,
		}));
		show("archived", VACATION, others, { activeCount: active, limit });
		expect(
			screen.getByText("Vacation moves to Archived. You can reopen it later."),
		).toBeVisible();
	});

	// AC-F06-35
	test.each([
		[2, true],
		[3, true],
		[5, false],
	])("%i active on a limit of 3: Undo is offered: %s", async (active, canUndo) => {
		patching();
		const others = Array.from({ length: active - 1 }, (_, index) => ({
			...FUND,
			id: `g${index}`,
		}));
		const { user, onSaved, onClose } = show("archived", VACATION, others, {
			activeCount: active,
		});
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ canUndo });
	});

	test("two presses in a frame send one request", async () => {
		const sent = patching(async ({ body }) => {
			await delay(60);
			return ok({
				goal: endedBy(VACATION, body as GoalStateInput),
				transactions: [],
				currency: "INR",
			});
		});
		const { onClose } = show("archived");
		pressEnter();
		pressEnter();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent).toHaveLength(1);
	});

	test("while it is sent the choices rest", async () => {
		let answer = () => {};
		const asked = new Promise<void>((resolve) => (answer = resolve));
		patching(async () => {
			await asked;
			return refuse(500, "internal");
		});
		const { user, onClose } = show("archived");
		await user.click(saveButton());
		await waitFor(() => expect(choice(LEAVE)).toBeDisabled());
		expect(saveButton()).toHaveAttribute("data-pending", "true");
		expect(button("Keep Vacation")).toHaveAttribute("aria-disabled", "true");
		await user.keyboard("{Escape}");
		expect(onClose).not.toHaveBeenCalled();
		answer();
		await screen.findByRole("alert");
		expect(choice(LEAVE)).toBeEnabled();
	});
});

describe("when the page or the server moved on", () => {
	test("a stale amount: its words, then the new amount, with the choice kept (BR-F06-43)", async () => {
		const less = goalItem("vacation", { money: { progressMinor: 300000 } });
		const sent = patching((seen, index) =>
			index === 0 ?
				refuse(422, "validation_failed", {
					fields: {
						"money.amountMinor":
							"Vacation has ₹3,000.00 in it now. Check and try again.",
					},
				})
			:	ok({
					goal: endedBy(VACATION, seen.body as GoalStateInput),
					transactions: [],
					currency: "INR",
				}),
		);
		const { user, refresh, onClose, queryClient } = show("archived");
		const list = watched(queryClient, goalKeys.list(), GOLDEN_GOAL_LIST);
		await user.click(choice("Move it to Emergency fund"));
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Vacation has ₹3,000.00 in it now. Check and try again.",
		);
		await waitFor(() => expect(list.fetches()).toBe(1));
		refresh(listOf([less, FUND]));
		expect(choice("Move it to Emergency fund")).toBeChecked();
		expect(footer()[1]).toBe("Archive and move ₹3,000.00");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[1]?.body).toMatchObject({ money: { amountMinor: 300000 } });
	});

	test("another choice clears the line that was said", async () => {
		patching(() => refuse(500, "internal"));
		const { user } = show("archived");
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"The Goal could not be saved. Check your connection and try again. Your changes are still here.",
		);
		await user.click(choice(LEAVE));
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("the server's messages go under their boxes, and go once they change", async () => {
		patching(() =>
			refuse(422, "validation_failed", {
				fields: {
					"money.to.payee": "Payee words.",
					"money.to.category": "Category words.",
				},
			}),
		);
		const { user } = show("archived");
		await user.click(choice("I spent it"));
		await user.type(payee(), "IndiGo{Escape}");
		await user.click(choice("Food"));
		await user.click(saveButton());
		expect(await screen.findByText("Payee words.")).toBeVisible();
		expect(screen.getByText("Category words.")).toBeVisible();
		await waitFor(() => expect(payee()).toHaveFocus());
		await user.type(payee(), "s");
		expect(screen.queryByText("Payee words.")).toBeNull();
		expect(screen.getByText("Category words.")).toBeVisible();
	});

	test("pressed again, the server's old messages go", async () => {
		patching((_seen, index) =>
			index === 0 ?
				refuse(422, "validation_failed", {
					fields: { "money.to.category": "Category words." },
				})
			:	refuse(500, "internal"),
		);
		const { user } = show("archived");
		await user.click(choice("I spent it"));
		await user.type(payee(), "IndiGo{Escape}");
		await user.click(choice("Food"));
		await user.click(saveButton());
		await screen.findByText("Category words.");
		await user.click(saveButton());
		await screen.findByRole("alert");
		expect(screen.queryByText("Category words.")).toBeNull();
	});

	test("pressed again after no answer: the same Transaction ids and a new key", async () => {
		const sent = patching((seen, index) =>
			index === 0 ?
				refuse(500, "internal")
			:	ok({
					goal: endedBy(VACATION, seen.body as GoalStateInput),
					transactions: [],
					currency: "INR",
				}),
		);
		const { user, onClose } = show("archived");
		await user.click(saveButton());
		await screen.findByRole("alert");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		const id = (index: number) =>
			(sent[index]?.body as { money: { withdrawalId: string } }).money
				.withdrawalId;
		expect(id(1)).toBe(id(0));
		expect(sent[1]?.headers.get("idempotency-key")).not.toBe(
			sent[0]?.headers.get("idempotency-key"),
		);
	});

	test("another choice has ids of its own, and the first keeps its", async () => {
		const sent = patching(() => refuse(500, "internal"));
		const { user } = show("archived");
		const press = async (count: number) => {
			await user.click(saveButton());
			await waitFor(() => expect(sent).toHaveLength(count));
			await screen.findByRole("alert");
		};
		await press(1);
		await user.click(choice("Move it to Emergency fund"));
		await press(2);
		await user.click(choice(RETURN));
		await press(3);
		const ids = sent.map(
			({ body }) =>
				(body as { money: { withdrawalId: string } }).money.withdrawalId,
		);
		expect(ids[1]).not.toBe(ids[0]);
		expect(ids[2]).toBe(ids[0]);
	});

	const stale = (current: GoalItem) => () =>
		refuse(409, "version_conflict", { details: { current } });

	// AC-F06-48
	test("a rename meanwhile: the conflict view asks, and Keep mine ends the Goal as it is now", async () => {
		const renamed = goalItem("vacation", {
			record: { name: "Japan", version: 9 },
		});
		const sent = patching((seen, index) =>
			index === 0 ?
				stale(renamed)()
			:	ok({
					goal: endedBy(renamed, seen.body as GoalStateInput),
					transactions: [],
					currency: "INR",
				}),
		);
		const { user, onSaved, onClose } = show("archived");
		await user.click(saveButton());
		const view = await screen.findByRole("dialog", {
			name: "This Goal changed on another device",
		});
		const state = within(view).getByRole("row", { name: /^State/ });
		expect(state).toHaveTextContent("ArchivedActive");
		expect(within(view).getByRole("row", { name: /^Name/ })).not.toHaveAttribute(
			"data-differs",
		);
		expect(
			within(view).getByText(
				"Keep mine saves your change to the Goal as it is saved now.",
			),
		).toBeVisible();
		await user.click(button("Keep mine"));
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[1]?.headers.get("if-match")).toBe('"9"');
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({
			before: { name: "Japan" },
		});
	});

	test("while Keep mine is sent its button waits", async () => {
		let answer: (response: Response) => void = () => {};
		const renamed = goalItem("vacation", {
			record: { name: "Japan", version: 9 },
		});
		patching((_seen, index) =>
			index === 0 ?
				stale(renamed)()
			:	new Promise<Response>((resolve) => (answer = resolve)),
		);
		const { user } = show("archived");
		await user.click(saveButton());
		await user.click(await screen.findByRole("button", { name: "Keep mine" }));
		await waitFor(() =>
			expect(button(/Keep mine/)).toHaveAttribute("data-pending", "true"),
		);
		answer(refuse(500, "internal"));
		expect(await screen.findByRole("alert")).toBeVisible();
	});

	test("Keep theirs closes both and saves nothing", async () => {
		const sent = patching(
			stale(goalItem("vacation", { record: { name: "Japan", version: 9 } })),
		);
		const { user, onSaved, onClose } = show("archived");
		await user.click(saveButton());
		await user.click(await screen.findByRole("button", { name: "Keep theirs" }));
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSaved).not.toHaveBeenCalled();
		expect(sent).toHaveLength(1);
	});

	// AC-F06-48
	test("already archived with its money untouched, and to be kept: done", async () => {
		const there = goalItem("vacation", {
			record: { state: "archived", archivedAt: NOW, version: 8 },
		});
		patching(stale(there));
		const { user, onSaved, onClose } = show("archived");
		await user.click(choice(LEAVE));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({
			kind: "archive",
			saved: { goal: there, transactions: [], currency: "INR" },
		});
	});

	// AC-F06-48
	test("already archived, but its money was to leave: it says so, and nothing is asked", async () => {
		patching(
			stale(
				goalItem("vacation", {
					record: { state: "archived", archivedAt: NOW, version: 8 },
				}),
			),
		);
		const { user, onSaved } = show("archived");
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Vacation is already archived.",
		);
		expect(screen.getAllByRole("dialog")).toHaveLength(1);
		expect(onSaved).not.toHaveBeenCalled();
	});

	test("deleted on another device: it says so and keeps what it showed", async () => {
		patching(() => refuse(404, "not_found"));
		const { user, refresh } = show("archived");
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"This Goal was deleted on another device.",
		);
		refresh(listOf([FUND]));
		expect(dialog()).toHaveAccessibleName("Archive Vacation?");
	});

	test("offline the button rests, with why", async () => {
		const sent = patching();
		const { user } = show("archived");
		goOffline();
		expect(saveButton()).toHaveAttribute("aria-disabled", "true");
		await user.click(saveButton());
		pressEnter();
		expect(sent).toHaveLength(0);
		expect(screen.getByText("You are offline. Connect to save.")).toBeVisible();
	});
});
