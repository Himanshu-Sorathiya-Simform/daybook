import { onlineManager } from "@tanstack/react-query";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay } from "msw";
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
	watched,
} from "@/hooks/__tests__/helpers";
import { goalKeys } from "@/lib/api/goals";
import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalSummary } from "@/lib/goals/answers";
import {
	type GoalCreateInput,
	goalCreateSchema,
	goalEditSchema,
} from "@/lib/goals/schemas";
import { isUuidV7 } from "@/lib/ids";
import { goalIdeas } from "../../lib/ideas";
import { GoalFormDialog, type GoalFormDialogProps } from "../GoalFormDialog";

const network = testNetwork();
afterEach(() => resetPageTest(network, "daybook_view_goals"));

const VACATION = goalItem("vacation");
const FUND = goalItem("emergencyFund");
const written = (goal = VACATION) => ({ goal, transactions: [], currency: "INR" });

function show({
	summary = {},
	wide = true,
	...props
}: Partial<Omit<GoalFormDialogProps, "list">> & {
	summary?: Partial<GoalSummary>;
	/** The window is 768 px or wider. */
	wide?: boolean;
} = {}) {
	media({ wide });
	const onClose = vi.fn();
	const onSaved = vi.fn();
	const onLimit = vi.fn();
	const queryClient = testClient();
	const list = {
		...GOLDEN_GOAL_LIST,
		summary: { ...GOLDEN_GOAL_LIST.summary, ...summary },
	};
	const ui = (goal: GoalFormDialogProps["goal"]) => (
		<AppProviders
			navigate={vi.fn()}
			queryClient={queryClient}
		>
			<GoalFormDialog
				formats={GOLDEN_FORMATS}
				firstDayOfWeek="monday"
				onClose={onClose}
				onSaved={onSaved}
				onLimit={onLimit}
				{...props}
				goal={goal}
				list={list}
			/>
		</AppProviders>
	);
	const view = render(ui(props.goal ?? null));
	return {
		onClose,
		onSaved,
		onLimit,
		queryClient,
		/** The page hands the dialog a newer copy of its Goal. */
		refresh: (goal: GoalFormDialogProps["goal"]) => view.rerender(ui(goal)),
		user: userEvent.setup(),
	};
}
type User = ReturnType<typeof userEvent.setup>;

const box = (name: string | RegExp) => screen.getByRole("textbox", { name });
const fill = async (user: User, name: string | RegExp, text: string) => {
	await user.clear(box(name));
	if (text !== "") await user.type(box(name), text);
};
const plan = (name: string) => screen.getByRole("radio", { name });
const dateButton = () => screen.getByRole("button", { name: /Reach it by/ });
const save = (user: User) =>
	user.click(screen.getByRole("button", { name: /Create Goal|Save changes/ }));
const dialog = () => screen.getByRole("dialog", { name: /New Goal|^Edit / });
const NAME = "What are you saving for?";
const OPENING = /Already saved some\?/;

