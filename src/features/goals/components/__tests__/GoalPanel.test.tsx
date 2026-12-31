import { onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay } from "msw";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import {
	ok,
	refuse,
	route,
	testClient,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import {
	goalItem,
	GOLDEN_FORMATS,
	GOLDEN_GOAL_LIST,
} from "@/lib/goals/__tests__/fixtures";
import type { GoalItem } from "@/lib/goals/answers";
import { moved, pageOf } from "../../lib/__tests__/transactions";
import { GoalPanel } from "../GoalPanel";

const network = testNetwork();
afterEach(() => onlineManager.setOnline(true));

/** Golden Vacation's 3 Transactions, newest first. */
const VACATION = [
	moved(3, "2026-10-15", 300000),
	moved(2, "2026-10-02", -100000),
	moved(1, "2025-09-20", 300000),
];

function show(
	goal: GoalItem | null,
	{
		answer = () => ok(pageOf(VACATION)),
		isDocked = true,
		isReopening,
		notice,
	}: {
		answer?: (path: string) => Response | Promise<Response>;
		isDocked?: boolean;
		isReopening?: boolean;
		notice?: ReactNode;
	} = {},
) {
	const reads = route(network, "get", "/api/transactions", (request) =>
		answer(request.path),
	);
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
	const items = goal ? [goal] : GOLDEN_GOAL_LIST.items;
	render(
		<AppProviders
			navigate={vi.fn()}
			queryClient={testClient()}
		>
			<GoalPanel
				isDocked={isDocked}
				list={{ ...GOLDEN_GOAL_LIST, items }}
				selected={goal?.id ?? null}
				formats={GOLDEN_FORMATS}
				notice={notice}
				actions={actions}
				{...(isReopening === undefined ? {} : { isReopening })}
				onClose={onClose}
			/>
		</AppProviders>,
	);
	return {
		reads,
		onClose,
		...actions,
		user: userEvent.setup(),
	};
}

const panel = () => screen.getByRole("complementary", { name: "Goal" });
const money = () => screen.queryByRole("region", { name: "Money in and out" });
const lines = () =>
	within(money()!)
		.getAllByRole("listitem")
		.map((line) => line.textContent);

describe("with nothing selected (BR-F06-23)", () => {
	test("each month, how Goals work, and the hint; nothing is read", () => {
		const { reads } = show(null);
		expect(screen.getByRole("heading", { name: "Your Goals" })).toBeVisible();
		const rows = within(
			screen.getByRole("list", { name: "Each month" }),
		).getAllByRole("listitem");
		expect(rows[0]).toHaveTextContent("To make every date₹6,250.00Vacation");
		expect(rows).toHaveLength(3);
		const how = screen.getByRole("region", { name: "How Goals work" });
		expect(how).toHaveTextContent(
			'choose "I spent it" so the money counts once.',
		);
		expect(
			screen.getByText(
				"Select a Goal to see its progress. Up and down arrows move.",
			),
		).toBeVisible();
		expect(reads).toHaveLength(0);
	});

	test("as a drawer it is closed", () => {
		show(null, { isDocked: false });
		expect(screen.queryByRole("dialog")).toBeNull();
		expect(screen.queryByText("Your Goals")).toBeNull();
	});
});

describe("golden Vacation", () => {
	test("what it is, the amount, the bar, the plan and its Transactions", async () => {
		const { reads } = show(goalItem("vacation"));
		expect(screen.getByRole("heading", { name: "Goal" })).toBeVisible();
		expect(screen.getByRole("heading", { name: "Vacation" })).toBeVisible();
		expect(panel()).toHaveTextContent("Started 1 Sept 2026");
		expect(screen.getByText("₹5,000.00")).toBeInTheDocument();
		const beside = screen.getByText("of ₹30,000.00 · 16.7%");
		expect(beside).toBeVisible();
		// A space keeps the two apart when read.
		expect(beside.parentElement?.textContent).toMatch(/ of ₹30,000\.00/);
		expect(
			panel().querySelector<HTMLElement>('[data-part="fill"]')!.style.width,
		).toBe("16.7%");
		expect(panel()).toHaveTextContent(
			"You're adding about ₹2,500.00 a month. March needs ₹6,250.00 a month from December, or ₹5,000.00 if you also add in November.",
		);
		await screen.findByText("15 Oct");
		// Another year's date has its year.
		expect(lines()).toEqual([
			"15 Oct Added ₹3,000.00",
			"2 Oct Taken out −₹1,000.00",
			"20 Sept 2025 Added ₹3,000.00",
		]);
		expect(reads.map((each) => each.path)).toEqual([
			`/api/transactions?goal=${goalItem("vacation").id}&group=none&limit=100`,
		]);
	});

	test("its buttons, in order, and the hint names the keys that act", async () => {
		const { onClose, user } = show(goalItem("vacation"));
		await screen.findByRole("img");
		expect(
			within(panel())
				.getAllByRole("button")
				.map((each) => each.getAttribute("aria-label") ?? each.textContent),
		).toEqual([
			"Close details",
			"Add money",
			"Take money out",
			"Change the date or target",
			"View as table",
			"Edit",
			"Archive",
			"Delete",
		]);
		expect(
			within(panel()).getByText(
				"A to add money · T to take money out · E to edit · Delete to delete · Esc to close",
			),
		).toBeVisible();
		await user.click(screen.getByRole("button", { name: "Close details" }));
		expect(onClose).toHaveBeenCalledOnce();
	});

	test("See 3 Transactions links to them", async () => {
		show(goalItem("vacation"));
		await screen.findByText("15 Oct");
		expect(
			screen.getByRole("link", { name: "See 3 Transactions" }),
		).toHaveAttribute("href", `/transactions?goal=${goalItem("vacation").id}`);
	});
});

describe("what it offers (BR-F06-23, D-707)", () => {
	const button = (name: string) => screen.queryByRole("button", { name });

	test("Edit opens the form on the Goal, and the plan's button on its date", async () => {
		const goal = goalItem("vacation");
		const { onEdit, user } = show(goal);
		await user.click(button("Edit")!);
		expect(onEdit).toHaveBeenLastCalledWith(goal, false);
		await user.click(button("Change the date or target")!);
		expect(onEdit).toHaveBeenLastCalledWith(goal, true);
	});

	test("Set a date without one, and Choose a new date once it passed", async () => {
		const fund = goalItem("emergencyFund");
		const { onEdit, user } = show(fund);
		await user.click(button("Set a date")!);
		expect(onEdit).toHaveBeenLastCalledWith(fund, true);
	});

	test("Choose a new date", async () => {
		const goal = goalItem("vacation", { record: { targetDate: "2026-10-31" } });
		const { onEdit, user } = show(goal);
		await user.click(button("Choose a new date")!);
		expect(onEdit).toHaveBeenLastCalledWith(goal, true);
	});

	test.each([
		["locked", goalItem("vacation", { item: { locked: true } })],
		[
			"completed",
			goalItem("vacation", {
				record: {
					state: "completed",
					completedAt: "2026-06-20T06:00:00.000Z",
					completedMinor: 3000000,
				},
			}),
		],
		[
			"archived",
			goalItem("vacation", {
				record: {
					state: "archived",
					archivedAt: "2026-07-04T06:00:00.000Z",
				},
			}),
		],
	])("a %s Goal can't be edited or added to", (_name, goal) => {
		show(goal);
		expect(button("Edit")).toBeNull();
		expect(button("Change the date or target")).toBeNull();
		expect(button("Add money")).toBeNull();
		expect(
			within(panel()).getByText(
				goal.locked ?
					"Delete to delete · Esc to close"
				:	"T to take money out · Delete to delete · Esc to close",
			),
		).toBeVisible();
	});

	test("Add money and Take money out are about the Goal, the first the primary", async () => {
		const goal = goalItem("vacation");
		const { onAddMoney, onTakeOut, user } = show(goal);
		await user.click(button("Add money")!);
		expect(onAddMoney).toHaveBeenCalledExactlyOnceWith(goal);
		expect(onTakeOut).not.toHaveBeenCalled();
		await user.click(button("Take money out")!);
		expect(onTakeOut).toHaveBeenCalledExactlyOnceWith(goal);
		expect(button("Add money")).toHaveClass("bg-accent");
		expect(button("Take money out")).not.toHaveClass("bg-accent");
	});

	test.each([
		["active and empty", {}, 0, ["Add money"]],
		["locked", { locked: true }, 500000, []],
		["completed", { state: "completed" }, 500000, ["Take money out"]],
		["completed and empty", { state: "completed" }, 0, []],
		["archived", { state: "archived" }, 500000, ["Take money out"]],
	] as const)(
		"%s: only what the Goal takes, the one alone the primary",
		(_name, item, progressMinor, shown) => {
			show(goalItem("vacation", { money: { progressMinor }, item }));
			const buttons = screen.queryAllByRole("button", { name: /money/ });
			expect(buttons.map((each) => each.textContent)).toEqual(shown);
			for (const each of buttons) expect(each).toHaveClass("bg-accent");
		},
	);

	test.each([
		["active", {}, ["Edit", "Archive", "Delete"]],
		["locked", { locked: true }, ["Archive", "Delete"]],
		["completed", { state: "completed" }, ["Reopen", "Delete"]],
		["archived", { state: "archived" }, ["Reopen", "Delete"]],
	] as const)(
		"%s: its last buttons (BR-F06-23, BR-F06-19)",
		(_name, item, shown) => {
			show(goalItem("vacation", { item }));
			const names = within(panel())
				.getAllByRole("button")
				.map((each) => each.textContent ?? "");
			expect(names.slice(-shown.length)).toEqual(shown);
			for (const name of ["Edit", "Archive", "Reopen"])
				expect(names.includes(name)).toBe(
					shown.some((each) => each === name),
				);
		},
	);

	test("Archive, Delete and Reopen are each about the Goal", async () => {
		const goal = goalItem("vacation");
		const { onArchive, onDelete, onReopen, onComplete, user } = show(goal);
		await user.click(button("Archive")!);
		expect(onArchive).toHaveBeenCalledExactlyOnceWith(goal);
		await user.click(button("Delete")!);
		expect(onDelete).toHaveBeenCalledExactlyOnceWith(goal);
		expect(onReopen).not.toHaveBeenCalled();
		expect(onComplete).not.toHaveBeenCalled();
	});

	test("Reopen is about the Goal", async () => {
		const goal = goalItem("vacation", { item: { state: "archived" } });
		const { onReopen, user } = show(goal);
		await user.click(button("Reopen")!);
		expect(onReopen).toHaveBeenCalledExactlyOnceWith(goal);
	});

	// BR-F06-14
	test("a locked Goal says what can still be done, with Choose Goals and no Upgrade", async () => {
		const goal = goalItem("vacation", { item: { locked: true } });
		const { onChoose, onEdit, user } = show(goal);
		expect(
			within(panel()).getByText(
				(_text, node) =>
					node?.tagName === "P"
					&& node.textContent
						=== "Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals. You can still archive it and get its money back.",
			),
		).toBeVisible();
		expect(button("Upgrade")).toBeNull();
		await user.click(button("Choose Goals")!);
		expect(onChoose).toHaveBeenCalledExactlyOnceWith(goal);
		expect(onEdit).not.toHaveBeenCalled();
	});

	test("only a locked Goal offers Choose Goals", async () => {
		const goal = goalItem("emergencyFund");
		const { onChoose, onEdit, user } = show(goal);
		expect(button("Choose Goals")).toBeNull();
		await user.click(button("Set a date")!);
		expect(onEdit).toHaveBeenCalledExactlyOnceWith(goal, true);
		expect(onChoose).not.toHaveBeenCalled();
	});

	test("while it is sent another press does nothing", async () => {
		const { onReopen, user } = show(
			goalItem("vacation", { item: { state: "archived" } }),
			{ isReopening: true },
		);
		await user.click(screen.getByRole("button", { name: /Reopen/ }));
		expect(onReopen).not.toHaveBeenCalled();
	});

	test("Mark as completed stands in the box of a Goal that reached its target, unless it is locked", async () => {
		const goal = goalItem("vacation", { money: { progressMinor: 3000000 } });
		const { onComplete, user } = show(goal);
		await user.click(button("Mark as completed")!);
		expect(onComplete).toHaveBeenCalledExactlyOnceWith(goal);
	});

	test.each([
		["below its target", goalItem("vacation")],
		[
			"locked",
			goalItem("vacation", {
				money: { progressMinor: 3000000 },
				item: { locked: true },
			}),
		],
	])("%s it can't be marked as completed", (_name, goal) => {
		show(goal);
		expect(button("Mark as completed")).toBeNull();
	});

	test("on a phone they stay at the bottom of the sheet, 48 px tall", () => {
		show(goalItem("vacation"), { isDocked: false });
		const add = button("Add money")!;
		expect(add.parentElement).toHaveClass("max-md:sticky", "max-md:order-last");
		expect(add).toHaveClass("max-md:min-h-12");
		expect(button("Take money out")).toHaveClass("max-md:min-h-12");
	});

	test("the notice sits between the amount and the plan", () => {
		show(goalItem("vacation"), { notice: <p>Vacation saved.</p> });
		const notice = within(panel()).getByText("Vacation saved.");
		const follows = (text: RegExp) =>
			notice.compareDocumentPosition(within(panel()).getByText(text));
		expect(follows(/^of ₹30,000\.00/)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
		expect(follows(/^You're adding about/)).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		);
	});
});

describe("the other kinds of Goal", () => {
	test("reached: one box says so, with how far over", () => {
		show(goalItem("vacation", { money: { progressMinor: 3360000 } }));
		expect(panel()).toHaveTextContent(
			"Target reached. Over target by ₹3,600.00.",
		);
		expect(screen.getByText("of ₹30,000.00 · 112.0%")).toBeVisible();
		expect(panel()).not.toHaveTextContent(/a month/);
	});

	test("locked: the badge and why, and no Target reached", () => {
		show(
			goalItem("vacation", {
				item: { locked: true },
				money: { progressMinor: 3360000 },
			}),
		);
		expect(within(panel()).getByText("Locked")).toBeVisible();
		expect(panel()).toHaveTextContent(
			"Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.",
		);
		expect(panel()).not.toHaveTextContent(
			/Target reached\.|Its Transactions can't change/,
		);
	});

	test("completed: in it now, with no target and no bar", () => {
		show(
			goalItem("vacation", {
				record: {
					state: "completed",
					completedAt: "2026-10-28T06:00:00.000Z",
					completedMinor: 3000000,
				},
				money: { progressMinor: 0 },
			}),
		);
		expect(
			screen.getByRole("heading", { name: "Completed Goal" }),
		).toBeVisible();
		expect(screen.getByText("in it now")).toBeVisible();
		expect(panel()).toHaveTextContent(
			"Completed 28 Oct 2026 with ₹30,000.00. Nothing is left in it.",
		);
		expect(panel().querySelector(".bg-track.h-2\\.5")).toBeNull();
	});

	test("archived", () => {
		show(
			goalItem("vacation", {
				record: {
					state: "archived",
					archivedAt: "2026-07-04T06:00:00.000Z",
				},
			}),
		);
		expect(screen.getByRole("heading", { name: "Archived Goal" })).toBeVisible();
		expect(panel()).toHaveTextContent(
			"Archived 4 Jul 2026. ₹5,000.00 is still set aside in it.",
		);
	});

	test("a 60-character word breaks, in the title and in the plan", () => {
		const name = "W".repeat(60);
		show(goalItem("vacation", { record: { name }, item: { locked: true } }));
		expect(screen.getByRole("heading", { name })).toHaveClass("wrap-anywhere");
		expect(screen.getByText(`${name} is locked.`).parentElement).toHaveClass(
			"wrap-anywhere",
		);
	});
});

describe("Money in and out", () => {
	const loading = () =>
		screen.queryByRole("status", { name: "Loading money in and out" });
	const never = async () => (await delay("infinite"), ok({}));

	test.each([
		[1, 1, "See 1 Transaction"],
		[3, 3, "See 3 Transactions"],
		[240, 5, "See 240 Transactions"],
	])("loading %i, it holds %i lines", (transactionCount, count, link) => {
		show(goalItem("vacation", { item: { transactionCount } }), {
			answer: never,
		});
		expect(loading()).toHaveAttribute("aria-busy", "true");
		expect(loading()!.querySelectorAll('[data-part="line"]')).toHaveLength(
			count,
		);
		expect(screen.getByRole("link", { name: link })).toBeVisible();
	});

	test("a Goal with none leaves it out, before and after the read", async () => {
		const { reads } = show(
			goalItem("vacation", { item: { transactionCount: 0 } }),
			{ answer: () => ok(pageOf([])) },
		);
		expect(money()).toBeNull();
		await waitFor(() => expect(reads).toHaveLength(1));
		await act(() => delay(20));
		expect(money()).toBeNull();
	});

	test("rows deleted since the list was read leave it out too", async () => {
		show(goalItem("vacation"), { answer: () => ok(pageOf([])) });
		expect(money()).toBeInTheDocument();
		await waitFor(() => expect(money()).toBeNull());
	});

	test("more than a page: the 5 latest, and the count of all", async () => {
		const all = Array.from({ length: 103 }, (_, n) =>
			moved(n + 1, "2026-10-15", (n + 1) * 100),
		);
		const { reads } = show(goalItem("vacation"), {
			answer: (path) =>
				ok(
					path.includes("cursor=") ?
						pageOf(all.slice(100))
					:	pageOf(all.slice(0, 100), "next"),
				),
		});
		expect(
			await screen.findByRole("link", { name: "See 103 Transactions" }),
		).toBeVisible();
		expect(lines()).toHaveLength(5);
		expect(lines()[4]).toBe("15 Oct Added ₹5.00");
		expect(reads).toHaveLength(2);
	});

	test("a failed read says so once, and Retry reads again", async () => {
		let healthy = false;
		const { user } = show(goalItem("vacation"), {
			answer: () =>
				healthy ? ok(pageOf(VACATION)) : refuse(500, "internal_error"),
		});
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Progress could not be loaded.",
		);
		expect(money()).toBeNull();
		// The rest of the panel stays.
		expect(screen.getByText("of ₹30,000.00 · 16.7%")).toBeVisible();
		healthy = true;
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(await screen.findByText("15 Oct")).toBeVisible();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("a second page that fails never shows a part as the whole", async () => {
		show(goalItem("vacation"), {
			answer: (path) =>
				path.includes("cursor=") ?
					refuse(500, "internal_error")
				:	ok(pageOf(VACATION, "next")),
		});
		expect(await screen.findByRole("alert")).toBeVisible();
		expect(screen.queryByText("15 Oct")).toBeNull();
	});

	test("offline with nothing read is the same line, not an endless skeleton", async () => {
		onlineManager.setOnline(false);
		const { reads } = show(goalItem("vacation"));
		expect(await screen.findByRole("alert")).toBeVisible();
		expect(loading()).toBeNull();
		expect(reads).toHaveLength(0);
	});
});

describe("the progress chart (BR-F06-38)", () => {
	const chart = () => screen.queryByRole("img");
	const part = (name: string) =>
		chart()!.querySelector<SVGElement>(`[data-part="${name}"]`);
	const line = (name: string) => {
		const each = part(name)!;
		return ["x1", "y1", "x2", "y2"].map((end) => each.getAttribute(end));
	};
	const keyLines = (title: string) =>
		within(screen.getByRole("region", { name: title }))
			.queryAllByRole("listitem")
			.map((each) => each.textContent);

	test("golden Vacation: the title, the picture's name and the key", async () => {
		show(goalItem("vacation"));
		expect(await screen.findByRole("img")).toHaveAccessibleName(
			"Saved so far, ₹5,000.00. What it takes, ₹30,000.00 by 31 Mar 2027. At your pace, ₹15,000.00 by then.",
		);
		expect(keyLines("On the way to 31 Mar 2027")).toEqual([
			"Saved so far, ₹5,000.00",
			"What it takes, ₹30,000.00 by 31 Mar 2027",
			"At your pace, ₹15,000.00 by then",
		]);
	});

	test("its lines meet today at what is saved, in the Goal's color", async () => {
		show(goalItem("vacation"), {
			answer: () => ok(pageOf([moved(1, "2026-10-01", 500000)])),
		});
		await screen.findByRole("img");
		// 1 September to 31 March is 211 days: 1 October is the 30th, today the 62nd.
		expect(part("saved")).toHaveAttribute(
			"d",
			"M0 1000 H142.2 V848.5 H293.8 V848.5",
		);
		expect(part("saved")!.style.stroke).toBe("var(--goal-teal)");
		expect(line("takes")).toEqual(["29.38%", "84.85%", "100%", "9.09%"]);
		expect(line("pace")).toEqual(["29.38%", "84.85%", "100%", "54.55%"]);
		expect(line("today")).toEqual(["29.38%", "9.09%", "29.38%", "100%"]);
		expect(part("now")).toHaveAttribute("cx", "29.38%");
		expect(part("target")).toHaveAttribute("cy", "9.09%");
		for (const text of ["Sept 2026", "Today", "31 Mar 2027"])
			expect(screen.getByText(text)).toBeInTheDocument();
	});

	test("the hairlines at zero and at the top run the whole width", async () => {
		show(goalItem("vacation"));
		const [top, zero] = (await screen.findByRole("img")).querySelectorAll(
			"line:not([data-part])",
		);
		const ends = (each: Element) =>
			["x1", "y1", "x2", "y2"].map((end) => each.getAttribute(end));
		expect(ends(top!)).toEqual(["0%", "9.09%", "100%", "9.09%"]);
		expect(ends(zero!)).toEqual(["0%", "100%", "100%", "100%"]);
	});

	test("the key shows each line as it is drawn: solid, dashed, dotted", async () => {
		show(goalItem("vacation"));
		await screen.findByRole("img");
		const samples = within(
			screen.getByRole("region", { name: "On the way to 31 Mar 2027" }),
		)
			.getAllByRole("listitem")
			.map((each) => each.querySelector("span")!.getAttribute("style"));
		expect(samples[0]).toContain("solid");
		expect(samples[1]).toContain("dashed");
		expect(samples[2]).toContain("dotted");
	});

	test("today is not named where it would run into the ends", async () => {
		// Today is 9.7% along an axis that ends in May 2028.
		show(goalItem("emergencyFund"), {
			answer: () => ok(pageOf([moved(1, "2026-09-05", 500000)])),
		});
		await screen.findByRole("img");
		expect(part("today")).not.toBeNull();
		expect(screen.queryByText("Today")).toBeNull();
		expect(screen.getByText("May 2028")).toBeInTheDocument();
		expect(part("takes")).toBeNull();
	});

	test("nor close to the end", async () => {
		show(goalItem("vacation", { record: { targetDate: "2026-11-20" } }));
		await screen.findByRole("img");
		expect(screen.queryByText("Today")).toBeNull();
		expect(part("pace")).toBeNull();
	});

	test("with nothing ahead only the solid line is drawn, to today", async () => {
		show(goalItem("vacation", { money: { progressMinor: 3000000 } }));
		await screen.findByRole("img");
		for (const name of ["today", "takes", "pace", "target"])
			expect(part(name)).toBeNull();
		expect(screen.getByText("Today")).toBeInTheDocument();
		expect(keyLines("So far")).toEqual(["Saved so far, ₹30,000.00"]);
	});

	test.each([
		["completed", { completedAt: "2026-10-20T06:00:00.000Z" }],
		["archived", { archivedAt: "2026-10-20T06:00:00.000Z" }],
	] as const)("a %s Goal: how it went, without a key", async (state, at) => {
		show(goalItem("vacation", { record: { state, ...at } }));
		expect(await screen.findByRole("img")).toHaveAccessibleName(
			"Saved so far, ₹5,000.00.",
		);
		expect(keyLines("How it went")).toEqual([]);
		expect(part("takes")).toBeNull();
	});

	test("View as table and back", async () => {
		const { user } = show(goalItem("vacation"));
		await user.click(
			await screen.findByRole("button", { name: "View as table" }),
		);
		expect(chart()).toBeNull();
		const table = screen.getByRole("table", { name: "Progress by month" });
		expect(
			within(table)
				.getAllByRole("row")
				.map((row) => [...row.children].map((cell) => cell.textContent)),
		).toEqual([
			["Month", "Added", "Taken out", "Total"],
			["Oct 2026", "₹3,000.00", "₹1,000.00", "₹5,000.00"],
			["Sept 2025", "₹3,000.00", "—", "₹3,000.00"],
		]);
		expect(keyLines("On the way to 31 Mar 2027")).toEqual([]);
		const back = screen.getByRole("button", { name: "View as chart" });
		expect(back).toHaveFocus();
		await user.click(back);
		expect(chart()).toBeVisible();
		expect(screen.queryByRole("table")).toBeNull();
	});

	test("with no Transactions it says so at once, with no picture and no table", async () => {
		const { reads } = show(
			goalItem("vacation", { item: { transactionCount: 0 } }),
			{ answer: () => ok(pageOf([])) },
		);
		const text =
			"Nothing added yet. Your progress shows here after the first amount.";
		expect(screen.getByText(text)).toBeVisible();
		await waitFor(() => expect(reads).toHaveLength(1));
		await act(() => delay(20));
		expect(screen.getByText(text)).toBeVisible();
		expect(chart()).toBeNull();
		expect(screen.queryByRole("button", { name: /View as/ })).toBeNull();
	});

	test("while it loads the title and the key are there, and the picture's room is held", () => {
		show(goalItem("vacation"), {
			answer: async () => (await delay("infinite"), ok({})),
		});
		expect(
			screen.getByRole("status", { name: "Loading progress" }),
		).toHaveAttribute("aria-busy", "true");
		expect(keyLines("On the way to 31 Mar 2027")).toHaveLength(3);
		expect(chart()).toBeNull();
		expect(screen.queryByRole("button", { name: /View as/ })).toBeNull();
	});

	test("a failed read has the title and Retry, and no key or picture", async () => {
		show(goalItem("vacation"), {
			answer: () => refuse(500, "internal_error"),
		});
		await screen.findByRole("alert");
		expect(keyLines("On the way to 31 Mar 2027")).toEqual([]);
		expect(chart()).toBeNull();
		expect(screen.queryByText(/^Nothing added yet/)).toBeNull();
		expect(screen.queryByRole("status")).toBeNull();
	});
});

test("as a drawer it is a dialog named Goal; Escape and Close details close it", async () => {
	const { onClose, user } = show(goalItem("vacation"), { isDocked: false });
	const drawer = screen.getByRole("dialog", { name: "Goal" });
	expect(within(drawer).getByRole("heading", { name: "Vacation" })).toBeVisible();
	await user.click(within(drawer).getByRole("button", { name: "Close details" }));
	expect(onClose).toHaveBeenCalledTimes(1);
	await user.keyboard("{Escape}");
	expect(onClose).toHaveBeenCalledTimes(2);
});
