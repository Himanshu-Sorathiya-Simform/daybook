import { screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalFormats } from "@/lib/goals/labels";
import type { Transaction } from "@/lib/transactions/model";
import { moved } from "../../lib/__tests__/transactions";
import { MoneyInOut } from "../MoneyInOut";
import { draw, GERMAN_NUMBERS } from "./draw";

const show = (
	rows: readonly Transaction[] | undefined,
	transactionCount = rows?.length ?? 0,
	formats: GoalFormats = GOLDEN_FORMATS,
) =>
	draw(
		<MoneyInOut
			goal={{ id: "goal-1", transactionCount }}
			rows={rows}
			formats={formats}
		/>,
	);
const area = () => screen.queryByRole("region", { name: "Money in and out" });
const many = (count: number) =>
	Array.from({ length: count }, (_, n) =>
		moved(n + 1, `2026-10-${String(30 - n)}`, 1000 * (n + 1)),
	);

describe("MoneyInOut (BR-F06-23)", () => {
	test("what went in and what came out, with its day and its sign", () => {
		show([moved(2, "2026-10-15", 300000), moved(1, "2026-10-02", -100000)]);
		const lines = within(area()!).getAllByRole("listitem");
		for (const line of lines)
			expect(line).toHaveClass(
				"grid",
				"grid-cols-[6rem_minmax(0,1fr)_auto]",
				"border-t",
			);
		expect(lines.map((line) => line.textContent)).toEqual([
			"15 Oct Added ₹3,000.00",
			"2 Oct Taken out −₹1,000.00",
		]);
		expect(within(area()!).getByRole("heading", { level: 3 })).toHaveTextContent(
			"Money in and out",
		);
		const out = screen.getByText("−₹1,000.00");
		expect(out).toHaveClass("font-semibold");
		expect(out).not.toHaveClass("text-neg");
	});

	test("the 5 latest, then the link to all 6", () => {
		show(many(6));
		expect(screen.getAllByRole("listitem")).toHaveLength(5);
		const link = screen.getByRole("link", { name: "See 6 Transactions" });
		expect(link).toHaveAttribute("href", "/transactions?goal=goal-1");
		expect(link).toHaveClass("h-8", "text-accent");
	});

	test("one is one Transaction", () => {
		show(many(1));
		expect(
			screen.getByRole("link", { name: "See 1 Transaction" }),
		).toBeVisible();
	});

	test("what was read counts, not what the Goal said", () => {
		show(many(2), 9);
		expect(
			screen.getByRole("link", { name: "See 2 Transactions" }),
		).toBeVisible();
	});

	test("with none it is left out, loaded or not", () => {
		const { container } = show([], 3);
		expect(area()).toBeNull();
		expect(container).toHaveTextContent("");
		show(undefined, 0);
		expect(area()).toBeNull();
	});

	test.each([
		[2, 2],
		[5, 5],
		[8, 5],
	])("while %i load it holds the room of %i", (count, lines) => {
		show(undefined, count);
		const status = screen.getByRole("status", {
			name: "Loading money in and out",
		});
		expect(status).toHaveAttribute("aria-busy", "true");
		const held = status.querySelectorAll("[data-part=line]");
		expect(held).toHaveLength(lines);
		for (const width of ["w-14", "w-16", "w-20"])
			expect(held[0]?.getElementsByClassName(width)).toHaveLength(1);
		expect(screen.queryByRole("listitem")).toBeNull();
	});

	test("the amounts follow the profile's numbers", () => {
		show(many(1), 1, GERMAN_NUMBERS);
		expect(area()).toHaveTextContent("10,00");
	});
});