describe("New Goal (BR-F06-27)", () => {
	test("what it asks for, with the name focused", () => {
		show();
		expect(dialog()).toHaveAccessibleName("New Goal");
		expect(box(NAME)).toHaveFocus();
		expect(box(NAME)).toHaveAttribute(
			"placeholder",
			"Vacation, car, emergency fund…",
		);
		expect(
			screen.getByText("Icon and color are suggested from the name."),
		).toBeVisible();
		expect(
			screen.getByRole("radiogroup", { name: "How do you want to plan it?" }),
		).toBeVisible();
		expect(plan("By a date")).toBeChecked();
		expect(plan("By a monthly amount")).not.toBeChecked();
		expect(plan("No plan")).not.toBeChecked();
		expect(dateButton()).toHaveTextContent("31 May 2027");
		expect(
			screen.getByText(
				"Added today from your unallocated savings, ₹89,363.00.",
			),
		).toBeVisible();
		expect(screen.getByRole("button", { name: "Create Goal" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
		// No meaning before a target, no "Was" and no warning.
		expect(screen.queryByRole("status")).toBeNull();
		expect(screen.queryByText(/^Was /)).toBeNull();
	});

	test("nothing unallocated: the hint has no figure", () => {
		show({ summary: { unallocatedAllTimeMinor: 0 } });
		expect(
			screen.getByText("Added today from your unallocated savings."),
		).toBeVisible();
	});

	test("below 768 px the second plan is By amount", () => {
		show({ wide: false });
		expect(plan("By amount")).toBeInTheDocument();
		expect(
			screen.queryByRole("radio", { name: "By a monthly amount" }),
		).toBeNull();
	});

	test("one POST with a Goal the schema takes, then the page hears of it", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(written(), 201));
		const { user, onClose, onSaved } = show();
		await user.type(box(NAME), "New laptop");
		await fill(user, "Target", "80000");
		await fill(user, OPENING, "5000");
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(posts).toHaveLength(1);
		const body = posts[0]?.body as GoalCreateInput;
		expect(goalCreateSchema.safeParse(body).error).toBeUndefined();
		expect(body).toMatchObject({
			name: "New laptop",
			targetMinor: 8000000,
			currency: "INR",
			targetDate: "2027-05-31",
			icon: "laptop",
			color: "purple",
			opening: { amountMinor: 500000 },
		});
		expect(body.id).not.toBe(body.opening?.id);
		expect(isUuidV7(posts[0]?.headers.get("idempotency-key") ?? "")).toBe(true);
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			kind: "create",
			saved: written(),
		});
	});

	// A browser submits on Enter in a field when the form has a submit button of its own, which
	// user-event does not play out for a button in the footer, so the test reads the wiring.
	test("the save button is the form's own, so Enter in a box saves", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(written(), 201));
		const { user, onClose } = show();
		const button = screen.getByRole<HTMLButtonElement>("button", {
			name: "Create Goal",
		});
		expect(button).toHaveAttribute("type", "submit");
		expect(button.form).toBe(screen.getByRole("form"));
		await user.type(box(NAME), "Car");
		await user.type(box("Target"), "100");
		fireEvent.submit(screen.getByRole("form"));
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(posts).toHaveLength(1);
	});

	test("it waits for the page's figures before it closes", async () => {
		route(network, "post", "/api/goals", () => ok(written(), 201));
		const { user, onClose, queryClient } = show();
		let answer = () => {};
		const list = watched(
			queryClient,
			goalKeys.list(),
			GOLDEN_GOAL_LIST,
			() => new Promise((done) => (answer = () => done(GOLDEN_GOAL_LIST))),
		);
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "100");
		await save(user);
		await waitFor(() => expect(list.fetches()).toBe(1));
		expect(onClose).not.toHaveBeenCalled();
		act(() => answer());
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		list.stop();
	});

	test("Cancel, Escape and Close send nothing", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(written(), 201));
		const { user, onClose } = show();
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		await user.keyboard("{Escape}");
		await user.click(screen.getByRole("button", { name: "Close" }));
		expect(onClose).toHaveBeenCalledTimes(3);
		expect(posts).toHaveLength(0);
	});

	test("an idea's values, its note, and an icon that a new name leaves", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(written(), 201));
		const [fund] = goalIdeas({ spentMonthlyMinor: 2960850 }, GOLDEN_FORMATS);
		const { user, onClose } = show({ preset: fund!.preset });
		const note =
			"You spend about ₹29,608.50 a month. This is 3 months, rounded up.";
		expect(box(NAME)).toHaveValue("Emergency fund");
		expect(box("Target")).toHaveValue("90,000.00");
		expect(plan("No plan")).toBeChecked();
		expect(screen.getByText(note)).toBeVisible();
		expect(screen.queryByText(/are suggested from the name/)).toBeNull();
		await fill(user, NAME, "Car");
		await fill(user, "Target", "50000");
		// The note is about 90,000.00 only.
		expect(screen.queryByText(note)).toBeNull();
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(posts[0]?.body).toMatchObject({
			name: "Car",
			icon: "shield",
			color: "blue",
			targetMinor: 5000000,
			targetDate: null,
		});
	});
});

