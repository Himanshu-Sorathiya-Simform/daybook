import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay } from "msw";
import { describe, expect, test, vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import {
	ok,
	refuse,
	route,
	testClient,
	testNetwork,
} from "@/hooks/__tests__/helpers";
import type { ListAnswer } from "@/lib/transactions/answers";
import type { Transaction } from "@/lib/transactions/model";
import { amazonCharge, dayAnswer } from "../../lib/__tests__/fixtures";
import { DayPopover, type DayPopoverProps } from "../DayPopover";
import { IN } from "./helpers";

const network = testNetwork();

const expense = (id: number, changes: Partial<Transaction> = {}): Transaction => ({
	...amazonCharge(),
	id: `0192f0c4-7a1e-7c3b-9d2a-${String(id).padStart(12, "0")}`,
	source: "manual",
	subscriptionId: null,
	subscription: null,
	dueOn: null,
	payee: `Payee ${id}`,
	category: "food",
	amountMinor: 10000 * id,
	...changes,
});

function renderPopover(
	props: Partial<DayPopoverProps> = {},
	answer: (path: string) => Response | Promise<Response> = () => ok(dayAnswer()),
) {
	const reads = route(network, "get", "/api/transactions", ({ path }) =>
		answer(path),
	);
	const onMove = vi.fn();
	const onClose = vi.fn();
	const view = render(
		<AppProviders
			navigate={vi.fn()}
			queryClient={testClient()}
		>
			<DayPopover
				date="2026-10-12"
				locale={IN}
				canPrev
				canNext
				onMove={onMove}
				onClose={onClose}
				{...props}
			/>
		</AppProviders>,
	);
	return { ...view, reads, onMove, onClose, user: userEvent.setup() };
}

const dialog = () => screen.getByRole("dialog");

describe("the dialog (BR-F08-31, AC-F08-16)", () => {
	test("is named by its date, with the year only outside the current one", async () => {
		renderPopover();
		expect(screen.getByRole("dialog", { name: "Mon, 12 Oct" })).toBeVisible();
		renderPopover({ date: "2025-10-12" });
		expect(
			await screen.findByRole("dialog", { name: "Sun, 12 Oct, 2025" }),
		).toBeVisible();
	});

	test("reads the day's own Transactions", async () => {
		const { reads } = renderPopover();
		await screen.findByText("Amazon Prime");
		expect(reads.map((read) => read.path)).toEqual([
			"/api/transactions?from=2026-10-12&to=2026-10-12&limit=4",
		]);
	});

	test("shows Amazon Prime's charge and the day's Out", async () => {
		renderPopover();
		expect(await screen.findByText("Amazon Prime")).toBeVisible();
		expect(screen.getByText("Out ₹1,499.00")).toBeVisible();
		expect(screen.getByText(/Entertainment · Auto/)).toBeVisible();
		expect(screen.getByText("−₹1,499.00")).toBeVisible();
	});

	test("shows both In and Out when the day has both", async () => {
		const answer: ListAnswer = {
			...dayAnswer([
				expense(1, {
					type: "income",
					amountMinor: 8500000,
					payee: "Studio Nine",
				}),
				expense(2),
			]),
			groups: [
				{
					key: "2026-10-12",
					label: null,
					count: 2,
					inMinor: 8500000,
					outMinor: 1800000,
					toGoalsMinor: 0,
				},
			],
		};
		renderPopover({}, () => ok(answer));
		expect(
			await screen.findByText("In ₹85,000.00 · Out ₹18,000.00"),
		).toBeVisible();
	});

	test("a refund day keeps its negative Out", async () => {
		const answer: ListAnswer = {
			...dayAnswer([expense(1, { type: "refund", amountMinor: 150000 })]),
			groups: [
				{
					key: "2026-10-09",
					label: null,
					count: 1,
					inMinor: 0,
					outMinor: -150000,
					toGoalsMinor: 0,
				},
			],
		};
		renderPopover({ date: "2026-10-09" }, () => ok(answer));
		expect(await screen.findByText("Out −₹1,500.00")).toBeVisible();
		expect(screen.getByText("+₹1,500.00")).toBeVisible();
	});

	test("a day with nothing says so, and lists no row", async () => {
		renderPopover({}, () => ok(dayAnswer([])));
		expect(await screen.findByText("Nothing recorded")).toBeVisible();
		expect(screen.queryAllByRole("listitem")).toHaveLength(0);
	});

	test("lists the first 4 rows, in the compact row", async () => {
		const rows = [1, 2, 3, 4, 5].map((id) => expense(id));
		renderPopover({}, () => ok(dayAnswer(rows)));
		await screen.findByText("Payee 1");
		expect(screen.getAllByRole("listitem")).toHaveLength(4);
		expect(screen.queryByText("Payee 5")).toBeNull();
	});

	test("the amounts follow the profile's number locale", async () => {
		renderPopover({ locale: { ...IN, numberLocale: "de-DE" } });
		expect(await screen.findByText("Out 1.499,00 ₹")).toBeVisible();
	});

	// D-648: it floats, so it takes no room in the panel it opens from.
	test("floats: positioned under its anchor, as wide as it, above what follows", () => {
		renderPopover();
		expect(dialog()).toHaveClass(
			"absolute",
			"inset-x-0",
			"top-full",
			"z-20",
			"shadow-popover",
		);
		expect(dialog()).not.toHaveClass("static");
		expect(dialog()).not.toHaveClass("relative");
	});

	test("never takes focus from the day's bar", async () => {
		renderPopover();
		await screen.findByText("Amazon Prime");
		expect(dialog()).not.toContainElement(document.activeElement as HTMLElement);
	});
});

describe("the link (BR-F08-31)", () => {
	test("opens the day in Transactions, named by its day and month", async () => {
		renderPopover();
		const link = screen.getByRole("link", {
			name: "Open 12 Oct in Transactions",
		});
		expect(link).toHaveAttribute(
			"href",
			"/transactions?from=2026-10-12&to=2026-10-12",
		);
	});

	test("is there while the day loads and when it fails", async () => {
		renderPopover({}, () => refuse(500, "internal"));
		expect(
			screen.getByRole("link", { name: "Open 12 Oct in Transactions" }),
		).toBeVisible();
		await screen.findByText("This could not be loaded.");
		expect(
			screen.getByRole("link", { name: "Open 12 Oct in Transactions" }),
		).toBeVisible();
	});
});

describe("while it loads and when it fails (section 6)", () => {
	test("is busy, with the title and no figures until the day arrives", async () => {
		renderPopover({}, async () => {
			await delay(60);
			return ok(dayAnswer());
		});
		expect(dialog()).toHaveAttribute("aria-busy", "true");
		expect(screen.getByText("Mon, 12 Oct")).toBeVisible();
		expect(screen.queryByText(/Out ₹/)).toBeNull();
		await screen.findByText("Amazon Prime");
		expect(dialog()).toHaveAttribute("aria-busy", "false");
	});

	// The skeleton stands for the rows it becomes: the same shape and height, so nothing moves.
	test("holds the place of two compact Transaction rows, avatar, lines and amount", async () => {
		renderPopover({}, async () => {
			await delay(80);
			return ok(dayAnswer());
		});
		const rows = dialog().querySelectorAll('[data-density="compact"]');
		expect(rows).toHaveLength(2);
		for (const row of rows) {
			expect(row).toHaveClass("h-11.5");
			expect(row.querySelectorAll(".rounded-full")).toHaveLength(1);
			expect(row.querySelector(".rounded-full")).toHaveClass("size-7");
			expect(row.querySelectorAll("span")).toHaveLength(4);
		}
		await screen.findByText("Amazon Prime");
	});

	test("the skeleton is hidden from screen readers, and gone once the day arrives", async () => {
		renderPopover({}, async () => {
			await delay(80);
			return ok(dayAnswer());
		});
		const rows = dialog().querySelectorAll('[data-density="compact"]');
		expect(rows[0]?.parentElement).toHaveAttribute("aria-hidden", "true");
		await screen.findByText("Amazon Prime");
		expect(dialog().querySelectorAll('[data-density="compact"]')).toHaveLength(
			0,
		);
	});

	test("a loaded row is as tall as the skeleton it replaced", async () => {
		renderPopover({}, async () => {
			await delay(80);
			return ok(dayAnswer());
		});
		const height = (node: Element | null) =>
			[...(node?.classList ?? [])].find((name) => /^h-/.test(name));
		const skeletonHeight = height(
			dialog().querySelector('[data-density="compact"]'),
		);
		await screen.findByText("Amazon Prime");
		const row =
			screen.getByText("Amazon Prime").closest("li")?.firstElementChild
			?? null;
		expect(height(row)).toBe(skeletonHeight);
	});

	test("a failed day shows no skeleton", async () => {
		renderPopover({}, () => refuse(500, "internal"));
		await screen.findByText("This could not be loaded.");
		expect(dialog().querySelectorAll('[data-density="compact"]')).toHaveLength(
			0,
		);
	});

	test("a failed read says so, with Retry that asks again", async () => {
		let fail = true;
		const { reads, user } = renderPopover({}, () =>
			fail ? refuse(500, "internal") : ok(dayAnswer()),
		);
		expect(await screen.findByText("This could not be loaded.")).toBeVisible();
		expect(dialog()).toHaveAttribute("aria-busy", "false");
		fail = false;
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(await screen.findByText("Amazon Prime")).toBeVisible();
		expect(reads).toHaveLength(2);
	});

	test("a network failure is a failure too", async () => {
		renderPopover({}, () => HttpResponse.error());
		expect(await screen.findByText("This could not be loaded.")).toBeVisible();
	});

	test("shows no figures for a failed day", async () => {
		renderPopover({}, () => refuse(500, "internal"));
		await screen.findByText("This could not be loaded.");
		expect(screen.queryByText("Nothing recorded")).toBeNull();
	});
});

describe("the day buttons (BR-F08-31, D-643)", () => {
	test("Previous day and Next day ask for the neighbor", async () => {
		const { user, onMove } = renderPopover();
		await user.click(screen.getByRole("button", { name: "Previous day" }));
		expect(onMove).toHaveBeenLastCalledWith(-1);
		await user.click(screen.getByRole("button", { name: "Next day" }));
		expect(onMove).toHaveBeenLastCalledWith(1);
	});

	test("where the day cannot go on, its button is disabled and asks for nothing", async () => {
		const { user, onMove } = renderPopover({ canPrev: false, canNext: false });
		const previous = screen.getByRole("button", { name: "Previous day" });
		const next = screen.getByRole("button", { name: "Next day" });
		expect(previous).toHaveAttribute("aria-disabled", "true");
		expect(next).toHaveAttribute("aria-disabled", "true");
		await user.click(previous);
		await user.click(next);
		expect(onMove).not.toHaveBeenCalled();
	});

	test("only the end that cannot go on is disabled", () => {
		renderPopover({ canPrev: false });
		expect(screen.getByRole("button", { name: "Previous day" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		expect(screen.getByRole("button", { name: "Next day" })).not.toHaveAttribute(
			"aria-disabled",
		);
	});

	test("Close closes", async () => {
		const { user, onClose } = renderPopover();
		await user.click(screen.getByRole("button", { name: "Close" }));
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	test("a disabled button stays focusable, so a keyboard user keeps their place", () => {
		renderPopover({ canPrev: false });
		const previous = screen.getByRole("button", { name: "Previous day" });
		previous.focus();
		expect(previous).toHaveFocus();
	});
});

describe("the keys (BR-F08-31)", () => {
	test("Escape closes it once, and goes no further", async () => {
		const outer = vi.fn();
		const onClose = vi.fn();
		route(network, "get", "/api/transactions", () => ok(dayAnswer()));
		const user = userEvent.setup();
		render(
			<AppProviders
				navigate={vi.fn()}
				queryClient={testClient()}
			>
				<div onKeyDown={outer}>
					<DayPopover
						date="2026-10-12"
						locale={IN}
						canPrev
						canNext
						onMove={() => {}}
						onClose={onClose}
					/>
				</div>
			</AppProviders>,
		);
		screen.getByRole("button", { name: "Next day" }).focus();
		await user.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(outer).not.toHaveBeenCalled();
	});

	test("the arrows show the neighboring day while focus is in it", async () => {
		const { user, onMove } = renderPopover();
		screen.getByRole("button", { name: "Close" }).focus();
		await user.keyboard("{ArrowLeft}");
		expect(onMove).toHaveBeenLastCalledWith(-1);
		await user.keyboard("{ArrowRight}");
		expect(onMove).toHaveBeenLastCalledWith(1);
	});

	test("an arrow does nothing where the day cannot go on", async () => {
		const { user, onMove } = renderPopover({ canPrev: false, canNext: false });
		screen.getByRole("button", { name: "Close" }).focus();
		await user.keyboard("{ArrowLeft}{ArrowRight}");
		expect(onMove).not.toHaveBeenCalled();
	});

	test("an arrow's default action is prevented only when it moves the day", () => {
		renderPopover({ canNext: false });
		const close = screen.getByRole("button", { name: "Close" });
		const left = new KeyboardEvent("keydown", {
			key: "ArrowLeft",
			bubbles: true,
			cancelable: true,
		});
		const right = new KeyboardEvent("keydown", {
			key: "ArrowRight",
			bubbles: true,
			cancelable: true,
		});
		close.dispatchEvent(left);
		close.dispatchEvent(right);
		expect(left.defaultPrevented).toBe(true);
		expect(right.defaultPrevented).toBe(false);
	});

	test("other keys do nothing", async () => {
		const { user, onMove, onClose } = renderPopover();
		screen.getByRole("button", { name: "Close" }).focus();
		await user.keyboard("a{ArrowUp}{ArrowDown}");
		expect(onMove).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});
});

describe("moving to another day", () => {
	test("the dialog is renamed and the new day is read, the first still cached", async () => {
		const { reads, rerender } = renderPopover();
		await screen.findByText("Amazon Prime");
		rerender(
			<AppProviders
				navigate={vi.fn()}
				queryClient={testClient()}
			>
				<DayPopover
					date="2026-10-13"
					locale={IN}
					canPrev
					canNext
					onMove={() => {}}
					onClose={() => {}}
				/>
			</AppProviders>,
		);
		expect(
			await screen.findByRole("dialog", { name: "Tue, 13 Oct" }),
		).toBeVisible();
		await waitFor(() => expect(reads.length).toBeGreaterThan(1));
		expect(reads.at(-1)?.path).toBe(
			"/api/transactions?from=2026-10-13&to=2026-10-13&limit=4",
		);
	});
});

describe("its keys and its look", () => {
	test.each(["ArrowLeft", "ArrowRight"])(
		"%s moves the day and does not scroll the page",
		(key) => {
			renderPopover();
			// False: the browser's own answer to the key was stopped.
			expect(fireEvent.keyDown(screen.getByRole("dialog"), { key })).toBe(
				false,
			);
		},
	);

	test.each(["Previous day", "Next day", "Close"])(
		"%s is a small button with no frame",
		(name) => {
			renderPopover();
			expect(
				screen.getByRole("button", { name: new RegExp(`^${name}`) }),
			).toHaveClass("size-8", "border-transparent");
		},
	);

	test("a failed day's line starts at the left", async () => {
		renderPopover({}, () => refuse(500, "internal_error"));
		expect(
			(await screen.findByText("This could not be loaded.")).parentElement,
		).toHaveClass("items-start", "text-left");
	});
});
