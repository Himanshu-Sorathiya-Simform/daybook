import { act, cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { renderInApp } from "@/components/app/__tests__/helpers";
import { ok, refuse, route } from "../../hooks/__tests__/helpers";
import type { LabelLocale } from "@/lib/transactions/labels";
import { useTransactionShortcuts } from "../../hooks/useTransactionShortcuts";
import { goalRow, row, VACATION } from "../../lib/__tests__/fixtures";
import type { PayeeHistoryAnswer, TransactionAnswer } from "../../lib/types";
import { PanelDetail } from "../PanelDetail";

const network = setupServer();
beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
afterEach(() => network.resetHandlers());
afterAll(() => network.close());

// The golden profile (IN, INR) on the golden clock's day (TST-3).
const IN: LabelLocale = {
	today: "2026-11-02",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
	numberLocale: "hi-IN-u-nu-latn",
	currency: "INR",
};

const history = (
	overrides: Partial<PayeeHistoryAnswer> = {},
): PayeeHistoryAnswer => ({
	count: 4,
	inMinor: 0,
	outMinor: 329000,
	usualDay: 3,
	currency: "INR",
	...overrides,
});

// Golden rows as the API answers them at M1 (F03 section 5).
const ROW_13 = row({
	type: "income",
	amountMinor: 8500000,
	occurredOn: "2026-10-01",
	occurredAt: "2026-10-01T04:35:00.000Z",
	category: "salary",
	payee: "Acme Corp",
});
const ROW_11 = row({
	type: "income",
	amountMinor: 1200000,
	occurredOn: "2026-09-25",
	occurredAt: "2026-09-25T06:30:00.000Z",
	category: "freelance",
	payee: "Studio Nine",
});
const ROW_16 = row({
	amountMinor: 64900,
	occurredOn: "2026-10-05",
	occurredAt: "2026-10-04T18:30:00.000Z",
	category: "entertainment",
	payee: "Netflix",
	source: "subscription",
	dueOn: "2026-10-05",
});

function renderDetail(
	shown: TransactionAnswer = row(),
	{
		isOnline = true,
		readOnlyReason,
		answer = () => ok(history()),
	}: {
		isOnline?: boolean;
		readOnlyReason?: string | null;
		answer?: Parameters<typeof route>[3];
	} = {},
) {
	const asked = route(network, "get", "/api/payees/history", answer);
	const onClose = vi.fn();
	const onEdit = vi.fn();
	const onDuplicate = vi.fn();
	const onDelete = vi.fn();
	const view = renderInApp(
		<PanelDetail
			row={shown}
			locale={IN}
			isOnline={isOnline}
			{...(readOnlyReason === undefined ? {} : { readOnlyReason })}
			onClose={onClose}
			onEdit={onEdit}
			onDuplicate={onDuplicate}
			onDelete={onDelete}
		/>,
	);
	return {
		...view,
		asked,
		onClose,
		onEdit,
		onDuplicate,
		onDelete,
		user: userEvent.setup(),
	};
}

/** The detail rows, term to value. */
const details = () =>
	Object.fromEntries(
		screen
			.getAllByRole("term")
			.map((term) => [term.textContent, term.nextElementSibling?.textContent]),
	);

describe("PanelDetail (BR-F03-72)", () => {
	// AC-F03-57
	test("the header row stays pinned at the panel's top edge while the rest scrolls (D-621)", () => {
		renderDetail();
		const header = screen.getByRole("heading", {
			name: "Transaction",
		}).parentElement;
		expect(header).toHaveClass(
			"sticky",
			"-top-5",
			"-mt-5",
			"pt-5",
			"z-10",
			"bg-section",
		);
	});

	test("#24: the top, the details and Swiggy's last 3 months", async () => {
		const { asked } = renderDetail();

		expect(
			screen.getByRole("heading", { name: "Transaction" }),
		).toBeInTheDocument();
		expect(screen.getByText("Swiggy")).toBeInTheDocument();
		expect(screen.getByText("−₹640.00")).toBeInTheDocument();
		expect(details()).toEqual({
			Type: "Expense",
			Category: "Food",
			Date: "Mon, 19 Oct, 2026 · 10:15 pm",
			Source: "Added by you",
			Note: "None",
		});
		const box = await screen.findByRole("region", {
			name: "Swiggy in the last 3 months",
		});
		expect(box).toHaveTextContent(
			"4 Transactions · ₹3,290.00 · usually around the 3rd",
		);
		expect(asked.map((each) => each.path)).toEqual([
			"/api/payees/history?payee=Swiggy&months=3",
		]);
	});

	// AC-F03-57
	test("#13: income shows a plus and Acme Corp's In", async () => {
		renderDetail(ROW_13, {
			answer: () =>
				ok(
					history({
						count: 2,
						inMinor: 17000000,
						outMinor: 0,
						usualDay: 1,
					}),
				),
		});

		expect(screen.getByText("+₹85,000.00")).toBeInTheDocument();
		const box = await screen.findByRole("region", {
			name: "Acme Corp in the last 3 months",
		});
		expect(box).toHaveTextContent(
			"2 Transactions · ₹1,70,000.00 · usually around the 1st",
		);
	});

	// AC-F03-57
	test("#11: one row has no usual day", async () => {
		renderDetail(ROW_11, {
			answer: () =>
				ok(
					history({
						count: 1,
						inMinor: 1200000,
						outMinor: 0,
						usualDay: null,
					}),
				),
		});

		const box = await screen.findByRole("region", {
			name: "Studio Nine in the last 3 months",
		});
		expect(box).toHaveTextContent(
			/^Studio Nine in the last 3 months1 Transaction · ₹12,000\.00$/,
		);
	});

	// AC-F03-57
	test("#16 at M1: Auto, from a deleted Subscription, and Netflix's charges", async () => {
		renderDetail(ROW_16, {
			answer: () => ok(history({ count: 2, outMinor: 129800, usualDay: 5 })),
		});

		expect(details()).toMatchObject({
			Date: "Mon, 5 Oct, 2026 · Auto",
			Source: "From a deleted Subscription",
		});
		const box = await screen.findByRole("region", {
			name: "Netflix in the last 3 months",
		});
		expect(box).toHaveTextContent(
			"2 Transactions · ₹1,298.00 · usually around the 5th",
		);
	});

	// AC-F03-77, D-586
	test("a linked charge's Source reads Auto from its Subscription and links to it", () => {
		const id = "0192f0c4-7a1e-7c3b-9d2a-000000000001";
		renderDetail({
			...ROW_16,
			payee: "Netflix India",
			subscriptionId: id,
			subscription: { id, name: "Netflix" },
		});
		const link = screen.getByRole("link", { name: "Auto from Netflix" });
		expect(link).toHaveAttribute("href", `/subscriptions?open=${id}`);
		expect(details()["Source"]).toBe("Auto from Netflix");
	});

	test("a manual row's and an unlinked charge's Source are plain text", () => {
		renderDetail(row());
		expect(screen.queryByRole("link", { name: /Auto from/ })).toBeNull();
		cleanup();
		renderDetail(ROW_16);
		expect(screen.queryByRole("link")).toBeNull();
		expect(details()["Source"]).toBe("From a deleted Subscription");
	});

	test("a description shows under the title, and a note in full", () => {
		renderDetail(row({ description: "Team dinner", note: "Split\nwith Asha" }));

		expect(screen.getByText("Team dinner")).toBeInTheDocument();
		expect(details()["Note"]).toBe("Split\nwith Asha");
	});

	// BR-F03-70
	test("holds the box's place with skeleton lines while the history loads", async () => {
		let release = () => {};
		const { asked } = renderDetail(row(), {
			answer: () =>
				new Promise((resolve) => {
					release = () => resolve(ok(history()));
				}),
		});

		await waitFor(() => expect(asked).toHaveLength(1));
		expect(
			screen.getByRole("status", {
				name: "Loading Swiggy in the last 3 months",
			}),
		).toHaveAttribute("aria-busy", "true");
		release();

		expect(
			await screen.findByRole("region", {
				name: "Swiggy in the last 3 months",
			}),
		).toBeInTheDocument();
		expect(screen.queryByRole("status")).toBeNull();
	});

	test("offline, no skeleton waits for a history that can't come", () => {
		renderDetail(row(), { isOnline: false });

		expect(screen.queryByRole("status")).toBeNull();
	});

	test("a Goal row asks for no history, so no skeleton shows", () => {
		renderDetail(goalRow());

		expect(screen.queryByRole("status")).toBeNull();
	});

	// AC-F03-57
	test("a failed history request leaves the box out and the rest in place", async () => {
		const { asked, queryClient } = renderDetail(row(), {
			answer: () => refuse(500, "internal"),
		});

		await waitFor(() => expect(asked).toHaveLength(1));
		await waitFor(() => expect(queryClient.isFetching()).toBe(0));
		await act(async () => {});
		expect(screen.queryByRole("region")).toBeNull();
		expect(details()["Type"]).toBe("Expense");
		expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
	});

	test("a payee with no rows in 3 months has no box", async () => {
		const { asked, queryClient } = renderDetail(row(), {
			answer: () => ok(history({ count: 0, outMinor: 0, usualDay: null })),
		});

		await waitFor(() => expect(asked).toHaveLength(1));
		await waitFor(() => expect(queryClient.isFetching()).toBe(0));
		await act(async () => {});
		expect(screen.queryByRole("region")).toBeNull();
	});

	test("offline, the box is left out even with the history cached", async () => {
		const { queryClient } = renderDetail(row(), { isOnline: false });

		await waitFor(() => expect(queryClient.isFetching()).toBe(0));
		expect(screen.queryByRole("region")).toBeNull();
	});

	test("a row whose payee the server would refuse asks for no history", async () => {
		const { asked } = renderDetail(row({ payee: "  " }));

		await act(async () => {});
		expect(asked).toEqual([]);
	});

	test("Close, Edit, Duplicate and Delete each call the page", async () => {
		const { user, onClose, onEdit, onDuplicate, onDelete } = renderDetail();

		await user.click(screen.getByRole("button", { name: "Close details" }));
		await user.click(screen.getByRole("button", { name: "Edit" }));
		await user.click(screen.getByRole("button", { name: "Duplicate" }));
		await user.click(screen.getByRole("button", { name: "Delete" }));

		expect(onDelete).toHaveBeenCalledWith(false);
		expect(onClose).toHaveBeenCalledOnce();
		expect(onEdit).toHaveBeenCalledOnce();
		expect(onDuplicate).toHaveBeenCalledOnce();
	});

	test("Delete pressed with a key says so, so focus can move on to the next row", async () => {
		const { user, onDelete } = renderDetail();

		screen.getByRole("button", { name: "Delete" }).focus();
		await user.keyboard("{Enter}");

		expect(onDelete).toHaveBeenCalledWith(true);
	});

	test("ends with the keys' hint", () => {
		renderDetail();

		expect(
			screen.getByText(
				"E to edit · D to duplicate · Delete to delete · Esc to close",
			),
		).toBeInTheDocument();
	});

	// AC-F03-82
	test("a Goal row names its Goal, asks for no history and has its actions", async () => {
		const { asked } = renderDetail(goalRow());

		expect(screen.getByText("To Vacation")).toHaveClass("text-heading");
		expect(details()).toMatchObject({ Type: "To Goal", Goal: "Vacation" });
		expect(details()).not.toHaveProperty("Category");
		expect(screen.getByText("−₹3,000.00")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Edit" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Duplicate" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Delete" })).toBeVisible();
		await act(async () => {});
		expect(asked).toEqual([]);
	});

	test("money taken out of a Goal shows a plus", () => {
		renderDetail(goalRow({ type: "goal_withdrawal" }));

		expect(screen.getByText("From Vacation")).toBeInTheDocument();
		expect(details()["Type"]).toBe("From Goal");
		expect(screen.getByText("+₹3,000.00")).toBeInTheDocument();
	});

	// D-696
	test("the Goal's name leads to it on the Goals page", () => {
		renderDetail(goalRow());

		expect(screen.getByRole("link", { name: "Vacation" })).toHaveAttribute(
			"href",
			`/goals?open=${VACATION.id}`,
		);
	});

	test("the avatar is the Goal's icon in its color", () => {
		renderDetail(goalRow());

		const icon = document.querySelector<SVGElement>(".lucide-plane")!;
		expect(icon).toBeInTheDocument();
		expect(icon.style.color).toBe("var(--goal-teal)");
	});

	// AC-F03-81
	test("a read-only Goal's row says why where the actions would be, and keeps the rest", () => {
		const reason =
			"Vacation is completed, so its Transactions can't be changed.";
		renderDetail(goalRow(), { readOnlyReason: reason });

		expect(screen.getByText(reason)).toBeVisible();
		for (const name of ["Edit", "Duplicate", "Delete"])
			expect(screen.queryByRole("button", { name })).toBeNull();
		expect(screen.queryByText(/E to edit/)).toBeNull();
		expect(screen.getByRole("link", { name: "Vacation" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Close details" })).toBeVisible();
	});

	test("with no reason there is no line for one", () => {
		renderDetail(goalRow(), { readOnlyReason: null });
		expect(screen.queryByText(/can't be changed|is locked/)).toBeNull();
	});

	test("a refund shows a plus, as money back", () => {
		renderDetail(row({ type: "refund", category: "shopping" }));

		expect(screen.getByText("+₹640.00")).toBeInTheDocument();
	});
});

describe("its looks and keys", () => {
	test("the row's own payee and category make a large avatar", () => {
		const { container } = renderDetail(
			row({ payee: "Acme Corp", category: "salary" }),
		);
		const avatar = container.querySelector(".size-11")!;
		expect(avatar.querySelector("[data-initials='AC']")).not.toBeNull();
		expect(avatar.getAttribute("style")).toContain("var(--cat-salary)");
	});

	test("a description is a small line, and without one no empty line is left", () => {
		const { unmount } = renderDetail(row({ description: "Weekly shop" }));
		expect(screen.getByText("Weekly shop")).toHaveClass("text-caption");
		unmount();
		renderDetail(row({ description: null }));
		expect(
			screen.getByText("Swiggy").parentElement!.querySelectorAll("p"),
		).toHaveLength(1);
	});

	test("the amount is the readout, green for money in, in the user's grouping", () => {
		const { container } = renderDetail(
			row({ type: "income", category: "salary", amountMinor: 12345678 }),
		);
		const figure = container.querySelector(".text-readout")!;
		expect(figure).toHaveTextContent("1,23,456");
		expect(figure.closest(".text-pos")).toHaveTextContent("+₹1,23,456.78");
	});

	test("Close is small and plain; Duplicate is outlined and Delete is red", () => {
		renderDetail();
		expect(screen.getByRole("button", { name: "Close details" })).toHaveClass(
			"size-8",
			"bg-transparent",
		);
		expect(screen.getByRole("button", { name: "Duplicate" })).toHaveClass(
			"border-line-strong",
		);
		expect(screen.getByRole("button", { name: "Delete" })).toHaveClass(
			"text-neg",
		);
	});

	test("each action says its key, while the page listens to it", () => {
		function Keys() {
			useTransactionShortcuts({
				actionable: true,
				canClear: true,
				onEdit: vi.fn(),
				onDuplicate: vi.fn(),
				onRemove: vi.fn(),
				onClear: vi.fn(),
			});
			return null;
		}
		renderDetail();
		renderInApp(<Keys />);
		const key = (name: string) =>
			screen.getByRole("button", { name }).getAttribute("aria-keyshortcuts");
		expect(key("Edit")).toBe("E");
		expect(key("Duplicate")).toBe("D");
		expect(key("Delete")).toMatch(/Delete|Backspace/);
	});
});
