import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
	ok,
	refuse,
	resetPageTest,
	route,
	testNetwork,
	watched,
} from "@/hooks/__tests__/helpers";
import { GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { type GoalShareInput, goalShareSchema } from "@/lib/goals/schemas";
import { moved } from "../../lib/__tests__/transactions";
import { ShareOutDialog } from "../ShareOutDialog";
import {
	box,
	button,
	fill,
	freezeNow,
	FUND,
	goOffline,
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

const show = (
	unallocatedAllTimeMinor = 8936300,
	items: GoalItem[] = [VACATION, FUND],
) =>
	showDialog(
		(list, on) => (
			<ShareOutDialog
				list={list}
				formats={GOLDEN_FORMATS}
				{...on}
			/>
		),
		listOf(items, { unallocatedAllTimeMinor }),
	);
const wrote = (body: unknown) => {
	const { items, createdAt } = body as GoalShareInput;
	return ok(
		{
			goals: [],
			transactions: items.map(({ id, goalId, amountMinor }) => ({
				...moved(1, "2026-11-02", amountMinor, goalId),
				id,
				createdAt,
			})),
			currency: "INR",
		},
		201,
	);
};
const posting = (
	answer: (body: unknown, index: number) => Response | Promise<Response> = wrote,
) =>
	route(network, "post", "/api/goals/share", ({ body }, index) =>
		answer(body, index),
	);
const FOR_VACATION = "Amount for Vacation";
const FOR_FUND = "Amount for Emergency fund";
const rows = () =>
	within(screen.getByRole("dialog"))
		.getAllByRole("listitem")
		.map((row) => row.querySelector("p")?.textContent);
const total = (label: string) =>
	screen.getByText(label).parentElement?.querySelector("dd")?.textContent;
const OVER = "This is more than your unallocated savings. You can still save it.";

describe("golden (BR-F06-26, AC-F06-26)", () => {
	test("each Goal starts at its suggestion, with why, and the totals", () => {
		show();
		expect(screen.getByRole("dialog")).toHaveAccessibleName(
			"Share out your savings",
		);
		expect(screen.getByText("Unallocated now").parentElement).toHaveTextContent(
			"Unallocated now ₹89,363.00",
		);
		expect(
			screen
				.getAllByRole("heading", { level: 3 })
				.map((each) => each.textContent),
		).toEqual(["Vacation", "Emergency fund"]);
		expect(box(FOR_VACATION)).toHaveValue("5,000.00");
		expect(box(FOR_FUND)).toHaveValue("5,000.00");
		expect(rows()).toEqual([
			"16.7% →  becomes 33.3% · ₹5,000.00 keeps March on time",
			"10.0% →  becomes 15.0% · your usual month is ₹5,000.00",
		]);
		expect(total("Going to Goals")).toBe("₹10,000.00");
		expect(total("Left unallocated")).toBe("₹79,363.00");
		expect(saveButton()).toHaveTextContent("Add ₹10,000.00 to 2 Goals");
		expect(screen.queryByText(OVER)).toBeNull();
	});

	test("how it looks: the wide dialog, each Goal in its color, a small box with its name hidden", () => {
		show();
		const dialog = screen.getByRole("dialog");
		expect(dialog.closest(".max-w-160")).not.toBeNull();
		const [first] = screen.getAllByRole("listitem");
		expect(first!.querySelector<HTMLElement>(".size-10")!.style.color).toBe(
			"var(--goal-teal)",
		);
		expect(
			first!.querySelector<HTMLElement>("[data-part=fill]")!.style.background,
		).toBe("var(--goal-teal)");
		expect(box(FOR_VACATION).parentElement).toHaveClass("h-9.5");
		expect(screen.getByText(FOR_VACATION).closest(".sr-only")).not.toBeNull();
		expect(button("Clear amounts")).toHaveClass(
			"border-transparent",
			"text-accent",
		);
	});

	test("Cancel closes it with nothing sent", async () => {
		const posts = posting();
		const { user, onClose } = show();
		await user.click(button("Cancel"));
		expect(onClose).toHaveBeenCalledOnce();
		expect(posts).toHaveLength(0);
	});

	test("an amount is written the profile's way once its box is left", async () => {
		const { user } = show();
		await fill(user, FOR_VACATION, "123456.5");
		await user.tab();
		expect(box(FOR_VACATION)).toHaveValue("1,23,456.50");
		expect(box(FOR_FUND)).toHaveValue("5,000.00");
	});

	test("while it is sent nothing can be changed or closed", async () => {
		let answer: (response: Response) => void = () => {};
		const posts = posting(
			() => new Promise<Response>((resolve) => (answer = resolve)),
		);
		const { user, onClose } = show();
		await user.click(saveButton());
		await waitFor(() => expect(box(FOR_VACATION)).toBeDisabled());
		expect(box(FOR_FUND)).toBeDisabled();
		expect(saveButton()).toHaveAttribute("data-pending", "true");
		for (const name of ["Cancel", "Clear amounts"])
			expect(button(name)).toHaveAttribute("aria-disabled", "true");
		await user.keyboard("{Escape}");
		expect(onClose).not.toHaveBeenCalled();
		answer(refuse(500, "internal"));
		await waitFor(() => expect(box(FOR_VACATION)).toBeEnabled());
		expect(posts).toHaveLength(1);
	});

	test("the bar shows what the amount would add", async () => {
		const { user } = show();
		const [first] = screen.getAllByRole("listitem");
		const added = () => first?.querySelector<HTMLElement>('[data-part="added"]');
		expect(added()?.style.width).toBe("16.6%");
		await fill(user, FOR_VACATION, "");
		expect(added()).toBeNull();
	});

	test("6,000.00 unallocated: 5,000.00 and 1,000.00, never more than there is", () => {
		show(600000);
		expect(box(FOR_VACATION)).toHaveValue("5,000.00");
		expect(box(FOR_FUND)).toHaveValue("1,000.00");
		expect(total("Left unallocated")).toBe("₹0.00");
		expect(screen.queryByText(OVER)).toBeNull();
	});

	test("nothing unallocated: every amount is empty and the button rests", async () => {
		const posts = posting();
		const { user } = show(0);
		expect(box(FOR_VACATION)).toHaveValue("");
		expect(box(FOR_VACATION)).toHaveAttribute("placeholder", "0");
		expect(rows()[0]).toBe("16.7% · ₹5,000.00 keeps March on time");
		expect(saveButton()).toHaveTextContent("Add to Goals");
		expect(saveButton()).toHaveAttribute("aria-disabled", "true");
		await user.click(saveButton());
		pressEnter();
		expect(posts).toHaveLength(0);
	});

	test("one paisa is an amount like any other", async () => {
		const posts = posting();
		const { user } = show();
		await fill(user, FOR_FUND, "");
		await fill(user, FOR_VACATION, "0.01");
		expect(rows()[0]).toBe(
			"16.7% →  becomes 16.7% · ₹5,000.00 keeps March on time",
		);
		expect(saveButton()).toHaveTextContent("Add ₹0.01 to 1 Goal");
		await user.click(saveButton());
		await waitFor(() => expect(posts).toHaveLength(1));
	});

	// AC-F06-09
	test.each([
		["84363.00", false, "₹0.00"],
		["84363.01", true, "−₹0.01"],
	])("with %s for Emergency fund the note shows: %s", async (text, over, left) => {
		const { user } = show();
		await fill(user, FOR_FUND, text);
		expect(screen.queryByText(OVER) !== null).toBe(over);
		expect(total("Left unallocated")).toBe(left);
		expect(saveButton()).toBeEnabled();
	});

	test("Clear amounts empties them all", async () => {
		const { user } = show();
		await user.click(button("Clear amounts"));
		expect(box(FOR_VACATION)).toHaveValue("");
		expect(box(FOR_FUND)).toHaveValue("");
		expect(total("Going to Goals")).toBe("₹0.00");
		expect(total("Left unallocated")).toBe("₹89,363.00");
		expect(saveButton()).toHaveTextContent("Add to Goals");
	});

	test("one that ended while the dialog was open leaves it, and the total", () => {
		const { refresh } = show();
		refresh(listOf([VACATION]));
		expect(screen.queryByRole("textbox", { name: FOR_FUND })).toBeNull();
		expect(saveButton()).toHaveTextContent("Add ₹5,000.00 to 1 Goal");
	});
});

describe("saving", () => {
	test("one request with both, which the server's own check takes", async () => {
		const posts = posting();
		const { user, onSaved, onClose, queryClient } = show();
		const goals = watched(queryClient, ["goals", "x"], {});
		const budgets = watched(queryClient, ["budgets", "x"], {});
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		// No expense, so nothing that reads spending is asked again.
		expect(budgets.fetches()).toBe(0);
		expect(posts).toHaveLength(1);
		const body = posts[0]?.body as GoalShareInput;
		expect(goalShareSchema.safeParse(body).error).toBeUndefined();
		expect(
			body.items.map(({ goalId, amountMinor }) => [goalId, amountMinor]),
		).toEqual([
			[VACATION.id, 500000],
			[FUND.id, 500000],
		]);
		expect(new Set(body.items.map((item) => item.id)).size).toBe(2);
		expect(onSaved.mock.calls[0]).toMatchObject([{ kind: "share" }]);
		expect(goals.fetches()).toBeGreaterThan(0);
	});

	test.each(["", "0"])("an amount of %j is not sent", async (empty) => {
		const posts = posting();
		const { user, onClose } = show();
		await fill(user, FOR_VACATION, empty);
		expect(saveButton()).toHaveTextContent("Add ₹5,000.00 to 1 Goal");
		pressEnter();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect((posts[0]?.body as GoalShareInput).items).toMatchObject([
			{ goalId: FUND.id },
		]);
	});

	test("an amount that can't be read stops all of it, and gets the focus", async () => {
		const posts = posting();
		const { user } = show();
		await fill(user, FOR_FUND, "abc");
		await user.click(saveButton());
		expect(
			await screen.findByText("Enter a number, like 1,240.50."),
		).toBeVisible();
		await waitFor(() => expect(box(FOR_FUND)).toHaveFocus());
		expect(box(FOR_VACATION)).toBeValid();
		expect(posts).toHaveLength(0);
	});

	test("the server's message goes under the amount it was about", async () => {
		posting(() =>
			refuse(422, "validation_failed", {
				fields: { "items.0.amountMinor": "The server's words." },
			}),
		);
		const { user } = show();
		// Only Emergency fund is sent, so it is the first item.
		await fill(user, FOR_VACATION, "");
		await user.click(saveButton());
		expect(await screen.findByText("The server's words.")).toBeVisible();
		expect(box(FOR_FUND)).toBeInvalid();
		expect(box(FOR_VACATION)).toBeValid();
		await waitFor(() => expect(box(FOR_FUND)).toHaveFocus());
		await user.click(button("Clear amounts"));
		expect(screen.queryByText("The server's words.")).toBeNull();
	});

	test("pressed again, the old words go, and the line goes once something changes", async () => {
		posting((_body, index) =>
			index === 0 ?
				refuse(422, "validation_failed", {
					fields: { "items.0.amountMinor": "The server's words." },
				})
			:	Response.error(),
		);
		const { user } = show();
		await user.click(saveButton());
		expect(await screen.findByText("The server's words.")).toBeVisible();
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toBeVisible();
		expect(screen.queryByText("The server's words.")).toBeNull();
		await user.type(box(FOR_FUND), "1");
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("one Goal was deleted elsewhere: nothing was added, and it says so", async () => {
		posting(() =>
			refuse(422, "parent_missing", {
				fields: { "items.1.goalId": "Choose a Goal." },
				details: { goalId: FUND.id },
			}),
		);
		const { user, onClose, queryClient } = show();
		const goals = watched(queryClient, ["goals", "x"], {});
		await user.click(saveButton());
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"This Goal was deleted on another device.",
		);
		await waitFor(() => expect(goals.fetches()).toBeGreaterThan(0));
		expect(onClose).not.toHaveBeenCalled();
	});

	test("again after no answer, each Goal keeps its id", async () => {
		const posts = posting((body, index) =>
			index === 0 ? Response.error() : wrote(body),
		);
		const { user, onClose } = show();
		await user.click(saveButton());
		await screen.findByRole("alert");
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		const items = (index: number) =>
			(posts[index]?.body as GoalShareInput).items;
		expect(items(1)).toEqual(items(0));
	});

	test("offline the button rests", async () => {
		const posts = posting();
		const { user } = show();
		goOffline();
		expect(screen.getByText("You are offline. Connect to save.")).toBeVisible();
		await user.click(saveButton());
		pressEnter();
		expect(posts).toHaveLength(0);
	});
});
