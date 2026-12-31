import { screen, waitFor, within } from "@testing-library/react";
import { HttpResponse } from "msw";
import { afterEach, describe, expect, test, vi } from "vitest";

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
import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalList, GoalSummary } from "@/lib/goals/answers";
import { ChooseGoalsDialog } from "../ChooseGoalsDialog";
import { goOffline, listOf, pressEnter, saveButton, showDialog } from "./money";

const network = testNetwork();
afterEach(() => resetPageTest(network, "daybook_view_goals"));

const idOf = (n: number) => `0192f1a0-0000-7000-8001-0000000000f${n}`;
const make = (n: number, name: string, item: Partial<GoalItem> = {}) =>
	goalItem("vacation", {
		item: {
			id: idOf(n),
			name,
			createdAt: `2026-0${n}-05T06:00:00.000Z`,
			...item,
		},
	});
const FUND = make(1, "Emergency fund");
const TRIP = make(2, "Vacation");
const LAPTOP = make(3, "New laptop", { lastAddedOn: null });
const BABY = make(4, "Baby fund", { locked: true });
const SCOOTER = make(5, "Scooter", { locked: true });
const ENDED = make(6, "Road bike", { state: "archived" });
/** In the page's order, which is not the dialog's. */
const FIVE = [SCOOTER, TRIP, LAPTOP, FUND, BABY, ENDED];
/** What `/api/me` holds: the app reads whose session it is from it. */
const ME = { user: { id: "u" } };

const lapsed = (
	items: GoalItem[] = FIVE,
	summary: Partial<GoalSummary> = {},
): GoalList =>
	listOf(items, {
		activeCount: items.filter((goal) => goal.state === "active").length,
		limit: 3,
		lockedCount: items.filter((goal) => goal.locked).length,
		needsChoice: true,
		...summary,
	});
const show = (list = lapsed()) =>
	showDialog(
		(now, { onClose }) => (
			<ChooseGoalsDialog
				list={now}
				formats={GOLDEN_FORMATS}
				onClose={onClose}
			/>
		),
		list,
	);
/** Answers the choice, and records it. */
const choosing = (
	answer: (index: number) => Response | Promise<Response> = () => ok(lapsed()),
) => route(network, "put", "/api/goals/editable", (_seen, index) => answer(index));

const TITLE = "Choose 3 Goals to keep editable";
const dialog = () => screen.getByRole("dialog");
const boxes = () => within(dialog()).queryAllByRole("checkbox");
const pick = (name: string) =>
	within(dialog()).getByRole("checkbox", { name: new RegExp(`^${name} `) });
const picked = () =>
	boxes()
		.filter((each) => (each as HTMLInputElement).checked)
		.map((each) => (each as HTMLInputElement).value);
const count = () => within(dialog()).queryByRole("status");
const rests = () => expect(saveButton()).toHaveAttribute("aria-disabled", "true");
const isReady = () =>
	expect(saveButton()).not.toHaveAttribute("aria-disabled", "true");