describe("the plan", () => {
	test("each choice shows its own box, and what it means as it is typed", async () => {
		const { user } = show();
		await fill(user, "Target", "60000");
		expect(screen.getByRole("status")).toHaveTextContent(
			"₹10,000.00 a month from December, or ₹8,571.43 if you also add this month. Your other Goals need ₹6,250.00 a month, so that's ₹16,250.00 in all. You've kept about ₹61,391.50 a month lately.",
		);
		await user.click(plan("By a monthly amount"));
		expect(screen.queryByRole("button", { name: /Reach it by/ })).toBeNull();
		expect(screen.getByRole("status")).toHaveTextContent(
			"Enter an amount to see the date.",
		);
		await user.type(box("I can save each month"), "20000");
		expect(screen.getByRole("status")).toHaveTextContent(
			"3 months at ₹20,000.00, so you reach it by 28 Feb 2027.",
		);
		await user.click(plan("No plan"));
		expect(
			screen.queryByRole("textbox", { name: "I can save each month" }),
		).toBeNull();
		expect(screen.getByRole("status")).toHaveTextContent(
			"No date and no monthly amount.",
		);
		// The boxes keep what was in them.
		await user.click(plan("By a monthly amount"));
		expect(box("I can save each month")).toHaveValue("20,000.00");
	});

	test("too small a monthly amount says so at once, and Save sends nothing", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(written(), 201));
		const { user } = show();
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "361");
		await user.click(plan("By a monthly amount"));
		await user.type(box("I can save each month"), "1");
		expect(
			screen.getByText("That would take over 30 years. Try a larger amount."),
		).toBeVisible();
		expect(screen.queryByRole("status")).toBeNull();
		await save(user);
		expect(box("I can save each month")).toHaveFocus();
		expect(posts).toHaveLength(0);
	});

	test("an empty monthly amount waits for Save to say so", async () => {
		const { user } = show();
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "500");
		await user.click(plan("By a monthly amount"));
		expect(screen.queryByText("Enter an amount.")).toBeNull();
		await save(user);
		expect(await screen.findByText("Enter an amount.")).toBeVisible();
	});

	test("the calendar offers tomorrow to 30 years ahead", async () => {
		const { user } = show({
			goal: goalItem("vacation", { record: { targetDate: "2026-11-20" } }),
		});
		await user.click(dateButton());
		const day = (n: number) =>
			screen.getByRole("button", { name: new RegExp(`November ${n}, 2026`) });
		expect(day(2)).toHaveAttribute("aria-disabled", "true");
		expect(day(3)).not.toHaveAttribute("aria-disabled");
		// The profile's week starts on Monday.
		expect(
			screen
				.getAllByRole("columnheader", { hidden: true })
				.map((each) => each.textContent)[0],
		).toMatch(/^M/);
		await user.click(day(3));
		expect(dateButton()).toHaveTextContent("3 Nov 2026");
		expect(screen.getByText("Was 20 Nov 2026")).toBeVisible();
	});
});

describe("the icon and color (BR-F06-48)", () => {
	test("the calendar marks today", async () => {
		const { user } = show({
			goal: goalItem("vacation", { record: { targetDate: "2026-11-20" } }),
		});
		await user.click(dateButton());
		expect(screen.getByRole("button", { name: /November 2, 2026/ })).toHaveClass(
			"ring-accent",
		);
		await user.keyboard("{Escape}");
	});

	test("on the last month of the 30 years there is no next one", async () => {
		const { user } = show({
			goal: goalItem("vacation", { record: { targetDate: "2056-11-30" } }),
		});
		await user.click(dateButton());
		const next = screen.getByRole("button", { name: "Next month" });
		expect(
			next.hasAttribute("disabled")
				|| next.getAttribute("aria-disabled") === "true",
		).toBe(true);
	});

	test("the name has its icon before it, and the opening amount is a small, optional box", () => {
		show();
		const named = box(NAME).parentElement!.parentElement!;
		expect(named.querySelector(".size-10 svg")).not.toBeNull();
		expect(screen.getByText("(optional)")).toBeVisible();
		expect(box(OPENING).parentElement).toHaveClass("h-9.5");
	});

	test("the lists open on the chosen icon, and a pick stays when the name changes", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(written(), 201));
		const { user, onClose } = show();
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "100");
		await user.click(
			screen.getByRole("button", { name: "Change icon and color" }),
		);
		const icons = screen.getByRole("radiogroup", { name: "Icon" });
		const colors = screen.getByRole("radiogroup", { name: "Color" });
		expect(within(icons).getAllByRole("radio")).toHaveLength(13);
		expect(within(colors).getAllByRole("radio")).toHaveLength(8);
		expect(within(icons).getByRole("radio", { name: "Car" })).toBeChecked();
		expect(within(icons).getByRole("radio", { name: "Car" })).toHaveFocus();
		expect(within(colors).getByRole("radio", { name: "Orange" })).toBeChecked();
		// Open, they still follow the name until one is picked.
		await fill(user, NAME, "Bike");
		expect(within(icons).getByRole("radio", { name: "Bike" })).toBeChecked();
		await user.click(within(colors).getByRole("radio", { name: "Pink" }));
		// The chosen color alone has a check, so it is not told by its shade.
		expect(
			within(colors)
				.getAllByRole("radio")
				.filter((each) => each.closest("label")?.querySelector("svg")),
		).toEqual([within(colors).getByRole("radio", { name: "Pink" })]);
		await fill(user, NAME, "Laptop");
		expect(within(icons).getByRole("radio", { name: "Bike" })).toBeChecked();
		expect(within(colors).getByRole("radio", { name: "Pink" })).toBeChecked();
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(posts[0]?.body).toMatchObject({ icon: "bike", color: "pink" });
	});

	test("the arrow keys choose, and the chosen name is written out", async () => {
		const { user } = show({ goal: VACATION });
		await user.click(
			screen.getByRole("button", { name: "Change icon and color" }),
		);
		await user.keyboard("{ArrowRight}");
		expect(screen.getByRole("radio", { name: "House" })).toBeChecked();
		// The name beside the label, and the tile's own.
		expect(screen.getAllByText("House")).toHaveLength(2);
		expect(screen.getByText("Was Plane, teal")).toBeVisible();
		await user.tab();
		await user.keyboard("{ArrowLeft}");
		expect(screen.getByRole("radio", { name: "Blue" })).toBeChecked();
	});
});

