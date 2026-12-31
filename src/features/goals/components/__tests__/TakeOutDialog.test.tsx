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
import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { type GoalTakeOutInput, goalTakeOutSchema } from "@/lib/goals/schemas";
import {
	GOLDEN_CATEGORIES,
	GOLDEN_PAYEES,
} from "@/lib/transactions/__tests__/payee-fixtures";
import type { Transaction } from "@/lib/transactions/model";
import { moved } from "../../lib/__tests__/transactions";
import { TakeOutDialog } from "../TakeOutDialog";
import {
	box,
	button,
	CAR,
	changes,
	fill,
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

const spending = (answer: () => Response | Promise<Response>) =>
	route(network, "get", "/api/transactions/summary", answer);
const NOVEMBER = () =>
	ok({
		count: 2,
		incomeMinor: 0,
		spendingMinor: 1842000,
		toGoalsMinor: 0,
		firstOn: "2026-11-01",
		lastOn: "2026-11-01",
		currency: "INR",
	});

function show(
	goal: GoalItem = VACATION,
	others: GoalItem[] = [FUND],
	formats = GOLDEN_FORMATS,
) {
	const payees = route(network, "get", "/api/payees", () =>
		ok({
			items: GOLDEN_PAYEES,
			categories: GOLDEN_CATEGORIES,
			currency: "INR",
		}),
	);
	const view = showDialog(
		(list, on) => (
			<TakeOutDialog
				goal={goal}
				list={list}
				formats={formats}
				{...on}
			/>
		),
		listOf([goal, ...others]),
	);
	return { ...view, payees };
}

/** What the server writes for a request. */
function rowsFor(body: unknown): Transaction[] {
	const { withdrawalId, amountMinor, createdAt, to } = body as GoalTakeOutInput;
	const out = {
		...moved(1, "2026-11-02", -amountMinor),
		id: withdrawalId,
		createdAt,
	};
	if (to.kind === "unallocated") return [out];
	const second = { ...moved(2, "2026-11-02", amountMinor), id: to.id, createdAt };
	return [
		out,
		to.kind === "goal" ?
			second
		:	{
				...second,
				type: "expense",
				payee: to.payee,
				category: to.category,
				goalId: null,
				goal: null,
			},
	];
}
const wrote = (body: unknown) =>
	ok({ goals: [], transactions: rowsFor(body), currency: "INR" }, 201);
const posting = (
	answer: (body: unknown, index: number) => Response | Promise<Response> = wrote,
) =>
	route(network, "post", `/api/goals/${VACATION.id}/take-out`, ({ body }, index) =>
		answer(body, index),
	);
const choice = (name: string) => screen.getByRole("radio", { name });
const payee = () => screen.getByRole("combobox", { name: "Payee" });
const choices = () =>
	within(screen.getByRole("radiogroup", { name: "Where is it going?" }))
		.getAllByRole("radio")
		.map((each) => each.closest("label")?.textContent);
const BACK = "Back to my unallocated savings";
const SPENT = "I spent it";
const MOST = "You can take out at most ₹5,000.00 from Vacation.";

describe("Take money out of golden Vacation (BR-F06-25)", () => {
	test("it starts empty and focused, going back to unallocated", () => {
		show();
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"Take money out of Vacation",
		);
		expect(box("Amount")).toHaveFocus();
		expect(box("Amount")).toHaveValue("");
		expect(screen.getByText("₹5,000.00 is in Vacation.")).toBeVisible();
		expect(choices()).toEqual([BACK, SPENT, "To Emergency fund"]);
		expect(choice(BACK)).toBeChecked();
		expect(choice(BACK)).toHaveAccessibleDescription(
			"It stays yours to spend or save. It isn't counted as spending.",
		);
		expect(changes()).toBeNull();
		expect(saveButton()).toHaveTextContent("Take money out");
		expect(screen.queryByRole("group", { name: SPENT })).toBeNull();
	});

	test("golden 2,000.00 back to unallocated", async () => {
		const { user } = show();
		await fill(user, "Amount", "2000");
		expect(changes()).toEqual([
			line("Vacation", "₹5,000.00 · 16.7%", "₹3,000.00 · 10.0%"),
			line("Unallocated savings", "₹89,363.00", "₹91,363.00"),
		]);
		expect(saveButton()).toHaveTextContent("Take out ₹2,000.00");
	});

	test("the amount is written the profile's way once its box is left", async () => {
		const { user } = show();
		await fill(user, "Amount", "1234.5");
		await user.tab();
		expect(box("Amount")).toHaveValue("1,234.50");
	});

	test("it writes no expense, so nothing that reads spending is asked again", async () => {
		posting();
		const { user, onClose, queryClient } = show();
		const goals = watched(queryClient, ["goals", "x"], {});
		const budgets = watched(queryClient, ["budgets", "x"], {});
		await fill(user, "Amount", "2000");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(goals.fetches()).toBeGreaterThan(0);
		expect(budgets.fetches()).toBe(0);
	});

	test("each choice says what it does", () => {
		show();
		expect(choice(SPENT)).toHaveAccessibleDescription(
			"Also adds the expense, so you enter it once.",
		);
		expect(choice("To Emergency fund")).toHaveAccessibleDescription(
			"Moves it in one step.",
		);
	});

	test("Take all of it fills in what is there", async () => {
		const { user } = show();
		await user.click(button("Take all of it"));
		expect(box("Amount")).toHaveValue("5,000.00");
		expect(changes()?.[0]).toBe(
			line("Vacation", "₹5,000.00 · 16.7%", "₹0.00 · 0.0%"),
		);
	});

	test("more than there is says so as it is typed, and is not sent", async () => {
		const posts = posting();
		const { user } = show();
		await fill(user, "Amount", "5000.01");
		expect(screen.getByText(MOST)).toBeVisible();
		expect(changes()).toBeNull();
		expect(saveButton()).toHaveTextContent("Take money out");
		await user.click(saveButton());
		await waitFor(() => expect(box("Amount")).toHaveFocus());
		expect(posts).toHaveLength(0);
		await fill(user, "Amount", "5000");
		expect(screen.queryByText(MOST)).toBeNull();
	});

	test("a completed Goal has no percent, and its money can be taken out", async () => {
		const { user } = show(
			goalItem("vacation", { item: { state: "completed" } }),
		);
		await fill(user, "Amount", "2000");
		expect(changes()?.[0]).toBe(line("Vacation", "₹5,000.00", "₹3,000.00"));
	});
});

