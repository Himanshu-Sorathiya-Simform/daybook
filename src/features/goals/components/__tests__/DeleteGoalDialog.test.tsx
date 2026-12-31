import { screen, waitFor, within } from "@testing-library/react";
import { delay } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	resetPageTest,
	route,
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
import type { GoalItem } from "@/lib/goals/answers";
import type { Transaction } from "@/lib/transactions/model";
import { moved, pageOf } from "../../lib/__tests__/transactions";
import { DeleteGoalDialog } from "../DeleteGoalDialog";
import {
	button,
	changes,
	freezeNow,
	FUND,
	goOffline,
	line,
	listOf,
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

/** Golden Vacation's three Transactions. */
const ROWS = [
	moved(3, "2026-10-15", 300000),
	moved(2, "2026-10-02", -100000),
	moved(1, "2026-09-20", 300000),
];
/** What went to Goals in each month, Vacation's among it. */
const TO_GOALS: Record<string, number> = {
	"2026-10-01": 700000,
	"2026-09-01": 800000,
};
/** What `/api/me` holds: the app reads whose session it is from it. */
const ME = { user: { id: "u" } };
type Answer = () => Response | Promise<Response>;

function show({
	goal = VACATION,
	rows = () => ok(pageOf(ROWS)),
	month = (from: string) =>
		ok({
			count: 1,
			incomeMinor: 0,
			spendingMinor: 0,
			toGoalsMinor: TO_GOALS[from] ?? 100000,
			firstOn: from,
			lastOn: from,
			currency: "INR",
		}),
}: {
	goal?: GoalItem;
	rows?: Answer;
	month?: (from: string) => Response | Promise<Response>;
} = {}) {
	const lists = route(network, "get", "/api/transactions", rows);
	const months = route(network, "get", "/api/transactions/summary", ({ path }) =>
		month(new URL(path, "http://x").searchParams.get("from") ?? ""),
	);
	const onArchiveInstead = vi.fn();
	const view = showDialog(
		(list, on) => (
			<DeleteGoalDialog
				goal={goal}
				list={list}
				formats={GOLDEN_FORMATS}
				onArchiveInstead={onArchiveInstead}
				{...on}
			/>
		),
		listOf([goal, FUND]),
	);
	return { ...view, lists, months, onArchiveInstead };
}
const deleting = (
	answer: (index: number) => Response | Promise<Response> = () =>
		ok({ deletedTransactions: 3 }),
) =>
	route(network, "delete", `/api/goals/${VACATION.id}`, (_seen, index) =>
		answer(index),
	);
const dialog = () => screen.getByRole("alertdialog");
const confirm = () => within(dialog()).getAllByRole("button").at(-1)!;
const OCTOBER = line("To Goals in October", "₹7,000.00", "₹5,000.00");
const SEPTEMBER = line("To Goals in September", "₹8,000.00", "₹5,000.00");
const BACK = line("Unallocated savings", "₹89,363.00", "₹94,363.00");

describe("golden Vacation (BR-F06-20, AC-F06-41)", () => {
	test("how many go, what changes, and what does not", async () => {
		const { months } = show();
		expect(dialog()).toHaveAccessibleName("Delete Vacation?");
		expect(dialog()).toHaveTextContent(
			"Its 3 Transactions are deleted too, so past months change.",
		);
		expect(dialog()).toHaveTextContent(
			"Income and spending don't change. This can't be undone. To keep the history, archive it instead.",
		);
		await waitFor(() => expect(changes()).toEqual([OCTOBER, SEPTEMBER, BACK]));
		expect(months.map(({ path }) => path).sort()).toEqual([
			"/api/transactions/summary?from=2026-09-01&to=2026-09-30",
			"/api/transactions/summary?from=2026-10-01&to=2026-10-31",
		]);
		expect(
			within(dialog())
				.getAllByRole("button")
				.slice(-2)
				.map((each) => each.textContent),
		).toEqual(["Keep Vacation", "Delete Goal and 3 Transactions"]);
	});

	test("the focus starts on keeping it", async () => {
		show();
		await waitFor(() => expect(button("Keep Vacation")).toHaveFocus());
	});

	test("it deletes with the number it named, and more of the app reads again", async () => {
		const sent = deleting();
		const { user, onSaved, onClose, queryClient } = show();
		const reads = [
			QUERY_ROOTS.me,
			QUERY_ROOTS.profile,
			QUERY_ROOTS.dashboard,
		].map((root) => watched(queryClient, [root], ME, async () => ME));
		const budgets = watched(queryClient, [QUERY_ROOTS.budgets, "x"], {});
		await user.click(confirm());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent).toHaveLength(1);
		expect(sent[0]?.body).toEqual({ withTransactions: true, count: 3 });
		expect(sent[0]?.headers.get("if-match")).toBe(`"${VACATION.version}"`);
		expect(sent[0]?.headers.get("idempotency-key")).toBeTruthy();
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			kind: "delete",
			before: VACATION,
			deletedTransactions: 3,
		});
		expect(reads.map((each) => each.fetches())).toEqual([1, 1, 1]);
		expect(budgets.fetches()).toBe(0);
	});

	test("Keep Vacation sends nothing", async () => {
		const sent = deleting();
		const { user, onClose, onSaved } = show();
		await user.click(button("Keep Vacation"));
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSaved).not.toHaveBeenCalled();
		expect(sent).toHaveLength(0);
	});

	test("archive it instead opens Archive on it, and deletes nothing", async () => {
		const sent = deleting();
		const { user, onArchiveInstead } = show();
		await user.click(button("archive it instead"));
		expect(onArchiveInstead).toHaveBeenCalledExactlyOnceWith(VACATION);
		expect(sent).toHaveLength(0);
	});
});