describe("the messages (F06 section 8)", () => {
	test("Save names what is missing and focuses the first; each clears as it is mended", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(written(), 201));
		const { user } = show();
		expect(screen.queryByText("Enter an amount.")).toBeNull();
		await save(user);
		expect(screen.getByText("Name your Goal, like Vacation.")).toBeVisible();
		expect(screen.getByText("Enter an amount.")).toBeVisible();
		expect(box(NAME)).toHaveFocus();
		expect(box(NAME)).toBeInvalid();
		await user.type(box(NAME), "C");
		expect(screen.queryByText("Name your Goal, like Vacation.")).toBeNull();
		await save(user);
		expect(box("Target")).toHaveFocus();
		await user.type(box("Target"), "5");
		expect(box("Target")).toBeValid();
		expect(posts).toHaveLength(0);
	});

	test("an opening amount over the target", async () => {
		const { user } = show();
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "100");
		await fill(user, OPENING, "100.01");
		await save(user);
		expect(screen.getByText("Enter no more than the target.")).toBeVisible();
		expect(box(OPENING)).toHaveFocus();
		// A larger target mends it.
		await fill(user, "Target", "101");
		expect(screen.queryByText("Enter no more than the target.")).toBeNull();
	});

	// AC-F06-42
	test("the over-saving warning is for more than is unallocated, and both save", async () => {
		const posts = route(network, "post", "/api/goals", () => ok(written(), 201));
		const { user, onClose } = show();
		const warning =
			"This is more than your unallocated savings of ₹89,363.00. You can still save it.";
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "100000");
		await fill(user, OPENING, "89363");
		expect(screen.queryByText(warning)).toBeNull();
		await fill(user, OPENING, "89363.01");
		expect(screen.getByText(warning)).toBeVisible();
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(posts[0]?.body).toMatchObject({ opening: { amountMinor: 8936301 } });
	});

	test("an amount is written the profile's way once its box is left", async () => {
		const { user } = show();
		await user.type(box("Target"), "150000");
		expect(box("Target")).toHaveValue("150000");
		await user.type(box(OPENING), "1500.5");
		expect(box("Target")).toHaveValue("1,50,000.00");
		await user.tab();
		expect(box(OPENING)).toHaveValue("1,500.50");
		await fill(user, "Target", "abc");
		await user.tab();
		expect(box("Target")).toHaveValue("abc");
	});
});