describe("I spent it", () => {
	const spend = async (user: ReturnType<typeof show>["user"]) => {
		await fill(user, "Amount", "2000");
		await user.click(choice(SPENT));
	};

	test("golden: spending in November goes up, and unallocated stays", async () => {
		const reads = spending(NOVEMBER);
		const { user } = show();
		await fill(user, "Amount", "2000");
		// Asked for only when it is needed (BR-F06-49).
		expect(reads).toHaveLength(0);
		await user.click(choice(SPENT));
		await waitFor(() =>
			expect(changes()).toEqual([
				line("Vacation", "₹5,000.00 · 16.7%", "₹3,000.00 · 10.0%"),
				line("Spending in November", "₹18,420.00", "₹20,420.00"),
				"Unallocated savings: ₹89,363.00, no change",
			]),
		);
		expect(reads.map((each) => each.path)).toEqual([
			"/api/transactions/summary?from=2026-11-01&to=2026-11-30",
		]);
		expect(saveButton()).toHaveTextContent("Take out and add expense");
	});

	test("its line waits while it loads", async () => {
		spending(async () => {
			await delay(60);
			return NOVEMBER();
		});
		const { user } = show();
		await spend(user);
		expect(changes()?.[1]).toBe("Spending in November: Loading");
		await waitFor(() => expect(changes()?.[1]).toContain("₹20,420.00"));
	});

	test("its line is left out when it can't be read, and Save still goes", async () => {
		spending(() => refuse(500, "internal"));
		const posts = posting();
		const { user, onClose } = show();
		await spend(user);
		await waitFor(() => expect(changes()).toHaveLength(2));
		await user.type(payee(), "IndiGo{Escape}");
		await user.click(choice("Food"));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(posts).toHaveLength(1);
	});

	test("offline its line is left out, not waited for", async () => {
		const reads = spending(NOVEMBER);
		const { user } = show();
		goOffline();
		await fill(user, "Amount", "2000");
		await user.click(choice(SPENT));
		expect(changes()).toEqual([
			line("Vacation", "₹5,000.00 · 16.7%", "₹3,000.00 · 10.0%"),
			"Unallocated savings: ₹89,363.00, no change",
		]);
		expect(reads).toHaveLength(0);
	});

	test("the payee and the category are needed, each with its own words", async () => {
		spending(NOVEMBER);
		const posts = posting();
		const { user } = show();
		await spend(user);
		await user.click(saveButton());
		expect(
			await screen.findByText("Enter who you paid, or who paid you."),
		).toBeVisible();
		expect(screen.getByText("Choose a category.")).toBeVisible();
		await waitFor(() => expect(payee()).toHaveFocus());
		expect(posts).toHaveLength(0);
		await user.type(payee(), "I{Escape}");
		expect(
			screen.queryByText("Enter who you paid, or who paid you."),
		).toBeNull();
		await user.click(choice("Food"));
		expect(screen.queryByText("Choose a category.")).toBeNull();
	});

	test("a payee from the list brings its last category, and says so (D-698)", async () => {
		spending(NOVEMBER);
		const { user } = show();
		await spend(user);
		await user.click(payee());
		await user.click(await screen.findByRole("option", { name: /Swiggy/ }));
		expect(payee()).toHaveValue("Swiggy");
		expect(choice("Food")).toBeChecked();
		expect(screen.getByText("From your last Swiggy Transaction")).toBeVisible();
		await user.click(choice("Shopping"));
		expect(screen.queryByText("From your last Swiggy Transaction")).toBeNull();
	});

	test("the arrow keys in the payee stay in it", async () => {
		spending(NOVEMBER);
		const { user } = show();
		await spend(user);
		await user.type(payee(), "Indigo{Escape}{ArrowLeft}{ArrowRight}");
		expect(choice(SPENT)).toBeChecked();
		expect(payee()).toHaveFocus();
	});

	test("in the choices, the arrow keys move between the choices alone", async () => {
		spending(NOVEMBER);
		const { user } = show();
		await spend(user);
		await user.keyboard("{ArrowDown}");
		expect(choice("To Emergency fund")).toBeChecked();
		await user.keyboard("{ArrowUp}{ArrowUp}");
		expect(choice(BACK)).toBeChecked();
	});

	test("one request writes both, and more of the app reads again", async () => {
		spending(NOVEMBER);
		const posts = posting();
		const { user, onSaved, onClose, queryClient } = show();
		const budgets = watched(queryClient, ["budgets", "x"], {});
		await spend(user);
		await user.type(payee(), "IndiGo{Escape}");
		await user.click(button(/more categories/));
		await user.click(choice("Travel"));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		const body = posts[0]?.body as GoalTakeOutInput;
		expect(goalTakeOutSchema.safeParse(body).error).toBeUndefined();
		expect(body).toMatchObject({
			amountMinor: 200000,
			occurredAt: "2026-11-02T06:30:00.000Z",
			to: { kind: "expense", payee: "IndiGo", category: "travel" },
		});
		expect(onSaved.mock.calls[0]).toMatchObject([
			{ kind: "take-out", before: { id: VACATION.id } },
		]);
		expect(budgets.fetches()).toBeGreaterThan(0);
	});

	test("the server's messages go under the payee and the category", async () => {
		spending(NOVEMBER);
		posting(() =>
			refuse(422, "validation_failed", {
				fields: {
					"to.payee": "Payee words.",
					"to.category": "Category words.",
				},
			}),
		);
		const { user } = show();
		await spend(user);
		await user.type(payee(), "IndiGo{Escape}");
		await user.click(choice("Food"));
		await user.click(saveButton());
		expect(await screen.findByText("Payee words.")).toBeVisible();
		expect(screen.getByText("Category words.")).toBeVisible();
	});
});