describe("what it shows (BR-F06-40)", () => {
	test("every active Goal, oldest first, with what is in it and what becomes of it", () => {
		show();
		expect(dialog()).toHaveAccessibleName(TITLE);
		expect(
			within(dialog()).getByText(
				"Nothing is deleted. The others stay visible but can't change, and you can still archive them and get their money back.",
			),
		).toBeVisible();
		expect(within(dialog()).getByRole("group", { name: TITLE })).toBeVisible();
		expect(boxes().map((each) => each.closest("label")?.textContent)).toEqual([
			"Emergency fund ₹5,000.00 of ₹30,000.00 · last added 15 Oct Stays editable",
			"Vacation ₹5,000.00 of ₹30,000.00 · last added 15 Oct Stays editable",
			"New laptop ₹5,000.00 of ₹30,000.00 · nothing added yet Stays editable",
			"Baby fund ₹5,000.00 of ₹30,000.00 · last added 15 Oct Locked",
			"Scooter ₹5,000.00 of ₹30,000.00 · last added 15 Oct Locked",
		]);
	});

	test("the Goals editable now are checked, and saving them as they are is a choice too", () => {
		show();
		expect(picked()).toEqual([idOf(1), idOf(2), idOf(3)]);
		expect(count()).toHaveTextContent("3 of 3 chosen");
		isReady();
	});

	test("Not now and Save choice, and no Upgrade before M4", async () => {
		const { user, onClose } = show();
		expect(
			within(dialog())
				.getAllByRole("button")
				.map((each) => each.getAttribute("aria-label") ?? each.textContent),
		).toEqual(["Close", "Not now", "Save choice"]);
		await user.click(screen.getByRole("button", { name: "Not now" }));
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("Escape closes it with nothing sent", async () => {
		const { user, onClose } = show();
		await user.click(pick("Vacation"));
		await user.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("with a limit of 1 it asks for one", () => {
		show(
			lapsed([FUND, { ...TRIP, locked: true }], {
				limit: 1,
			}),
		);
		expect(dialog()).toHaveAccessibleName("Choose 1 Goal to keep editable");
		expect(count()).toHaveTextContent("1 of 1 chosen");
	});
});

describe("exactly as many as Free keeps", () => {
	test("one fewer and one more rest Save choice, and the count says how many", async () => {
		const { user } = show();
		await user.click(pick("Vacation"));
		expect(count()).toHaveTextContent("2 of 3 chosen");
		expect(count()).not.toHaveClass("text-neg");
		expect(pick("Vacation").closest("label")).toHaveTextContent(/Locked$/);
		rests();
		await user.click(pick("Scooter"));
		expect(count()).toHaveTextContent("3 of 3 chosen");
		expect(count()).not.toHaveClass("text-neg");
		expect(pick("Scooter").closest("label")).toHaveTextContent(
			/Stays editable$/,
		);
		isReady();
		await user.click(pick("Baby fund"));
		expect(count()).toHaveTextContent("4 of 3 chosen");
		expect(count()).toHaveClass("text-neg");
		rests();
	});

	test("none chosen rests it, and Enter sends nothing", async () => {
		const sent = choosing();
		const { user } = show();
		for (const name of ["Emergency fund", "Vacation", "New laptop"])
			await user.click(pick(name));
		expect(count()).toHaveTextContent("0 of 3 chosen");
		rests();
		pressEnter();
		await user.click(saveButton());
		expect(sent).toHaveLength(0);
	});

	test("by keyboard: Tab to a Goal, Space to choose it", async () => {
		const { user } = show();
		pick("Baby fund").focus();
		await user.keyboard(" ");
		expect(pick("Baby fund")).toBeChecked();
		await user.tab();
		expect(pick("Scooter")).toHaveFocus();
	});
});

describe("the box of a row", () => {
	const mark = (name: string) =>
		pick(name).closest("label")!.querySelector(".lucide-check");

	test("has the check mark only while it is chosen", async () => {
		const { user } = show();
		expect(mark("Vacation")).not.toBeNull();
		expect(mark("Scooter")).toBeNull();
		await user.click(pick("Vacation"));
		await user.click(pick("Scooter"));
		expect(mark("Vacation")).toBeNull();
		expect(mark("Scooter")).not.toBeNull();
	});

	test("has the focus ring when the keyboard reaches it, and only there", async () => {
		const { user } = show();
		const rings = () =>
			boxes()
				.filter((each) =>
					each.closest("label")!.querySelector(".focus-ring"),
				)
				.map((each) => (each as HTMLInputElement).value);
		expect(rings()).toEqual([]);
		pick("Vacation").focus();
		await user.tab();
		expect(rings()).toEqual([idOf(3)]);
	});
});

describe("Save choice (BR-F06-13)", () => {
	test("sends the ids once with a key, then closes; the locks and /api/me are read again", async () => {
		let answer = () => {};
		const gate = new Promise<void>((resolve) => {
			answer = resolve;
		});
		const sent = choosing(async () => {
			await gate;
			return ok(lapsed());
		});
		const { user, onClose, queryClient } = show();
		const me = watched(queryClient, [QUERY_ROOTS.me], ME, async () => ME);
		const dashboard = watched(queryClient, [QUERY_ROOTS.dashboard], {});
		const profile = watched(queryClient, [QUERY_ROOTS.profile], {});
		const rows = watched(queryClient, [QUERY_ROOTS.transactions], {});
		await user.click(pick("New laptop"));
		await user.click(pick("Scooter"));
		await user.dblClick(saveButton());
		pressEnter();
		answer();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent).toHaveLength(1);
		expect(sent[0]?.body).toEqual({ goalIds: [idOf(1), idOf(2), idOf(5)] });
		expect(sent[0]?.headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/);
		expect(sent[0]?.headers.get("if-match")).toBeNull();
		expect(me.fetches()).toBe(1);
		expect(dashboard.fetches()).toBe(1);
		// A choice changes no money and no number of Goals.
		expect(profile.fetches()).toBe(0);
		expect(rows.fetches()).toBe(0);
		for (const each of [me, dashboard, profile, rows]) each.stop();
	});

	test("Enter saves", async () => {
		const sent = choosing();
		const { onClose } = show();
		pressEnter();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[0]?.body).toEqual({ goalIds: [idOf(1), idOf(2), idOf(3)] });
	});

	test("the page has the answer even when reading the Goals again fails", async () => {
		const answer = lapsed(FIVE, { needsChoice: false });
		choosing(() => ok(answer));
		const { user, onClose, queryClient } = show();
		const list = watched(queryClient, goalKeys.list(), lapsed(), async () => {
			throw new Error("offline");
		});
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(list.fetches()).toBeGreaterThan(0);
		expect(queryClient.getQueryData(goalKeys.list())).toEqual(answer);
		list.stop();
	});

	test("while it is sent nothing can be changed or closed", async () => {
		let answer = () => {};
		const gate = new Promise<void>((resolve) => {
			answer = resolve;
		});
		const sent = choosing(async () => {
			await gate;
			return ok(lapsed());
		});
		const { user, onClose } = show();
		// The box itself: dashed while it can't be changed, so that is not told by color alone.
		const square = () =>
			pick("Vacation").closest("label")!.querySelector(".size-4\\.5");
		expect(square()).not.toHaveClass("border-dashed");
		await user.click(saveButton());
		await waitFor(() => expect(sent).toHaveLength(1));
		await waitFor(() => expect(pick("Vacation")).toBeDisabled());
		expect(square()).toHaveClass("border-dashed");
		await user.click(pick("Vacation"));
		await user.keyboard("{Escape}");
		expect(picked()).toHaveLength(3);
		expect(onClose).not.toHaveBeenCalled();
		answer();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
	});

	test.each([
		["no answer", () => HttpResponse.error()],
		["a server error", () => refuse(500, "internal")],
	])(
		"%s: the dialog says so and keeps the picks, and the next press has a new key",
		async (_name, failed) => {
			const sent = choosing((index) =>
				index === 0 ? failed() : ok(lapsed()),
			);
			const { user, onClose } = show();
			await user.click(pick("New laptop"));
			await user.click(pick("Scooter"));
			await user.click(saveButton());
			expect(await within(dialog()).findByRole("alert")).toHaveTextContent(
				"Your choice could not be saved. Check your connection and try again.",
			);
			expect(picked()).toEqual([idOf(1), idOf(2), idOf(5)]);
			expect(onClose).not.toHaveBeenCalled();
			await user.click(saveButton());
			await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
			const keys = sent.map(({ headers }) => headers.get("idempotency-key"));
			expect(new Set(keys).size).toBe(2);
			expect(sent[1]?.body).toEqual(sent[0]?.body);
		},
	);

	test("the line goes with the next pick", async () => {
		choosing(() => refuse(500, "internal"));
		const { user } = show();
		await user.click(saveButton());
		await within(dialog()).findByRole("alert");
		await user.click(pick("Vacation"));
		expect(within(dialog()).queryByRole("alert")).toBeNull();
	});

	test("a 401 is the app's to answer: no line, and it stays open", async () => {
		const sent = choosing(() => refuse(401, "unauthenticated"));
		const { user, onClose } = show();
		await user.click(saveButton());
		await waitFor(() => expect(sent).toHaveLength(1));
		await waitFor(isReady);
		expect(within(dialog()).queryByRole("alert")).toBeNull();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("offline it rests, with the note, and the picks can still change", async () => {
		const sent = choosing();
		const { user } = show();
		goOffline();
		expect(
			within(dialog()).getByText("You are offline. Connect to save."),
		).toBeVisible();
		rests();
		pressEnter();
		await user.click(pick("Vacation"));
		expect(picked()).toHaveLength(2);
		expect(sent).toHaveLength(0);
	});
});

describe("when the Goals change while it is open (D-711)", () => {
	const without = (...gone: GoalItem[]) =>
		FIVE.filter((goal) => !gone.includes(goal));
	const FOURTH = make(7, "Camera", { locked: true });

	// AC-F06-52
	test("a chosen Goal archived elsewhere: the server refuses, the page reads again, one pick is missing", async () => {
		choosing(() =>
			refuse(422, "validation_failed", {
				fields: { goalIds: "Choose exactly 3 Goals." },
			}),
		);
		const { user, onClose, refresh, queryClient } = show();
		const list = watched(queryClient, goalKeys.list(), lapsed());
		await user.click(saveButton());
		expect(await within(dialog()).findByRole("alert")).toHaveTextContent(
			"Choose exactly 3 Goals.",
		);
		await waitFor(() => expect(list.fetches()).toBe(1));
		list.stop();
		refresh(lapsed([...without(TRIP), { ...TRIP, state: "archived" }]));
		expect(boxes()).toHaveLength(4);
		expect(picked()).toEqual([idOf(1), idOf(3)]);
		expect(count()).toHaveTextContent("2 of 3 chosen");
		rests();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("the picks stay when the locks moved, and only Goals that are there are sent", async () => {
		const sent = choosing();
		const { user, refresh, onClose } = show();
		await user.click(pick("New laptop"));
		await user.click(pick("Scooter"));
		refresh(
			lapsed([...without(TRIP, LAPTOP), { ...LAPTOP, locked: true }, FOURTH]),
		);
		expect(picked()).toEqual([idOf(1), idOf(5)]);
		expect(pick("Camera")).not.toBeChecked();
		await user.click(pick("Camera"));
		isReady();
		await user.click(saveButton());
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
		expect(sent[0]?.body).toEqual({ goalIds: [idOf(1), idOf(5), idOf(7)] });
	});

	test("nothing locked any more: it says so in place of the list, and only closes", async () => {
		const sent = choosing();
		const { user, refresh, onClose } = show();
		refresh(lapsed([FUND, TRIP, LAPTOP], { needsChoice: false }));
		expect(within(dialog()).getByRole("alert")).toHaveTextContent(
			"Every Goal is editable, so there's nothing to choose.",
		);
		expect(boxes()).toHaveLength(0);
		expect(count()).toBeNull();
		rests();
		pressEnter();
		expect(sent).toHaveLength(0);
		await user.click(screen.getByRole("button", { name: "Not now" }));
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("Premium came back: the same, under the title it opened with", () => {
		const { refresh } = show();
		refresh(lapsed(FIVE, { limit: null, lockedCount: 0 }));
		expect(dialog()).toHaveAccessibleName(TITLE);
		expect(within(dialog()).getByRole("alert")).toHaveTextContent(
			"Every Goal is editable, so there's nothing to choose.",
		);
		rests();
	});
});

test("a name of 60 characters with no space stays whole", () => {
	const name = "x".repeat(60);
	show(lapsed([{ ...FUND, name }, TRIP, LAPTOP, BABY]));
	expect(within(dialog()).getByText(name)).toHaveClass("wrap-anywhere");
	expect(vi.isFakeTimers()).toBe(false);
});
