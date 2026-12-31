import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";

import { goalItem } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { dashboardAnswer, dashboardGoal } from "../../lib/__tests__/fixtures";
import { WIDGET_TEXT } from "../../lib/messages";
import { GoalsWidget } from "../GoalsWidget";
import { GOAL_HEAD, GOAL_LINES, GOAL_LIST, GOAL_ROW } from "../goalsLayout";
import { IN, InRouter, routerFake } from "./helpers";

function show(data = dashboardAnswer()) {
	const router = routerFake();
	const view = render(
		<InRouter
			pathname="/dashboard"
			router={router}
		>
			<GoalsWidget
				data={data}
				locale={IN}
			/>
		</InRouter>,
	);
	return { router, ...view, user: userEvent.setup() };
}

const showGoals = (...items: Partial<GoalItem>[]) =>
	show(
		dashboardAnswer({
			goals: items.map((item, index) =>
				dashboardGoal(
					goalItem("vacation", { item: { id: `goal-${index}`, ...item } }),
				),
			),
		}),
	);

const rows = () => screen.getAllByRole("listitem");
const barOf = (row: HTMLElement) =>
	row.querySelector<HTMLElement>("[data-part='fill']");

// AC-F08-34
describe("Goals on golden (BR-F08-13)", () => {
	test("is a section titled Goals, with View all opening the Goals page", () => {
		show();
		expect(screen.getByRole("region", { name: "Goals" })).toBeVisible();
		const link = screen.getByRole("link", { name: "View all" });
		expect(link).toHaveAttribute("href", "/goals");
		expect(link).toHaveClass("hover:text-accent-hover", "hover:decoration-1");
	});

	test("lists Vacation, then Emergency fund, each with its figures", () => {
		show();
		const [vacation, fund] = rows();
		expect(rows()).toHaveLength(2);
		for (const text of [
			"Vacation",
			"16.7%",
			"₹5,000.00 of ₹30,000.00",
			"₹6,250.00 a month to make March",
		])
			expect(within(vacation!).getByText(text)).toBeVisible();
		for (const text of ["Emergency fund", "10.0%", "₹10,000.00 of ₹1,00,000.00"])
			expect(within(fund!).getByText(text)).toBeVisible();
		expect(fund).not.toHaveTextContent("a month");
	});

	test("each bar is as long as the percent, in the Goal's color, with its icon", () => {
		show();
		const [vacation, fund] = rows();
		expect(barOf(vacation!)!.style.width).toBe("16.7%");
		expect(barOf(vacation!)!.style.background).toBe("var(--goal-teal)");
		expect(barOf(fund!)!.style.width).toBe("10%");
		expect(vacation!.querySelector(".lucide-plane")).not.toBeNull();
		expect(fund!.querySelector(".lucide-shield")).not.toBeNull();
	});

	// D-712
	test("each Goal is a link to itself, named by all it shows", async () => {
		const { user, router } = show();
		const link = screen.getByRole("link", {
			name: "Vacation, 16.7%, ₹5,000.00 of ₹30,000.00, ₹6,250.00 a month to make March",
		});
		const href = `/goals?open=${goalItem("vacation").id}`;
		expect(link).toHaveAttribute("href", href);
		expect(link).toHaveClass("no-underline", "hover:no-underline", "text-ink");
		await user.tab();
		await user.tab();
		expect(link).toHaveFocus();
		expect(router.push).not.toHaveBeenCalled();
	});
});

describe("the states of a Goal", () => {
	test("a locked Goal has the lock badge, and the others none", () => {
		showGoals({ locked: true }, { name: "Laptop" });
		const [locked, open] = rows();
		const badge = within(locked!).getByText("Locked");
		expect(badge.querySelector(".lucide-lock")).not.toBeNull();
		expect(within(open!).queryByText("Locked")).toBeNull();
	});

	// NFR-5: a label of its own would hide the words on screen from voice control.
	test.each([
		[
			"locked",
			{ locked: true },
			"Vacation, Locked, 16.7%, ₹5,000.00 of ₹30,000.00, ₹6,250.00 a month to make March",
		],
		[
			"without a monthly amount",
			{ requiredStatus: "none" },
			"Vacation, 16.7%, ₹5,000.00 of ₹30,000.00",
		],
	] as const)(
		"the link of a Goal %s is named by its own text",
		(_, item, name) => {
			showGoals(item);
			const link = within(rows()[0]!).getByRole("link", { name });
			expect(link).not.toHaveAttribute("aria-label");
			expect(link).toHaveTextContent(name);
			for (const comma of within(link).getAllByText(","))
				expect(comma).toHaveClass("sr-only");
		},
	);

	test("a full Goal's bar ends at the target", () => {
		showGoals({ percentTenths: 1100, requiredStatus: "reached" });
		expect(barOf(rows()[0]!)!.style.width).toBe("100%");
		expect(screen.getByText("110.0%")).toBeVisible();
		expect(screen.queryByText(/a month to make/)).toBeNull();
	});

	test("an empty Goal has a track and no fill", () => {
		showGoals({ progressMinor: 0, percentTenths: 0 });
		expect(barOf(rows()[0]!)).toBeNull();
		expect(rows()[0]!.querySelector(".bg-track")).not.toBeNull();
	});

	test("a long name is cut with an ellipsis, and the percent keeps its place", () => {
		const name = "N".repeat(60);
		showGoals({ name });
		expect(screen.getByText(name)).toHaveClass("truncate", "min-w-0");
	});
});

describe("how many", () => {
	test("shows every Goal the answer holds, in its order", () => {
		showGoals({ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" });
		expect(
			rows().map((row) => within(row).getByText(/^[A-D]$/).textContent),
		).toEqual(["A", "B", "C", "D"]);
	});

	test("shows one alone", () => {
		showGoals({});
		expect(rows()).toHaveLength(1);
		expect(screen.queryByText("No Goals yet.")).toBeNull();
	});

	// AC-F08-23
	test("without an active Goal it says so, with View all still there", () => {
		showGoals();
		expect(screen.getByText("No Goals yet.")).toBeVisible();
		expect(screen.queryByRole("list")).toBeNull();
		expect(screen.getByRole("link", { name: "View all" })).toBeVisible();
	});
});

test("is drawn from the layout classes its skeleton shares", () => {
	show();
	const list = screen.getByRole("list");
	expect(list).toHaveClass(...GOAL_LIST.split(" "));
	const link = within(list).getAllByRole("link")[0]!;
	expect(link).toHaveClass(...GOAL_ROW.split(" "));
	const lines = link.lastElementChild!;
	expect(lines).toHaveClass(...GOAL_LINES.split(" "));
	expect(lines.firstElementChild).toHaveClass(...GOAL_HEAD.split(" "));
});

describe("its look", () => {
	test("with no Goals the line starts at the left", () => {
		showGoals();
		expect(screen.getByText(WIDGET_TEXT.noGoals).parentElement).toHaveClass(
			"items-start",
			"text-left",
		);
	});

	test("each Goal's icon is the small one, in the Goal's own colour", () => {
		showGoals({ color: "pink" }, { color: "teal" });
		const marks = rows().map((row) => row.querySelector<HTMLElement>(".size-7"));
		expect(marks.every((mark) => mark !== null)).toBe(true);
		expect(marks[0]!.outerHTML).not.toBe(marks[1]!.outerHTML);
	});

	test("Locked is an outlined badge", () => {
		showGoals({ locked: true } as Partial<GoalItem>);
		expect(
			screen.getByText(WIDGET_TEXT.locked).closest(".border-line-strong"),
		).not.toBeNull();
	});
});