describe("Edit (BR-F06-27)", () => {
	const PATH = `/api/goals/${VACATION.id}`;

	test("the Goal's values, and no opening amount", () => {
		show({ goal: VACATION });
		expect(dialog()).toHaveAccessibleName("Edit Vacation");
		expect(box("Name")).toHaveValue("Vacation");
		expect(box("Name")).toHaveFocus();
		expect(box("Target")).toHaveValue("30,000.00");
		expect(dateButton()).toHaveTextContent("31 Mar 2027");
		expect(screen.queryByRole("textbox", { name: OPENING })).toBeNull();
		expect(screen.queryByText(/are suggested from the name/)).toBeNull();
		expect(screen.queryByText(/^Was /)).toBeNull();
	});

	test("nothing changed closes and sends nothing", async () => {
		const patches = route(network, "patch", PATH, () => ok(written()));
		const { user, onClose, onSaved } = show({ goal: VACATION });
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(patches).toHaveLength(0);
		expect(onSaved).not.toHaveBeenCalled();
	});

	test("one PATCH of what changed, at the version it opened with", async () => {
		const patches = route(network, "patch", PATH, () => ok(written()));
		const { user, onClose, onSaved, refresh } = show({ goal: VACATION });
		await fill(user, "Name", "Japan");
		await fill(user, "Target", "40000");
		expect(screen.getByText("Was Vacation")).toBeVisible();
		expect(screen.getByText("Was ₹30,000.00")).toBeVisible();
		// Another device's change arrives under the open form.
		refresh(goalItem("vacation", { record: { version: 12, name: "Goa" } }));
		expect(dialog()).toHaveAccessibleName("Edit Vacation");
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(patches[0]?.headers.get("if-match")).toContain(
			String(VACATION.version),
		);
		const body = { name: "Japan", targetMinor: 4000000, currency: "INR" };
		expect(patches.map((each) => each.body)).toEqual([body]);
		expect(goalEditSchema.safeParse(body).success).toBe(true);
		expect(onSaved).toHaveBeenCalledExactlyOnceWith({
			kind: "edit",
			before: VACATION,
			sent: body,
			saved: written(),
		});
	});

	// AC-F06-44
	test("Set a date: by a date, the date focused, and only it is sent", async () => {
		const patches = route(network, "patch", `/api/goals/${FUND.id}`, () =>
			ok(written(FUND)),
		);
		const { user, onClose } = show({ goal: FUND, atDate: true });
		expect(plan("By a date")).toBeChecked();
		expect(dateButton()).toHaveFocus();
		expect(dateButton()).toHaveTextContent("31 May 2027");
		expect(screen.getByText("Was no date")).toBeVisible();
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(patches[0]?.body).toEqual({ targetDate: "2027-05-31" });
		expect(patches[0]?.headers.get("if-match")).toContain(String(FUND.version));
	});

	test("without a date it opens on No plan; the first date has its hint", async () => {
		const { user } = show({ goal: FUND });
		expect(plan("No plan")).toBeChecked();
		expect(screen.queryByText("Was no date")).toBeNull();
		await user.click(plan("By a monthly amount"));
		await user.type(box("I can save each month"), "10000");
		expect(screen.getByText("Was no date")).toBeVisible();
	});

	test("taking the date away says what it was, under the choice", async () => {
		const { user } = show({ goal: VACATION });
		await user.click(plan("No plan"));
		expect(screen.getByText("Was 31 Mar 2027")).toBeVisible();
	});
});