describe("the months (BR-F06-20, BR-F06-49)", () => {
	test("each line waits on its own while the page can delete already", async () => {
		show({
			rows: async () => {
				await delay(40);
				return ok(pageOf(ROWS));
			},
			month: async () => {
				await delay(60);
				return refuse(500, "internal");
			},
		});
		expect(changes()).toEqual(["To Goals: Loading", BACK]);
		expect(confirm()).not.toHaveAttribute("aria-disabled");
		await waitFor(() =>
			expect(changes()).toEqual([
				"To Goals in October: Loading",
				"To Goals in September: Loading",
				BACK,
			]),
		);
		await waitFor(() => expect(changes()).toEqual([BACK]));
	});

	test("one that can't be read is left out, and the delete still goes", async () => {
		deleting();
		const { user, onClose } = show({
			month: (from) =>
				from === "2026-10-01" ?
					refuse(500, "internal")
				:	ok({ toGoalsMinor: 800000, currency: "INR" }),
		});
		await waitFor(() => expect(changes()).toEqual([SEPTEMBER, BACK]));
		await user.click(confirm());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
	});

	test("Transactions that can't be read leave them all out", async () => {
		const { months } = show({ rows: () => refuse(500, "internal") });
		await waitFor(() => expect(changes()).toEqual([BACK]));
		expect(months).toHaveLength(0);
	});

	test("more than three: the newest three, and how many more", async () => {
		const rows: Transaction[] = [10, 9, 8, 7, 6].map((month) =>
			moved(month, `2026-${String(month).padStart(2, "0")}-05`, 100000),
		);
		const { months } = show({ rows: () => ok(pageOf(rows)) });
		await waitFor(() => expect(changes()).toHaveLength(4));
		await waitFor(() =>
			expect(changes()?.map((each) => each.split(":")[0])).toEqual([
				"To Goals in October",
				"To Goals in September",
				"To Goals in August",
				"Unallocated savings",
			]),
		);
		expect(screen.getByText("2 earlier months change too.")).toBeVisible();
		expect(months).toHaveLength(3);
	});
});

describe("other Goals", () => {
	test("no Transactions: nothing else changes, and nothing is read (BR-F06-19)", async () => {
		const sent = deleting(() => ok({ deletedTransactions: 0 }));
		const { user, onSaved, onClose, lists, queryClient } = show({
			goal: goalItem("vacation", {
				money: { progressMinor: 0 },
				item: { transactionCount: 0 },
			}),
		});
		const rows = watched(queryClient, [QUERY_ROOTS.transactions, "x"], {});
		expect(dialog()).toHaveTextContent(
			"It has no Transactions, so nothing else changes.",
		);
		expect(dialog()).toHaveTextContent("This can't be undone.");
		expect(dialog()).not.toHaveTextContent(/Income and spending|history/);
		expect(changes()).toBeNull();
		expect(confirm()).toHaveTextContent("Delete Vacation");
		await user.click(confirm());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[0]?.body).toEqual({});
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ deletedTransactions: 0 });
		expect(lists).toHaveLength(0);
		expect(rows.fetches()).toBe(0);
	});

	test("one Transaction, and what reads Transactions reads again after it", async () => {
		deleting(() => ok({ deletedTransactions: 1 }));
		const { user, onClose, queryClient } = show({
			goal: goalItem("vacation", { item: { transactionCount: 1 } }),
		});
		const rows = watched(queryClient, [QUERY_ROOTS.transactions, "x"], {});
		expect(dialog()).toHaveTextContent("Its 1 Transaction is deleted too, so");
		expect(confirm()).toHaveTextContent("Delete Goal and 1 Transaction");
		await user.click(confirm());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(rows.fetches()).toBe(1);
	});

	test.each(["completed", "archived"] as const)(
		"%s: there is no Archive to offer",
		(state) => {
			show({ goal: goalItem("vacation", { item: { state } }) });
			expect(dialog()).toHaveTextContent(
				/This can't be undone\.$|undone\.Keep/,
			);
			expect(screen.queryByText("archive it instead")).toBeNull();
		},
	);

	test("a locked one can be deleted, or archived instead", () => {
		show({ goal: goalItem("vacation", { item: { locked: true } }) });
		expect(confirm()).not.toHaveAttribute("aria-disabled");
		expect(button("archive it instead")).not.toHaveAttribute("aria-disabled");
	});
});

