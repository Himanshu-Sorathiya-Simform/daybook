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
import type { GoalItem, GoalSummary } from "@/lib/goals/answers";
import type { Transaction } from "@/lib/transactions/model";
import {
	type TransactionCreateInput,
	transactionCreateSchema,
} from "@/lib/transactions/schemas";
import { moved, pageOf } from "../../lib/__tests__/transactions";
import { AddMoneyDialog } from "../AddMoneyDialog";
import {
	box,
	button,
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

function show(
	goal: GoalItem = VACATION,
	{
		summary = {},
		rows = () => ok(pageOf([moved(1, "2026-10-15", 300000)])),
		formats = GOLDEN_FORMATS,
	}: {
		summary?: Partial<GoalSummary>;
		rows?: () => Response | Promise<Response>;
		formats?: typeof GOLDEN_FORMATS;
	} = {},
) {
	const reads = route(network, "get", "/api/transactions", rows);
	const view = showDialog(
		(list, on) => (
			<AddMoneyDialog
				goal={goal}
				list={list}
				formats={formats}
				firstDayOfWeek="monday"
				{...on}
			/>
		),
		listOf([goal, FUND], summary),
	);
	return { ...view, reads };
}
/** The server's answer: the row it was asked for. */
const wrote = (body: unknown, over: Partial<Transaction> = {}) => {
	const { id, amountMinor, createdAt } = body as TransactionCreateInput;
	return ok(
		{
			...moved(1, "2026-11-02", amountMinor),
			id,
			createdAt,
			...over,
			currency: "INR",
		},
		201,
	);
};
const posting = (
	answer: (body: unknown, index: number) => Response | Promise<Response> = (
		body,
	) => wrote(body),
) =>
	route(network, "post", "/api/transactions", ({ body }, index) =>
		answer(body, index),
	);
const chips = () =>
	screen.queryAllByRole("radio").map((chip) => chip.textContent.trim());
const MORE = "Change date or add a note";
const EARLIER =
	"Your earlier try was saved. Check the amounts, and save again only if you want this as well.";

describe("Add money to golden Vacation (BR-F06-24)", () => {
	test("the amount starts at the suggestion, focused, and says what it changes", async () => {
		show();
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"Add money to Vacation",
		);
		expect(box("Amount")).toHaveFocus();
		expect(box("Amount")).toHaveValue("5,000.00");
		expect(changes()).toEqual([
			line("Vacation", "₹5,000.00 · 16.7%", "₹10,000.00 · 33.3%"),
			line("Needed to make March", "₹6,250.00 a month", "₹5,000.00 a month"),
			line("Unallocated savings", "₹89,363.00", "₹84,363.00"),
		]);
		expect(screen.getByText("Today, 2 Nov")).toBeVisible();
		expect(saveButton()).toHaveTextContent("Add ₹5,000.00");
		expect(screen.queryByRole("status")).toBeNull();
		await waitFor(() =>
			expect(chips()).toEqual([
				"₹5,000.00 keeps March on time",
				"₹3,000.00 like last time",
				"₹25,000.00 finishes it",
			]),
		);
	});

	test("the arrow is not read out: becomes is", () => {
		show();
		for (const arrow of screen.getAllByText("→"))
			expect(arrow).toHaveAttribute("aria-hidden", "true");
		expect(screen.getAllByText("becomes")[0]).toHaveClass("sr-only");
	});

	test("a quick amount fills the box, and the one that is in it is chosen", async () => {
		const { user } = show();
		const finishes = screen.getByRole("radio", { name: /finishes it/ });
		expect(screen.getByRole("radio", { name: /keeps March/ })).toBeChecked();
		await user.click(finishes);
		expect(box("Amount")).toHaveValue("25,000.00");
		expect(finishes).toBeChecked();
		expect(changes()?.[1]).toBe(
			line("Needed to make March", "₹6,250.00 a month", "Target reached"),
		);
		expect(saveButton()).toHaveTextContent("Add ₹25,000.00");
		await fill(user, "Amount", "1234");
		for (const chip of screen.getAllByRole("radio"))
			expect(chip).not.toBeChecked();
	});

	test("the last contribution is left out while it loads and when it failed", async () => {
		const { reads } = show(VACATION, { rows: () => refuse(500, "internal") });
		await waitFor(() => expect(reads).toHaveLength(1));
		expect(chips()).toHaveLength(2);
		expect(saveButton()).toBeEnabled();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("a Goal that has its target starts empty, with no quick amounts", () => {
		show(goalItem("vacation", { money: { progressMinor: 3000000 } }));
		expect(box("Amount")).toHaveValue("");
		expect(chips()).toEqual([]);
		expect(screen.queryByRole("radiogroup")).toBeNull();
		expect(changes()).toBeNull();
		expect(saveButton()).toHaveTextContent("Add money");
	});

	test("nothing unallocated: the note waits for an amount", async () => {
		const { user } = show(VACATION, { summary: { unallocatedAllTimeMinor: 0 } });
		const note = () => screen.queryByText(/^This is more than your unallocated/);
		await user.clear(box("Amount"));
		expect(note()).toBeNull();
		await user.type(box("Amount"), "0.01");
		expect(note()).toBeVisible();
	});

	test("a Goal that never had money has one quick amount", () => {
		show(
			goalItem("emergencyFund", {
				money: { progressMinor: 0, recentMonthsMinor: [0, 0, 0] },
			}),
		);
		expect(box("Amount")).toHaveValue("");
		expect(
			within(screen.getByRole("radiogroup", { name: "Quick amounts" }))
				.getAllByRole("radio")
				.map((chip) => chip.textContent),
		).toEqual(["₹1,00,000.00 finishes it"]);
	});

	// AC-F06-09
	test.each([
		["89363.00", false],
		["89363.01", true],
	])(
		"%s: the over-saving note shows: %s, and it can be saved",
		async (text, over) => {
			const posts = posting();
			const { user, onClose } = show();
			await fill(user, "Amount", text);
			const note = screen.queryByText(
				"This is more than your unallocated savings of ₹89,363.00. You can still save it.",
			);
			expect(note !== null).toBe(over);
			await user.click(saveButton());
			await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
			expect(posts).toHaveLength(1);
		},
	);

	test("the amount is written the profile's way once its box is left", async () => {
		const { user } = show();
		await fill(user, "Amount", "123456.5");
		await user.tab();
		expect(box("Amount")).toHaveValue("1,23,456.50");
		await fill(user, "Amount", "abc");
		await user.tab();
		expect(box("Amount")).toHaveValue("abc");
	});
});

describe("the date and the note", () => {
	test("the button that shows them is a quiet, small one", () => {
		show();
		expect(button(MORE)).toHaveClass("h-8", "border-transparent", "text-accent");
	});

	test("the calendar marks today, ends on it, starts on Monday and says what can be chosen", async () => {
		const { user } = show();
		await user.click(button(MORE));
		await user.click(button(/^Date/));
		expect(
			screen.getByRole("dialog", { name: "Choose a date" }),
		).toHaveAccessibleDescription(
			"You can choose today or one of the 10 days before. Arrow keys move, Enter picks.",
		);
		expect(button(/November 2,/)).not.toHaveAttribute("aria-disabled");
		expect(button(/November 3,/)).toHaveAttribute("aria-disabled", "true");
		expect(button(/November 2,/)).toHaveClass("ring-accent");
		expect(button(/November 1,/)).not.toHaveClass("ring-accent");
		expect(
			screen.getAllByRole("columnheader", { hidden: true })[0],
		).toHaveTextContent(/^M/);
	});

	test("the note is optional, holds several lines and counts what is typed", async () => {
		const { user } = show();
		await user.click(button(MORE));
		const note = box(/Note/);
		expect(note.tagName).toBe("TEXTAREA");
		expect(screen.getByText("(optional)")).toBeVisible();
		expect(note).toHaveAccessibleDescription(
			/Only shown in the details\. Line breaks are fine\./,
		);
		await user.type(note, "ab{Enter}c");
		expect(note).toHaveValue("ab\nc");
		expect(screen.getByText("4 / 500")).toBeVisible();
	});

	test("a note that is refused says so under its box", async () => {
		posting(() =>
			refuse(422, "validation_failed", {
				fields: { note: "The server's note words." },
			}),
		);
		const { user } = show();
		await user.click(saveButton());
		await screen.findByText("The server's note words.");
		expect(box(/Note/)).toHaveAccessibleDescription(/The server's note words\./);
		expect(box(/Note/)).toBeInvalid();
	});

	test("they show on request, with the date focused", async () => {
		const { user } = show();
		expect(screen.queryByRole("textbox", { name: /Note/ })).toBeNull();
		await user.click(button(MORE));
		const date = button(/^Date/);
		expect(date).toHaveFocus();
		expect(date).toHaveTextContent("Today, 2 Nov");
		expect(date).toHaveAccessibleDescription(
			"Today or one of the 10 days before.",
		);
		expect(box(/Note/)).toHaveValue("");
		expect(screen.getByText("0 / 500")).toBeVisible();
		expect(screen.queryByRole("button", { name: MORE })).toBeNull();
	});

	test("the chosen day and the note are sent, at the current time", async () => {
		const posts = posting();
		const { user, onClose } = show();
		await user.click(button(MORE));
		await user.click(button(/^Date/));
		await user.click(button(/Previous/));
		// The calendar has the 11 days and no others.
		expect(button(/October 23,/)).toBeEnabled();
		expect(button(/October 22,/)).toHaveAttribute("aria-disabled", "true");
		await user.click(button(/October 30,/));
		expect(button(/^Date/)).toHaveTextContent("Fri, 30 Oct");
		await user.type(box(/Note/), " Bonus ");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(posts[0]?.body).toMatchObject({
			occurredAt: "2026-10-30T06:30:00Z",
			occurredOn: "2026-10-30",
			note: " Bonus ",
		});
	});

	test("a day that is no longer allowed gets the message and the focus", async () => {
		const posts = posting();
		const { user } = show();
		await user.click(button(MORE));
		await user.click(button(/^Date/));
		await user.click(button(/Previous/));
		await user.click(button(/October 23,/));
		// Midnight passed in India while the dialog was open.
		vi.setSystemTime(new Date("2026-11-02T18:31:00.000Z"));
		await user.click(saveButton());
		expect(
			await screen.findByText("Choose today or one of the 10 days before."),
		).toBeVisible();
		expect(button(/^Date/)).toHaveFocus();
		expect(posts).toHaveLength(0);
	});

	test("today chosen again means the day it is saved", async () => {
		const posts = posting();
		const { user } = show();
		await user.click(button(MORE));
		await user.click(button(/^Date/));
		await user.click(button(/November 1,/));
		expect(button(/^Date/)).toHaveTextContent("Yesterday, 1 Nov");
		await user.click(button(/^Date/));
		await user.click(button(/November 2,/));
		// Midnight passed in India while the dialog was open.
		vi.setSystemTime(new Date("2026-11-02T18:31:00.000Z"));
		await user.click(saveButton());
		await waitFor(() => expect(posts).toHaveLength(1));
		expect(posts[0]?.body).toMatchObject({ occurredOn: "2026-11-03" });
	});

	test("a message under a hidden box opens it", async () => {
		posting(() =>
			refuse(422, "date_out_of_window", {
				fields: { occurredOn: "The server's date words." },
			}),
		);
		const { user } = show();
		await user.click(saveButton());
		expect(await screen.findByText("The server's date words.")).toBeVisible();
		expect(button(/^Date/)).toBeVisible();
	});
});

describe("saving", () => {
	test("one contribution the server's own check takes, then the page hears of it", async () => {
		const posts = posting();
		const { user, onClose, onSaved, queryClient } = show();
		const goals = watched(queryClient, ["goals", "x"], {});
		const budgets = watched(queryClient, ["budgets", "x"], {});
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		// No expense, so nothing that reads spending is asked again.
		expect(budgets.fetches()).toBe(0);
		expect(posts).toHaveLength(1);
		const body = posts[0]?.body as TransactionCreateInput;
		expect(transactionCreateSchema.safeParse(body).error).toBeUndefined();
		expect(body).toMatchObject({
			type: "goal_contribution",
			amountMinor: 500000,
			currency: "INR",
			occurredAt: "2026-11-02T06:30:00.000Z",
			occurredOn: "2026-11-02",
			goalId: VACATION.id,
		});
		expect(posts[0]?.headers.get("if-match")).toBeNull();
		expect(posts[0]?.headers.get("idempotency-key")).toBeTruthy();
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			kind: "add",
			before: VACATION,
			saved: expect.objectContaining({ id: body.id }) as Transaction,
		});
		expect(goals.fetches()).toBeGreaterThan(0);
	});

	test("Enter saves", async () => {
		const posts = posting();
		const { onClose } = show();
		pressEnter();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(posts).toHaveLength(1);
	});

	test("while it is sent the quick amounts and the way to the date rest", async () => {
		let answer: (response: Response) => void = () => {};
		posting(() => new Promise<Response>((resolve) => (answer = resolve)));
		const { user } = show();
		await user.click(saveButton());
		await waitFor(() => expect(box("Amount")).toBeDisabled());
		for (const chip of screen.getAllByRole("radio")) expect(chip).toBeDisabled();
		expect(button(MORE)).toHaveAttribute("aria-disabled", "true");
		answer(refuse(500, "internal"));
		await waitFor(() => expect(box("Amount")).toBeEnabled());
		await user.click(button(MORE));
		await user.click(saveButton());
		await waitFor(() => expect(box("Amount")).toBeDisabled());
		expect(button(/^Date/)).toBeDisabled();
		expect(box(/Note/)).toBeDisabled();
		answer(refuse(500, "internal"));
		await waitFor(() => expect(box("Amount")).toBeEnabled());
	});

	test("the currency's sign follows the profile's number format", () => {
		show(VACATION, {
			formats: { ...GOLDEN_FORMATS, currency: "USD", numberLocale: "en-CA" },
		});
		const group = box("Amount").parentElement!;
		expect(group.querySelector("[aria-hidden=true]")).toHaveTextContent(
			/^US\$$/,
		);
	});

	test("pressed twice, it goes once, and nothing can be changed meanwhile", async () => {
		const posts = posting(async (body) => {
			await delay(40);
			return wrote(body);
		});
		const { user, onClose } = show();
		pressEnter();
		pressEnter();
		await waitFor(() => expect(box("Amount")).toBeDisabled());
		expect(button("Cancel")).toHaveAttribute("aria-disabled", "true");
		await user.keyboard("{Escape}");
		expect(onClose).not.toHaveBeenCalled();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(posts).toHaveLength(1);
	});

	test.each([
		["", "Enter an amount."],
		["0", "Enter an amount above zero."],
		["1.234", "Use at most 2 decimal places."],
		["abc", "Enter a number, like 1,240.50."],
	])("%j is refused on Save, with the focus on it", async (text, message) => {
		const posts = posting();
		const { user } = show();
		await fill(user, "Amount", text);
		// Not while it is typed.
		expect(screen.queryByText(message)).toBeNull();
		expect(changes()).toBeNull();
		await user.click(saveButton());
		expect(await screen.findByText(message)).toBeVisible();
		await waitFor(() => expect(box("Amount")).toHaveFocus());
		expect(posts).toHaveLength(0);
		// From then on it follows the typing.
		await fill(user, "Amount", "5");
		expect(screen.queryByText(message)).toBeNull();
	});

	test("the largest amount goes, and one more does not", async () => {
		const posts = posting();
		const { user } = show();
		await fill(user, "Amount", "1000000000");
		await user.click(saveButton());
		await waitFor(() => expect(box("Amount")).toBeInvalid());
		expect(posts).toHaveLength(0);
		await fill(user, "Amount", "999999999.99");
		await user.click(saveButton());
		await waitFor(() => expect(posts).toHaveLength(1));
		expect(posts[0]?.body).toMatchObject({ amountMinor: 99_999_999_999 });
	});

	test("the server's message goes under the amount until it changes", async () => {
		posting(() =>
			refuse(422, "validation_failed", {
				fields: { amountMinor: "The server's words." },
			}),
		);
		const { user, onClose } = show();
		await user.click(saveButton());
		expect(await screen.findByText("The server's words.")).toBeVisible();
		await waitFor(() => expect(box("Amount")).toHaveFocus());
		// It is about the amount alone, so the date stays put away.
		expect(button(MORE)).toBeVisible();
		expect(onClose).not.toHaveBeenCalled();
		await user.type(box("Amount"), "1");
		expect(screen.queryByText("The server's words.")).toBeNull();
	});

	test.each([
		[
			"the Goal ended elsewhere",
			() => refuse(422, "goal_read_only", { message: "It ended." }),
			"It ended.",
			true,
		],
		[
			"the Goal is gone",
			() =>
				refuse(422, "parent_missing", {
					fields: { goalId: "Choose a Goal." },
				}),
			"This Goal was deleted on another device.",
			true,
		],
		[
			"no answer",
			() => Response.error(),
			"The Goal could not be saved. Check your connection and try again. Your changes are still here.",
			false,
		],
		[
			"a 500",
			() => refuse(500, "internal"),
			"The Goal could not be saved. Check your connection and try again. Your changes are still here.",
			false,
		],
	])(
		"%s: the dialog says so and stays, and the page is read again: %#",
		async (_name, answer, message, isStale) => {
			posting(answer);
			const { user, onClose, onSaved, queryClient } = show();
			const goals = watched(queryClient, ["goals", "x"], {});
			await user.click(saveButton());
			expect(await screen.findByRole("alert")).toHaveTextContent(message);
			expect(box("Amount")).toHaveValue("5,000.00");
			expect(onClose).not.toHaveBeenCalled();
			expect(onSaved).not.toHaveBeenCalled();
			await waitFor(() => expect(goals.fetches() > 0).toBe(isStale));
			// The line goes once something changes.
			await user.type(box("Amount"), "1");
			expect(screen.queryByRole("alert")).toBeNull();
		},
	);

	// The profile's currency lock counts Goals, so only a deleted Goal concerns it (BR-F02-14).
	// With a Goal still there, what is behind can be anything, so Budgets are read again too.
	test.each([
		["deleted", "parent_missing", true],
		["ended", "goal_read_only", false],
	])(
		"a Goal %s elsewhere: the profile is read again: %#",
		async (_name, code, isRead) => {
			posting(() => refuse(422, code, { message: "It ended." }));
			const { user, queryClient } = show();
			const goals = watched(queryClient, ["goals", "x"], {});
			const profile = watched(queryClient, ["profile", "x"], {});
			const budgets = watched(queryClient, ["budgets", "x"], {});
			await user.click(saveButton());
			await screen.findByRole("alert");
			await waitFor(() => expect(goals.fetches()).toBeGreaterThan(0));
			expect(profile.fetches() > 0).toBe(isRead);
			expect(budgets.fetches() > 0).toBe(!isRead);
		},
	);

	test("offline the button rests, with the reason", async () => {
		const posts = posting();
		const { user } = show();
		goOffline();
		expect(screen.getByText("You are offline. Connect to save.")).toBeVisible();
		await user.click(saveButton());
		pressEnter();
		expect(posts).toHaveLength(0);
	});

	test("Cancel sends nothing", async () => {
		const posts = posting();
		const { user, onClose, onSaved } = show();
		await user.click(button("Cancel"));
		expect(onClose).toHaveBeenCalledOnce();
		expect(onSaved).not.toHaveBeenCalled();
		expect(posts).toHaveLength(0);
	});
});

describe("Save again after no answer (BR-F06-44, D-708)", () => {
	const idOf = (seen: { body: unknown } | undefined) =>
		(seen?.body as TransactionCreateInput).id;

	test("the same values have the same id, so the money moves once", async () => {
		let first: unknown;
		const posts = posting((body, index) => {
			if (index === 0) {
				first = body;
				return Response.error();
			}
			// The first press got through: its row is the answer.
			return wrote(first);
		});
		const { user, onClose, onSaved } = show();
		await user.click(saveButton());
		await screen.findByRole("alert");
		vi.setSystemTime(new Date("2026-11-02T06:33:00.000Z"));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(idOf(posts[1])).toBe(idOf(posts[0]));
		expect(posts[1]?.headers.get("idempotency-key")).not.toBe(
			posts[0]?.headers.get("idempotency-key"),
		);
		expect(onSaved).toHaveBeenCalledOnce();
	});

	test("changed values: it says the first was saved, and the next Save is a new one", async () => {
		let first: unknown;
		const posts = posting((body, index) => {
			if (index === 0) {
				first = body;
				return Response.error();
			}
			return wrote(index === 1 ? first : body);
		});
		const { user, onClose, onSaved } = show();
		await user.click(saveButton());
		await screen.findByRole("alert");
		vi.setSystemTime(new Date("2026-11-02T06:33:00.000Z"));
		await fill(user, "Amount", "3000");
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(EARLIER);
		expect(onSaved).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
		expect(box("Amount")).toHaveValue("3,000.00");
		vi.setSystemTime(new Date("2026-11-02T06:34:00.000Z"));
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(idOf(posts[2])).not.toBe(idOf(posts[0]));
		expect(onSaved).toHaveBeenCalledOnce();
	});

	test("changed values, and the first never arrived: it is simply saved", async () => {
		posting((body, index) => (index === 0 ? Response.error() : wrote(body)));
		const { user, onClose, onSaved } = show();
		await user.click(saveButton());
		await screen.findByRole("alert");
		vi.setSystemTime(new Date("2026-11-02T06:33:00.000Z"));
		await fill(user, "Amount", "3000");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(onSaved.mock.calls[0]).toMatchObject([
			{ saved: { amountMinor: 300000 } },
		]);
	});
});

test("a refetch while it is open shows in the figures, and leaves the amount alone", async () => {
	const { user, refresh } = show();
	await fill(user, "Amount", "1000");
	refresh(
		listOf([goalItem("vacation", { money: { progressMinor: 600000 } })], {
			unallocatedAllTimeMinor: 50000,
		}),
	);
	expect(box("Amount")).toHaveValue("1000");
	expect(changes()?.[0]).toBe(
		line("Vacation", "₹6,000.00 · 20.0%", "₹7,000.00 · 23.3%"),
	);
	expect(
		screen.getByText(
			"This is more than your unallocated savings of ₹500.00. You can still save it.",
		),
	).toBeVisible();
});
