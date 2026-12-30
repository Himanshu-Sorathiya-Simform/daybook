import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { renderInApp } from "@/components/app/__tests__/helpers";
import { ShortcutsDialog } from "@/components/app/ShortcutsDialog";
import { testNetwork } from "@/hooks/__tests__/helpers";
import type { GroupTotal } from "@/lib/transactions/answers";
import type { LabelLocale } from "@/lib/transactions/labels";
import { DEFAULT_LIST } from "@/lib/transactions/url";
import { ok, refuse, route } from "../../hooks/__tests__/helpers";
import { idOf, page, row } from "../../lib/__tests__/fixtures";
import { TransactionList, type TransactionListProps } from "../TransactionList";

const network = testNetwork({ restoreMocks: true });

// jsdom has no IntersectionObserver. Nothing scrolls here, so pages load only by a press.
beforeEach(() => {
	vi.stubGlobal(
		"IntersectionObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
	return () => vi.unstubAllGlobals();
});

const IN: LabelLocale = {
	today: "2026-11-02",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
	numberLocale: "hi-IN-u-nu-latn",
	currency: "INR",
};

type Respond = Parameters<typeof route>[3];

function show(respond: Respond, props: Partial<TransactionListProps> = {}) {
	const seen = route(network, "get", "/api/transactions", respond);
	const view = renderInApp(
		<TransactionList
			filter={{}}
			list={DEFAULT_LIST}
			locale={IN}
			onClearFilters={() => {}}
			onAdd={() => {}}
			selectedId={null}
			onSelect={() => {}}
			selectionFollowsFocus={false}
			{...props}
		/>,
	);
	return { ...view, seen, user: userEvent.setup() };
}

const food = (outMinor: number): GroupTotal => ({
	key: "food",
	label: null,
	count: 12,
	inMinor: 0,
	outMinor,
	toGoalsMinor: 0,
});

/** Six pages of two food rows, so loading the sixth drops the first; every answer has the
 * group's total as it stood then, 100 more each time. `refused` answers a cursor with a 500. */
function sixPages(refused?: string): Respond {
	let answers = 0;
	return ({ path }) => {
		const cursor = new URL(path, "http://x").searchParams.get("cursor");
		if (cursor !== null && cursor === refused) return refuse(500, "internal");
		const n =
			cursor === null ? 0
			: cursor.startsWith("p") ? Number(cursor.slice(1))
			: Number(cursor.slice(1)) - 1;
		answers += 1;
		return ok(
			page({
				items: [1, 2].map((i) =>
					row({ id: idOf(n * 2 + i), payee: `Payee ${n * 2 + i}` }),
				),
				nextCursor: n < 5 ? `p${n + 1}` : null,
				prevCursor: n === 0 ? null : `q${n}`,
				groups: [food(answers * 10000)],
			}),
		);
	};
}

const button = (name: string) => screen.getByRole("button", { name });
const names = () =>
	screen
		.getAllByRole("row")
		.filter((each) => each.hasAttribute("data-key"))
		.map((each) => each.getAttribute("aria-label")?.split(",")[0]);
const live = () =>
	within(screen.getByRole("grid").closest("section")!).getByRole("status");

async function loadAll(user: ReturnType<typeof userEvent.setup>) {
	await screen.findByRole("grid");
	for (let last = 4; last <= 12; last += 2) {
		await user.click(button("Load more"));
		await waitFor(() => expect(names().at(-1)).toBe(`Payee ${last}`));
	}
}

describe("Load earlier (BR-F03-30, BR-F03-56)", () => {
	const byCategory = { list: { ...DEFAULT_LIST, group: "category" } } as const;

	test("the page it brings has the last say on its group's total", async () => {
		const { user } = show(sixPages(), byCategory);
		await loadAll(user);
		// The sixth answer's total.
		expect(screen.getByRole("rowheader")).toHaveTextContent("₹600.00");
		await user.click(button("Load earlier"));
		await waitFor(() => expect(names()[0]).toBe("Payee 1"));
		expect(screen.getByRole("rowheader")).toHaveTextContent("₹700.00");
	});

	test("a failed load says nothing new and keeps the rows, the totals and the button", async () => {
		const { seen, user } = show(sixPages("q1"), byCategory);
		await loadAll(user);
		const said = live().firstElementChild;
		await user.click(button("Load earlier"));
		await waitFor(() => expect(seen.at(-1)!.path).toContain("cursor=q1"));
		await waitFor(() =>
			expect(button("Load earlier")).not.toHaveAttribute(
				"aria-disabled",
				"true",
			),
		);
		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(live().firstElementChild).toBe(said);
		expect(names()[0]).toBe("Payee 3");
		expect(screen.getByRole("rowheader")).toHaveTextContent("₹600.00");
	});

	test("is a small quiet button that shows it is loading", async () => {
		const pages = sixPages();
		let answer: () => void = () => {};
		const { user } = show(async (request, index) => {
			if (request.path.includes("cursor=q1"))
				await new Promise<void>((resolve) => {
					answer = resolve;
				});
			return pages(request, index);
		});
		await loadAll(user);
		expect(button("Load earlier")).toHaveClass("h-8", "bg-page");
		expect(button("Load earlier").querySelector(".animate-spin")).toBeNull();
		await user.click(button("Load earlier"));
		await waitFor(() =>
			expect(
				screen
					.getByRole("button", { name: /Load earlier/ })
					.querySelector(".animate-spin"),
			).not.toBeNull(),
		);
		answer();
		await waitFor(() => expect(names()[0]).toBe("Payee 1"));
	});
});

describe("the list's look", () => {
	const one = () => ok(page({ items: [row()], nextCursor: "p1" }));

	test("Load more is a quiet button of the usual size", async () => {
		show(one);
		expect(await screen.findByRole("button", { name: "Load more" })).toHaveClass(
			"h-9.5",
			"bg-page",
		);
	});

	test("its frame has the list's own padding and takes a className", async () => {
		show(one, { className: "probe" });
		const frame = (await screen.findByRole("grid")).closest("section");
		expect(frame).toHaveClass(
			"probe",
			"px-5",
			"pt-1.5",
			"pb-3.5",
			"max-md:px-4",
		);
	});

	test("while it loads, its frame is no section, since it has no name yet", () => {
		const { container } = show(() => new Promise(() => {}));
		expect(
			screen.getByRole("status", { name: "Loading Transactions" }),
		).toHaveAttribute("aria-busy", "true");
		expect(container.querySelector("section")).toBeNull();
	});
});

describe("the list's keys (BR-F03-52)", () => {
	test("Enter is in the shortcut list with its name, under Transactions", async () => {
		route(network, "get", "/api/transactions", () =>
			ok(page({ items: [row()] })),
		);
		renderInApp(
			<>
				<TransactionList
					filter={{}}
					list={DEFAULT_LIST}
					locale={IN}
					onClearFilters={() => {}}
					onAdd={() => {}}
					selectedId={row().id}
					onSelect={() => {}}
					onOpen={() => {}}
					selectionFollowsFocus={false}
				/>
				<ShortcutsDialog
					isOpen
					onOpenChange={() => {}}
				/>
			</>,
		);
		const group = await screen.findByRole("region", { name: "Transactions" });
		expect(
			within(group).getByText("Open the selected Transaction")
				.nextElementSibling,
		).toHaveTextContent(/Enter|↵/);
	});
});