describe("a write that is refused (F06 sections 7 and 8)", () => {
	const PATH = `/api/goals/${VACATION.id}`;
	const FAILED =
		"The Goal could not be saved. Check your connection and try again. Your changes are still here.";

	async function edit(respond: Parameters<typeof route>[3]) {
		const patches = route(network, "patch", PATH, respond);
		const view = show({ goal: VACATION });
		await fill(view.user, "Name", "Japan");
		await save(view.user);
		return { ...view, patches };
	}

	test("a failure keeps the values; the next Save has a new key", async () => {
		const { user, patches, onClose } = await edit((_request, index) =>
			index === 0 ? refuse(500, "internal") : ok(written()),
		);
		expect(await screen.findByRole("alert")).toHaveTextContent(FAILED);
		expect(box("Name")).toHaveValue("Japan");
		expect(onClose).not.toHaveBeenCalled();
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		const keys = patches.map((each) => each.headers.get("idempotency-key"));
		expect(keys[0]).not.toBe(keys[1]);
	});

	test("a create sent again after no answer has the same ids", async () => {
		const posts = route(network, "post", "/api/goals", (_request, index) =>
			index === 0 ? refuse(502, "internal") : ok(written(), 200),
		);
		const { user, onClose } = show();
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "100");
		await fill(user, OPENING, "10");
		await save(user);
		await screen.findByRole("alert");
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		const [first, second] = posts.map((each) => each.body as GoalCreateInput);
		expect(second?.id).toBe(first?.id);
		expect(second?.opening?.id).toBe(first?.opening?.id);
		expect(posts[0]?.headers.get("idempotency-key")).not.toBe(
			posts[1]?.headers.get("idempotency-key"),
		);
	});

	test("changing a value clears the failure", async () => {
		const { user } = await edit(() => refuse(500, "internal"));
		await screen.findByRole("alert");
		await user.type(box("Name"), "!");
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("messages under their boxes, focused, until the box changes", async () => {
		const { user } = await edit(() =>
			refuse(422, "validation_failed", {
				fields: {
					targetMinor: "The server's target words.",
					targetDate: "The server's date words.",
				},
			}),
		);
		expect(await screen.findByText("The server's target words.")).toBeVisible();
		expect(screen.getByText("The server's date words.")).toBeVisible();
		await waitFor(() => expect(box("Target")).toHaveFocus());
		expect(screen.queryByRole("alert")).toBeNull();
		await user.type(box("Target"), "1");
		expect(screen.queryByText("The server's target words.")).toBeNull();
		expect(screen.getByText("The server's date words.")).toBeVisible();
	});

	test("each box shows its own server message", async () => {
		route(network, "post", "/api/goals", () =>
			refuse(422, "validation_failed", {
				fields: {
					name: "About the name.",
					targetDate: "About the date.",
					"opening.amountMinor": "About the opening amount.",
				},
			}),
		);
		const { user } = show();
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "500");
		await user.click(plan("By a monthly amount"));
		await user.type(box("I can save each month"), "100");
		await save(user);
		await waitFor(() =>
			expect(box(NAME)).toHaveAccessibleDescription("About the name."),
		);
		// The monthly amount gave the date.
		expect(box("I can save each month")).toHaveAccessibleDescription(
			"About the date.",
		);
		expect(box(OPENING)).toHaveAccessibleDescription(
			"About the opening amount.",
		);
	});

	test("the next Save clears what the last one said, while it is on its way", async () => {
		const { user } = await edit(async (_request, index) => {
			if (index === 0)
				return refuse(422, "validation_failed", {
					fields: { name: "About the name.", icon: "About the icon." },
				});
			await delay(100);
			return refuse(500, "internal");
		});
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"About the icon.",
		);
		await save(user);
		await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
		expect(await screen.findByRole("alert")).toHaveTextContent(FAILED);
		expect(screen.queryByText("About the name.")).toBeNull();
	});

	test("two saves in one instant are one write", async () => {
		const posts = route(network, "post", "/api/goals", async () => {
			await delay(50);
			return ok(written(), 201);
		});
		const { user, onSaved, onClose } = show();
		await user.type(box(NAME), "Car");
		await user.type(box("Target"), "100");
		act(() => {
			fireEvent.submit(screen.getByRole("form"));
			fireEvent.submit(screen.getByRole("form"));
		});
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(posts).toHaveLength(1);
		expect(onSaved).toHaveBeenCalledOnce();
	});

	test("a message with no box is the form's own line", async () => {
		await edit(() =>
			refuse(422, "validation_failed", {
				fields: { icon: "Choose an icon." },
			}),
		);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Choose an icon.",
		);
	});

	test("the limit: it asks for room once the page has read again, and keeps its values", async () => {
		route(network, "get", "/api/me", () => refuse(500, "internal"));
		route(network, "post", "/api/goals", () =>
			refuse(403, "premium_required", { message: "Free includes 3." }),
		);
		const { user, onClose, onLimit, queryClient } = show();
		const list = watched(queryClient, goalKeys.list(), GOLDEN_GOAL_LIST);
		onLimit.mockImplementation(() => expect(list.fetches()).toBe(1));
		await user.type(box(NAME), "Car");
		await fill(user, "Target", "100");
		await save(user);
		await waitFor(() => expect(onLimit).toHaveBeenCalledOnce());
		expect(screen.queryByRole("alert")).toBeNull();
		expect(box(NAME)).toHaveValue("Car");
		expect(onClose).not.toHaveBeenCalled();
	});

	test("a Goal deleted elsewhere: it says so, and the page reads again", async () => {
		const patches = route(network, "patch", PATH, () =>
			refuse(404, "not_found"),
		);
		const view = show({ goal: VACATION });
		const list = watched(view.queryClient, goalKeys.list(), GOLDEN_GOAL_LIST);
		await fill(view.user, "Name", "Japan");
		await save(view.user);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"This Goal was deleted on another device.",
		);
		await waitFor(() => expect(list.fetches()).toBe(1));
		expect(patches).toHaveLength(1);
		expect(view.onClose).not.toHaveBeenCalled();
		list.stop();
	});

	test("a 401 is the app's banner: the form says nothing and can save again", async () => {
		const { patches, user, onClose } = await edit((_request, index) =>
			index === 0 ? refuse(401, "unauthenticated") : ok(written()),
		);
		await waitFor(() => expect(patches).toHaveLength(1));
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Save changes" }),
			).not.toHaveAttribute("aria-disabled", "true"),
		);
		expect(screen.queryByText(FAILED)).toBeNull();
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
	});

	test("while it saves nothing closes it, and a second press sends nothing", async () => {
		const { user, patches, onClose } = await edit(async () => {
			await delay(80);
			return ok(written());
		});
		await user.keyboard("{Escape}");
		await user.click(screen.getByRole("button", { name: /Save changes/ }));
		expect(onClose).not.toHaveBeenCalled();
		expect(box("Name")).toBeDisabled();
		expect(box("Target")).toBeDisabled();
		expect(dateButton()).toBeDisabled();
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(patches).toHaveLength(1);
	});

	test("offline it can't save, and says why (D-241)", async () => {
		const { user } = show({ goal: VACATION });
		vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
		onlineManager.setOnline(false);
		act(() => {
			window.dispatchEvent(new Event("offline"));
		});
		expect(screen.getByText("You are offline. Connect to save.")).toBeVisible();
		await fill(user, "Name", "Japan");
		await save(user);
		await user.type(box("Name"), "{Enter}");
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.getByRole("button", { name: "Save changes" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
	});
});