describe("to another Goal", () => {
	test("golden: Emergency fund is named, with its percent before and after", async () => {
		const posts = posting();
		const { user, onClose } = show();
		await user.click(choice("To Emergency fund"));
		expect(screen.queryByRole("button", { name: /Which Goal/ })).toBeNull();
		expect(screen.queryByText(/Emergency fund: /)).toBeNull();
		await fill(user, "Amount", "2000");
		expect(screen.getByText(/^Emergency fund: /)).toHaveTextContent(
			"Emergency fund: 10.0% → becomes 12.0%",
		);
		expect(changes()?.[1]).toBe("Unallocated savings: ₹89,363.00, no change");
		expect(saveButton()).toHaveTextContent("Move ₹2,000.00");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(posts[0]?.body).toMatchObject({
			to: { kind: "goal", goalId: FUND.id },
		});
	});

	const boxesOf = (name: string) => screen.queryByRole("group", { name });

	test("its boxes show only while it is chosen", async () => {
		const { user } = show(VACATION, [CAR, FUND]);
		await fill(user, "Amount", "2000");
		expect(boxesOf("To another Goal")).toBeNull();
		await user.click(choice("To another Goal"));
		expect(boxesOf("To another Goal")).toBeVisible();
		await user.click(choice(BACK));
		expect(boxesOf("To another Goal")).toBeNull();
	});

	test("several can be chosen from before there is an amount", async () => {
		const { user } = show(VACATION, [CAR, FUND]);
		await user.click(choice("To another Goal"));
		expect(button(/Which Goal/)).toBeVisible();
		expect(screen.queryByText(/^Car: /)).toBeNull();
	});

	test("the only one has no box of its own, with an amount or without", async () => {
		const { user } = show();
		await user.click(choice("To Emergency fund"));
		expect(boxesOf("To Emergency fund")).toBeNull();
		await fill(user, "Amount", "2000");
		expect(boxesOf("To Emergency fund")).toHaveTextContent(/^Emergency fund: /);
		expect(screen.queryByRole("button", { name: /Which Goal/ })).toBeNull();
	});

	test("several: which one, starting at the first of the page", async () => {
		const posts = posting();
		const { user } = show(VACATION, [CAR, FUND]);
		await fill(user, "Amount", "2000");
		await user.click(choice("To another Goal"));
		const which = button(/Which Goal/);
		expect(which).toHaveTextContent("Car");
		await user.click(which);
		await user.click(screen.getByRole("option", { name: "Emergency fund" }));
		expect(screen.getByText(/^Emergency fund: /)).toHaveTextContent("12.0%");
		await user.click(saveButton());
		await waitFor(() => expect(posts).toHaveLength(1));
		expect(posts[0]?.body).toMatchObject({ to: { goalId: FUND.id } });
	});

	test("with no other Goal the choice is left out", () => {
		show(VACATION, [
			goalItem("emergencyFund", { item: { locked: true } }),
			goalItem("vacation", { record: { id: "done", state: "completed" } }),
		]);
		expect(choices()).toEqual([BACK, SPENT]);
	});

	test("one that ended while the dialog was open has to be chosen again", async () => {
		const posts = posting();
		const third = goalItem("vacation", { record: { id: "t", name: "Trek" } });
		const { user, refresh } = show(VACATION, [CAR, FUND, third]);
		await fill(user, "Amount", "2000");
		await user.click(choice("To another Goal"));
		refresh(listOf([VACATION, FUND, third]));
		await user.click(saveButton());
		expect(await screen.findByText("Choose a Goal.")).toBeVisible();
		expect(posts).toHaveLength(0);
		await user.click(button(/Which Goal/));
		await user.click(screen.getByRole("option", { name: "Trek" }));
		expect(screen.queryByText("Choose a Goal.")).toBeNull();
	});
});

