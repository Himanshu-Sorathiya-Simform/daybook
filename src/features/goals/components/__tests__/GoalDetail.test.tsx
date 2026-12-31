import { screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { ok, refuse, route, testNetwork } from "@/hooks/__tests__/helpers";
import { goalItem, GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import { moved, pageOf } from "../../lib/__tests__/transactions";
import { GoalDetail, type GoalDetailProps } from "../GoalDetail";
import { draw, GERMAN_NUMBERS, markOf } from "./draw";

const network = testNetwork();
const VACATION = goalItem("vacation");
const REACHED = goalItem("vacation", { money: { progressMinor: 3000000 } });
const ARCHIVED = goalItem("vacation", {
	item: {
		state: "archived",
		paceStatus: null,
		archivedAt: "2026-10-21T06:00:00.000Z",
	},
});

function show(
	props: Partial<GoalDetailProps> = {},
	answer = () => ok(pageOf([moved(1, "2026-10-15", 500000)])),
) {
	const reads = route(network, "get", "/api/transactions", answer);
	const onClose = vi.fn();
	const actions = {
		onEdit: vi.fn(),
		onAddMoney: vi.fn(),
		onTakeOut: vi.fn(),
		onComplete: vi.fn(),
		onArchive: vi.fn(),
		onReopen: vi.fn(),
		onDelete: vi.fn(),
		onChoose: vi.fn(),
	};
	const view = draw(
		<GoalDetail
			goal={VACATION}
			formats={GOLDEN_FORMATS}
			limit={3}
			actions={actions}
			isReopening={false}
			onClose={onClose}
			{...props}
		/>,
	);
	return { ...view, ...actions, onClose, reads };
}
const button = (name: string) => screen.getByRole("button", { name });

describe("how its parts look (BR-F06-23)", () => {
	test("Close details is a small, plain icon", async () => {
		const { user, onClose } = show();
		const close = button("Close details");
		expect(close).toHaveClass("size-8", "border-transparent");
		await user.click(close);
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("the Goal's mark is the large one, in its color", () => {
		const { container } = show();
		expect(markOf(container, "size-12")?.style.color).toBe("var(--goal-teal)");
	});

	test("the amount is the panel's large figure, read once, in the profile's numbers", () => {
		const { container } = show({ formats: GERMAN_NUMBERS });
		const amount = container.querySelector("p .sr-only")!;
		expect(amount).toHaveTextContent("5.000,00");
		expect(container.querySelector(".text-readout")).toHaveTextContent("5.000");
	});

	test("an amount below zero stays plain, with its sign", () => {
		const { container } = show({
			goal: goalItem("vacation", { item: { progressMinor: -100 } }),
		});
		const amount = container.querySelector("p .sr-only")!;
		expect(amount).toHaveTextContent("−₹1.00");
		expect(amount.parentElement).not.toHaveClass("text-neg");
	});

	test("the bar is the thicker one, as full as the Goal, in its color", () => {
		const { container } = show();
		const fill = container.querySelector<HTMLElement>("[data-part=fill]")!;
		expect(fill.style.width).toBe("16.7%");
		expect(fill.style.background).toBe("var(--goal-teal)");
		expect(fill.parentElement).toHaveClass("h-2.5");
	});

	test("a locked Goal's badge has an outline and a lock", () => {
		show({ goal: goalItem("vacation", { item: { locked: true } }) });
		const badge = screen.getByText("Locked").closest(".border-line-strong");
		expect(badge?.querySelector("svg")).toBeInTheDocument();
	});

	test("Delete is the dangerous one, the others are second to Add money", () => {
		show();
		expect(button("Add money")).toHaveClass("bg-accent");
		for (const name of ["Take money out", "Edit", "Archive"])
			expect(button(name)).toHaveClass("border-line-strong");
		expect(button("Delete")).toHaveClass("border-neg");
	});

	test("Take money out is the first action where nothing can be added", () => {
		show({ goal: ARCHIVED });
		expect(screen.queryByRole("button", { name: "Add money" })).toBeNull();
		expect(button("Take money out")).toHaveClass("bg-accent");
	});

	test("Reopen is a second action, and waits while it is out", async () => {
		const { user, onReopen } = show({ goal: ARCHIVED, isReopening: true });
		const reopen = screen.getByRole("button", { name: /Reopen/ });
		expect(reopen).toHaveClass("border-line-strong");
		await user.click(reopen);
		expect(onReopen).not.toHaveBeenCalled();
	});
});

describe("what it hands on", () => {
	test("Mark as completed is about this Goal", async () => {
		const { user, onComplete } = show({ goal: REACHED });
		await user.click(button("Mark as completed"));
		expect(onComplete).toHaveBeenCalledExactlyOnceWith(REACHED);
	});

	test("Retry asks for its Transactions again, and they come", async () => {
		let fails = true;
		const { user, reads } = show({}, () =>
			fails ?
				refuse(500, "internal")
			:	ok(pageOf([moved(1, "2026-10-15", 500000)])),
		);
		await screen.findByRole("alert");
		expect(
			screen.queryByRole("region", { name: "Money in and out" }),
		).toBeNull();
		fails = false;
		await user.click(button("Retry"));
		expect(await screen.findByText("15 Oct")).toBeVisible();
		expect(reads).toHaveLength(2);
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("the notice stands under the amount", () => {
		show({ notice: <p>Undo it</p> });
		expect(screen.getByText("Undo it")).toBeVisible();
	});
});