describe("a conflict (BR-F06-29)", () => {
	const PATH = `/api/goals/${VACATION.id}`;
	const NOW = goalItem("vacation", {
		record: { version: 9, targetMinor: 5000000, color: "pink" },
	});
	const conflict = () =>
		refuse(409, "version_conflict", { details: { current: NOW } });
	const view = () =>
		screen.findByRole("dialog", { name: "This Goal changed on another device" });

	async function meet(respond: Parameters<typeof route>[3]) {
		const patches = route(network, "patch", PATH, respond);
		const page = show({ goal: VACATION });
		await fill(page.user, "Name", "Japan");
		await save(page.user);
		return { ...page, patches, table: within(await view()) };
	}
	const cells = (row: HTMLElement) =>
		within(row)
			.getAllByRole("cell")
			.map((cell) => cell.textContent);

	test("the user's change over the saved Goal: only the name differs", async () => {
		const { table } = await meet(conflict);
		expect(
			table.getByText(
				"Your version and the saved one are side by side, with the differences marked.",
			),
		).toBeVisible();
		expect(
			table.getAllByRole("columnheader").map((each) => each.textContent),
		).toEqual(["Field", "Yours", "Saved now"]);
		const rows = table.getAllByRole("row").slice(1);
		expect(rows.map((row) => row.textContent)).toEqual([
			expect.stringMatching(/^Name.*Differs.*JapanVacation$/),
			expect.stringMatching(/^Target₹50,000\.00₹50,000\.00$/),
			expect.stringMatching(/^Reach it by31 Mar 202731 Mar 2027$/),
			expect.stringMatching(/^Icon and colorPlane, pinkPlane, pink$/),
			expect.stringMatching(/^StateActiveActive$/),
		]);
		expect(cells(rows[0]!).at(-1)).toBe("Vacation");
		// Each side of the icon and color row draws its icon, and no other row does.
		expect(rows.map((row) => row.querySelectorAll("svg").length)).toEqual([
			0, 0, 0, 2, 0,
		]);
		expect(
			table.getByText(
				"Keep mine saves your change to the Goal as it is saved now.",
			),
		).toBeVisible();
	});

	test("Keep mine sends the same change at the saved version", async () => {
		const { user, table, patches, onSaved, onClose } = await meet(
			(_request, index) => (index === 0 ? conflict() : ok(written())),
		);
		await user.click(table.getByRole("button", { name: "Keep mine" }));
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		expect(patches[1]?.body).toEqual({ name: "Japan" });
		expect(patches[1]?.headers.get("if-match")).toContain("9");
		// Undo then puts back what was saved, not what this form opened with.
		expect(onSaved.mock.calls[0]?.[0]).toMatchObject({ before: { version: 9 } });
	});

	test("while Keep mine is sent its button waits", async () => {
		let answer: (response: Response) => void = () => {};
		const { user, table } = await meet((_request, index) =>
			index === 0 ? conflict() : (
				new Promise<Response>((resolve) => (answer = resolve))
			),
		);
		await user.click(table.getByRole("button", { name: "Keep mine" }));
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: /Keep mine/ }),
			).toHaveAttribute("data-pending", "true"),
		);
		answer(refuse(500, "internal"));
		expect(await screen.findByRole("alert")).toBeVisible();
	});

	test("Keep mine that meets a third change shows that one", async () => {
		const { user, table } = await meet((_request, index) =>
			index === 0 ? conflict() : (
				refuse(409, "version_conflict", {
					details: { current: { ...NOW, version: 10, name: "Goa" } },
				})
			),
		);
		await user.click(table.getByRole("button", { name: "Keep mine" }));
		expect(await screen.findByText("Goa")).toBeVisible();
	});

	test("Keep mine that fails goes back to the form with its line", async () => {
		const { user, table, onClose } = await meet((_request, index) =>
			index === 0 ? conflict() : refuse(500, "internal"),
		);
		await user.click(table.getByRole("button", { name: "Keep mine" }));
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"The Goal could not be saved.",
		);
		expect(
			screen.queryByRole("dialog", { name: /changed on another device/ }),
		).toBeNull();
		expect(box("Name")).toHaveValue("Japan");
		expect(onClose).not.toHaveBeenCalled();
	});

	test("Keep theirs sends nothing more, reads again and closes", async () => {
		const { user, table, patches, onSaved, onClose, queryClient } =
			await meet(conflict);
		const list = watched(queryClient, goalKeys.list(), GOLDEN_GOAL_LIST);
		await user.click(table.getByRole("button", { name: "Keep theirs" }));
		await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(list.fetches()).toBe(1));
		expect(patches).toHaveLength(1);
		expect(onSaved).not.toHaveBeenCalled();
		list.stop();
	});

	test("closing the view goes back to the form; Save asks again", async () => {
		const { user, patches, onClose } = await meet(conflict);
		await user.keyboard("{Escape}");
		await waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: /changed on another device/ }),
			).toBeNull(),
		);
		expect(onClose).not.toHaveBeenCalled();
		expect(box("Name")).toHaveValue("Japan");
		await save(user);
		expect(await view()).toBeVisible();
		expect(patches[1]?.headers.get("if-match")).toContain(
			String(VACATION.version),
		);
	});
});