describe("when the server says no", () => {
	test("less is in it now: its words, then the new most (BR-F06-25)", async () => {
		const words = "You can take out at most ₹1,000.00 from Vacation.";
		posting(() =>
			refuse(422, "validation_failed", { fields: { amountMinor: words } }),
		);
		const { user, onClose, refresh, queryClient } = show();
		const goals = watched(queryClient, ["goals", "x"], {});
		await fill(user, "Amount", "2000");
		await user.click(saveButton());
		expect(await screen.findByText(words)).toBeVisible();
		await waitFor(() => expect(box("Amount")).toHaveFocus());
		await waitFor(() => expect(goals.fetches()).toBeGreaterThan(0));
		refresh(
			listOf([goalItem("vacation", { money: { progressMinor: 100000 } })]),
		);
		expect(screen.getByText("₹1,000.00 is in Vacation.")).toBeVisible();
		await fill(user, "Amount", "1000.01");
		expect(screen.getByText(words)).toBeVisible();
		await user.click(button("Take all of it"));
		expect(box("Amount")).toHaveValue("1,000.00");
		expect(screen.queryByText(words)).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("pressed again, the old words go, and the line goes once something changes", async () => {
		posting((_body, index) =>
			index === 0 ?
				refuse(422, "validation_failed", {
					fields: { amountMinor: "The server's words." },
				})
			:	Response.error(),
		);
		const { user } = show();
		await fill(user, "Amount", "2000");
		await user.click(saveButton());
		expect(await screen.findByText("The server's words.")).toBeVisible();
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toBeVisible();
		expect(screen.queryByText("The server's words.")).toBeNull();
		await user.click(choice("To Emergency fund"));
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("the Goal was deleted: the dialog says so and keeps what it showed", async () => {
		posting(() => refuse(404, "not_found"));
		const { user, refresh } = show();
		await fill(user, "Amount", "2000");
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"This Goal was deleted on another device.",
		);
		refresh(listOf([FUND]));
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"Take money out of Vacation",
		);
		expect(screen.getByRole("alert")).toBeVisible();
	});

	test("offline the button rests", async () => {
		const posts = posting();
		const { user } = show();
		await fill(user, "Amount", "2000");
		goOffline();
		pressEnter();
		await user.click(saveButton());
		expect(posts).toHaveLength(0);
		expect(screen.getByText("You are offline. Connect to save.")).toBeVisible();
	});
});

// AC-F06-45
describe("Save again after no answer, with another place (D-708)", () => {
	const EARLIER = /^Your earlier try was saved\./;

	test("it was saved as spent: going back to unallocated is not reported as done", async () => {
		spending(NOVEMBER);
		let first: unknown;
		const posts = posting((body, index) => {
			if (index === 0) {
				first = body;
				return Response.error();
			}
			// Every id it names is known, so the server answers with that row alone.
			return index === 1 ?
					ok({
						goals: [],
						transactions: rowsFor(first).slice(0, 1),
						currency: "INR",
					})
				:	wrote(body);
		});
		const { user, onSaved, onClose, queryClient } = show();
		const goals = watched(queryClient, ["goals", "x"], {});
		await fill(user, "Amount", "2000");
		await user.click(choice(SPENT));
		await user.type(payee(), "IndiGo{Escape}");
		await user.click(choice("Food"));
		await user.click(saveButton());
		await screen.findByRole("alert");
		expect(goals.fetches()).toBe(0);
		vi.setSystemTime(new Date("2026-11-02T06:33:00.000Z"));
		await user.click(choice(BACK));
		await user.click(saveButton());
		await waitFor(() =>
			expect(screen.getByRole("alert")).toHaveTextContent(EARLIER),
		);
		// The figures were from before the first Save.
		await waitFor(() => expect(goals.fetches()).toBeGreaterThan(0));
		expect(onSaved).not.toHaveBeenCalled();
		vi.setSystemTime(new Date("2026-11-02T06:34:00.000Z"));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		const id = (index: number) =>
			(posts[index]?.body as GoalTakeOutInput).withdrawalId;
		expect(id(1)).toBe(id(0));
		expect(id(2)).not.toBe(id(0));
	});

	test("it was saved as unallocated: 409 id_conflict says the same", async () => {
		const posts = posting((body, index) => {
			if (index === 0) return Response.error();
			return index === 1 ? refuse(409, "id_conflict") : wrote(body);
		});
		const { user, onClose, queryClient } = show();
		const goals = watched(queryClient, ["goals", "x"], {});
		await fill(user, "Amount", "2000");
		await user.click(saveButton());
		await screen.findByRole("alert");
		await user.click(choice("To Emergency fund"));
		await user.click(saveButton());
		await waitFor(() =>
			expect(screen.getByRole("alert")).toHaveTextContent(EARLIER),
		);
		await waitFor(() => expect(goals.fetches()).toBeGreaterThan(0));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect((posts[2]?.body as GoalTakeOutInput).withdrawalId).not.toBe(
			(posts[1]?.body as GoalTakeOutInput).withdrawalId,
		);
	});
});

test("Take all of it is a quiet, small button", () => {
	show();
	expect(button("Take all of it")).toHaveClass(
		"h-8",
		"border-transparent",
		"text-accent",
	);
});

test("the currency's sign follows the profile's number format", () => {
	show(VACATION, [FUND], {
		...GOLDEN_FORMATS,
		currency: "USD",
		numberLocale: "en-CA",
	});
	const group = box("Amount").parentElement!;
	expect(group.querySelector("[aria-hidden=true]")).toHaveTextContent(/^US\$$/);
});

test("Cancel closes it with nothing sent", async () => {
	const posts = posting();
	const { user, onClose } = show();
	await user.click(button("Cancel"));
	expect(onClose).toHaveBeenCalledOnce();
	expect(posts).toHaveLength(0);
});

test("while it is sent where the money goes cannot be changed", async () => {
	let answer: (response: Response) => void = () => {};
	posting(() => new Promise<Response>((resolve) => (answer = resolve)));
	const { user, onClose } = show();
	await user.type(box("Amount"), "10");
	await user.click(saveButton());
	await waitFor(() => expect(choice(BACK)).toBeDisabled());
	expect(choice(SPENT)).toBeDisabled();
	expect(box("Amount")).toBeDisabled();
	expect(saveButton()).toHaveAttribute("data-pending", "true");
	for (const name of ["Cancel", "Take all of it"])
		expect(button(name)).toHaveAttribute("aria-disabled", "true");
	await user.keyboard("{Escape}");
	expect(onClose).not.toHaveBeenCalled();
	answer(refuse(500, "internal"));
	await waitFor(() => expect(choice(BACK)).toBeEnabled());
});