describe("when the server says no", () => {
	test("another number now: its words, then the new number, and it can go (D-692)", async () => {
		const sent = deleting((index) =>
			index === 0 ?
				refuse(409, "has_dependents", {
					message:
						"Vacation has 4 Transactions. Archive it to keep them, or delete it with its Transactions.",
					details: { count: 4 },
				})
			:	ok({ deletedTransactions: 4 }),
		);
		const { user, refresh, onClose, onSaved, queryClient } = show();
		const list = watched(queryClient, goalKeys.list(), GOLDEN_GOAL_LIST);
		await user.click(confirm());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Vacation has 4 Transactions. Archive it to keep them, or delete it with its Transactions.",
		);
		expect(onSaved).not.toHaveBeenCalled();
		await waitFor(() => expect(list.fetches()).toBe(1));
		refresh(
			listOf([goalItem("vacation", { item: { transactionCount: 4 } }), FUND]),
		);
		expect(confirm()).toHaveTextContent("Delete Goal and 4 Transactions");
		await user.click(confirm());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[1]?.body).toEqual({ withTransactions: true, count: 4 });
	});

	// AC-F06-47, with the notice's words in notices.test.ts
	test("already gone counts as done", async () => {
		deleting(() => refuse(404, "not_found"));
		const { user, onClose, onSaved } = show();
		await user.click(confirm());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({
			kind: "delete",
			deletedTransactions: 3,
		});
	});

	test("no answer: its own words, and the dialog stays", async () => {
		deleting(() => refuse(500, "internal"));
		const { user, onClose } = show();
		await user.click(confirm());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"The Goal could not be deleted. Check your connection and try again.",
		);
		expect(onClose).not.toHaveBeenCalled();
	});

	test("a 422 shows the server's message", async () => {
		deleting(() =>
			refuse(422, "validation_failed", { fields: { count: "Count words." } }),
		);
		const { user } = show();
		await user.click(confirm());
		expect(await screen.findByRole("alert")).toHaveTextContent("Count words.");
	});

	test("two presses send one request, and the link rests meanwhile", async () => {
		let answer = () => {};
		const asked = new Promise<void>((resolve) => (answer = resolve));
		const sent = deleting(async () => {
			await asked;
			return ok({ deletedTransactions: 3 });
		});
		const { user, onClose } = show();
		const link = button("archive it instead");
		expect(link).toHaveClass("text-accent");
		expect(confirm()).toHaveClass("border-neg", "text-neg");
		await user.dblClick(confirm());
		await waitFor(() =>
			expect(confirm()).toHaveAttribute("data-pending", "true"),
		);
		await waitFor(() =>
			expect(button("archive it instead")).toHaveAttribute(
				"aria-disabled",
				"true",
			),
		);
		answer();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent).toHaveLength(1);
	});

	describe("changed on another device", () => {
		const JAPAN = goalItem("vacation", {
			record: { name: "Japan", version: 9 },
		});
		const conflicted = async () => {
			const sent = deleting((index) =>
				index === 0 ?
					refuse(409, "version_conflict", { details: { current: JAPAN } })
				:	ok({ deletedTransactions: 3 }),
			);
			const view = show();
			await view.user.click(confirm());
			await screen.findByText(
				"It changed after you chose to delete it. Delete it anyway, or keep it as it is saved now.",
			);
			return { ...view, sent };
		};

		test("Delete anyway deletes the Goal as it is now", async () => {
			const { user, sent, onClose, onSaved } = await conflicted();
			expect(screen.queryByText(/^Keep mine/)).toBeNull();
			expect(screen.getByRole("row", { name: /^Name/ })).toHaveTextContent(
				"NameDiffersVacationJapan",
			);
			await user.click(button("Delete anyway"));
			await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
			expect(sent[1]?.headers.get("if-match")).toBe('"9"');
			expect(sent[1]?.body).toEqual({ withTransactions: true, count: 3 });
			expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ before: JAPAN });
		});

		test("while Delete anyway is sent its button waits", async () => {
			let answer: (response: Response) => void = () => {};
			const { user, onClose } = await conflicted();
			route(
				network,
				"delete",
				`/api/goals/${VACATION.id}`,
				() => new Promise<Response>((resolve) => (answer = resolve)),
			);
			const anyway = () =>
				screen.getByRole("button", { name: /Delete anyway/ });
			await user.click(anyway());
			await waitFor(() =>
				expect(anyway()).toHaveAttribute("data-pending", "true"),
			);
			answer(ok({ deletedTransactions: 3 }));
			await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		});

		test("Keep it leaves it", async () => {
			const { user, sent, onClose, onSaved } = await conflicted();
			await user.click(button("Keep it"));
			expect(onClose).toHaveBeenCalledOnce();
			expect(onSaved).not.toHaveBeenCalled();
			expect(sent).toHaveLength(1);
		});
	});

	test("offline the button rests, with why, and the months are left out", async () => {
		const sent = deleting();
		goOffline();
		const { user, lists } = show();
		expect(confirm()).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByText("You are offline. Connect to save.")).toBeVisible();
		expect(changes()).toEqual([BACK]);
		await user.click(confirm());
		expect(sent).toHaveLength(0);
		expect(lists).toHaveLength(0);
	});
});