describe("what each write reads again (F06 section 12)", () => {
	const PATH = `/api/goals/${VACATION.id}`;
	/** The areas asked to read again, in a stable order. */
	function reading(queryClient: ReturnType<typeof testClient>) {
		const spy = vi.spyOn(queryClient, "invalidateQueries");
		return () =>
			[
				...new Set(
					spy.mock.calls.map(([filters]) => filters?.queryKey?.[0]),
				),
			].sort();
	}
	const SAME = ["dashboard", "goals"];

	test.each([
		["", [], [...SAME, "me", "profile"]],
		[
			"5",
			[{ id: "x", amountMinor: 500 }],
			[...SAME, "me", "profile", "transactions"],
		],
	])("a create with %j already saved", async (opening, transactions, roots) => {
		route(network, "post", "/api/goals", () =>
			ok({ ...written(), transactions }, 201),
		);
		const { user, onClose, queryClient } = show();
		const read = reading(queryClient);
		await user.type(box(NAME), "Car");
		await user.type(box("Target"), "100");
		if (opening) await user.type(box(OPENING), opening);
		await save(user);
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(read()).toEqual(roots);
	});

	test.each<[string, () => Response, string[]]>([
		["an edit", () => ok(written()), SAME],
		[
			"a Goal deleted elsewhere",
			() => refuse(404, "not_found"),
			[...SAME, "me", "profile", "transactions"],
		],
		["a failure", () => refuse(500, "internal"), []],
	])("%s", async (_name, answer, roots) => {
		route(network, "patch", PATH, answer);
		const { user, queryClient } = show({ goal: VACATION });
		const read = reading(queryClient);
		await user.type(box("Name"), "!");
		await save(user);
		await waitFor(() => expect(read()).toEqual(roots));
		await waitFor(() => expect(box("Name")).toBeEnabled());
		expect(read()).toEqual(roots);
	});

	test("Keep theirs", async () => {
		route(network, "patch", PATH, () =>
			refuse(409, "version_conflict", { details: { current: VACATION } }),
		);
		const { user, queryClient } = show({ goal: VACATION });
		const read = reading(queryClient);
		await user.type(box("Name"), "!");
		await save(user);
		await user.click(await screen.findByRole("button", { name: "Keep theirs" }));
		expect(read()).toEqual([...SAME, "me"]);
	});
});
