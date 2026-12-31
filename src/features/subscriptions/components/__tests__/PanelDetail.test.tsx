import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { useHotkey, HotkeysProvider } from "@tanstack/react-hotkeys";
import userEvent from "@testing-library/user-event";
import { delay } from "msw";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import {
	offline,
	ok,
	refuse,
	route,
	type Seen,
	testClient,
	testNetwork,
} from "../../hooks/__tests__/helpers";
import { DELETE_KEYS } from "@/lib/shortcut-keys";
import type { SubscriptionItem } from "../../lib/types";
import { charge, listPage, subscriptionItem } from "../../lib/__tests__/fixtures";
import { PanelDetail } from "../PanelDetail";
import { FORMATS } from "./rows";

const network = testNetwork();

const IN = { ...FORMATS };
const NETFLIX = subscriptionItem("netflix");

const paid = (
	item: SubscriptionItem,
	dueOn: string,
	changes: Parameters<typeof charge>[0] = {},
) =>
	charge({
		subscriptionId: item.id,
		dueOn,
		occurredOn: dueOn,
		amountMinor: item.amountMinor,
		...changes,
	});

function setup(
	item: SubscriptionItem = NETFLIX,
	charges:
		| ReturnType<typeof charge>[]
		| ((request: Seen) => Response | Promise<Response>) = [
		paid(NETFLIX, "2026-09-05"),
		paid(NETFLIX, "2026-10-05"),
	],
	selectedDue: string | null = null,
	around: (panel: ReactNode) => ReactNode = (panel) => panel,
) {
	const reads = route(
		network,
		"get",
		"/api/transactions",
		Array.isArray(charges) ? () => ok(listPage(charges)) : charges,
	);
	const onClose = vi.fn();
	const onViewCharges = vi.fn();
	const onAction = vi.fn();
	const onStatusAction = vi.fn();
	const onUndoSkip = vi.fn();
	const client = testClient();
	const element = (due: string | null) => (
		<AppProviders
			navigate={vi.fn()}
			queryClient={client}
		>
			{around(
				<PanelDetail
					item={item}
					formats={IN}
					onClose={onClose}
					onViewCharges={onViewCharges}
					onAction={onAction}
					onStatusAction={onStatusAction}
					onUndoSkip={onUndoSkip}
					selectedDue={due}
				/>,
			)}
		</AppProviders>
	);
	const view = render(element(selectedDue));
	return {
		reads,
		onClose,
		onViewCharges,
		onAction,
		onStatusAction,
		onUndoSkip,
		again: (due: string | null) => view.rerender(element(due)),
		user: userEvent.setup(),
	};
}

const lines = () => within(screen.getByRole("list")).getAllByRole("listitem");

describe("the header and figures (BR-F05-40, AC-F05-37)", () => {
	test("labels the panel Subscription and names the Subscription with its category", async () => {
		setup();
		expect(screen.getByRole("heading", { name: "Subscription" })).toBeVisible();
		expect(screen.getByRole("heading", { name: "Netflix" })).toBeVisible();
		expect(screen.getByText("Entertainment")).toBeVisible();
		await screen.findByRole("list");
	});

	test("shows the amount large with its cadence, and the schedule line under it", async () => {
		setup();
		expect(screen.getByText("₹649.00")).toBeVisible();
		expect(screen.getByText("a month")).toBeVisible();
		expect(
			screen.getByText(
				"Every month on the 5th, since 5 Sept 2026 · ₹7,788.00 a year",
			),
		).toBeVisible();
		await screen.findByRole("list");
	});

	test("a yearly Subscription adds its monthly equivalent to the line", async () => {
		const prime = subscriptionItem("amazonPrime");
		setup(prime, [paid(prime, "2026-10-12")]);
		expect(screen.getByText("a year")).toBeVisible();
		expect(screen.getByText(/≈ ₹124\.92 a month/)).toBeVisible();
		await screen.findByRole("list");
	});

	test("badges: Ends for an ending one, Paused until for a paused one", async () => {
		setup(
			subscriptionItem("netflix", { status: "ending", endDate: "2026-12-31" }),
		);
		expect(screen.getByText("Ends 31 Dec 2026")).toBeVisible();
		await screen.findByRole("list");
		cleanup();
		setup(
			subscriptionItem("netflix", {
				status: "paused",
				nextDueOn: "2027-01-05",
				pause: { from: "2026-11-05", until: "2027-01-05" },
			}),
		);
		const badge = screen.getByText("Paused until 5 Jan 2027");
		expect(badge.querySelector("svg")).not.toBeNull();
		await screen.findByRole("list");
	});

	test("an upcoming one reads Starts", async () => {
		setup(
			subscriptionItem("netflix", {
				status: "upcoming",
				startDate: "2026-12-05",
				nextDueOn: "2026-12-05",
			}),
			[],
		);
		expect(screen.getByText("Starts 5 Dec")).toBeVisible();
		await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
	});

	test("a long name wraps and is the whole name", async () => {
		const name =
			"A very long Subscription name that goes on and on until it wraps";
		setup(subscriptionItem("netflix", { name }));
		expect(screen.getByRole("heading", { name })).toHaveClass("break-words");
		await screen.findByRole("list");
	});
});

describe("the pinned header (D-621)", () => {
	test("the header row stays at the panel's top edge while the rest scrolls", async () => {
		setup();
		const header = screen.getByRole("heading", {
			name: "Subscription",
		}).parentElement;
		expect(header).toHaveClass(
			"sticky",
			"-top-5",
			"-mt-5",
			"pt-5",
			"z-10",
			"bg-section",
		);
		await screen.findByRole("list");
	});
});

describe("the status box and the buttons built so far", () => {
	test("reads the next charge, with Skip this one, which asks to skip it", async () => {
		const { user, onStatusAction } = setup();
		expect(screen.getByText(/Next charge/).parentElement).toHaveTextContent(
			"Next charge Thu, 5 Nov, in 3 days.",
		);
		await user.click(screen.getByRole("button", { name: "Skip this one" }));
		expect(onStatusAction).toHaveBeenCalledExactlyOnceWith("skip");
		await screen.findByRole("list");
	});

	test.each([
		["paused", ["Resume now", "Change"]],
		// The box and the footer both offer Resume (BR-F05-40).
		["ended", ["Resume", "Resume"]],
	] as const)("a %s Subscription's panel has %j", async (status, names) => {
		setup(
			subscriptionItem("netflix", {
				status,
				endDate: status === "ended" ? "2026-09-30" : null,
				pause:
					status === "paused" ?
						{ from: "2026-11-05", until: "2027-01-05" }
					:	null,
			}),
		);
		for (const name of new Set(names)) {
			expect(screen.getAllByRole("button", { name })).toHaveLength(
				names.filter((each) => each === name).length,
			);
		}
		await screen.findByRole("list");
	});

	test("the footer has Edit, Pause, Cancel Subscription and Delete, each asking for its action", async () => {
		const { user, onAction } = setup();
		await screen.findByRole("list");
		expect(
			within(screen.getByRole("button", { name: "Edit" }).parentElement!)
				.getAllByRole("button")
				.map((button) => button.textContent),
		).toEqual(["Edit", "Pause", "Cancel Subscription", "Delete"]);
		for (const [name, action] of [
			["Pause", "pause"],
			["Cancel Subscription", "cancel"],
			["Delete", "delete"],
		] as const) {
			await user.click(screen.getByRole("button", { name }));
			expect(onAction).toHaveBeenLastCalledWith(action);
		}
	});

	test("Edit asks to edit this Subscription", async () => {
		const { user, onAction } = setup();
		await screen.findByRole("list");
		await user.click(screen.getByRole("button", { name: "Edit" }));
		expect(onAction).toHaveBeenCalledExactlyOnceWith("edit");
	});

	test("the key hint names only the keys that act on it", async () => {
		setup();
		expect(
			screen.getByText(
				"E to edit · S to skip · P to pause · C to cancel · Delete to delete · Up and down arrows move · Esc to close",
			),
		).toBeVisible();
		await screen.findByRole("list");
	});

	test("an ended one's hint offers resume and not skip", async () => {
		setup(
			subscriptionItem("netflix", {
				status: "ended",
				endDate: "2026-09-30",
				nextDueOn: null,
			}),
		);
		expect(
			screen.getByText(
				"E to edit · R to resume · Delete to delete · Up and down arrows move · Esc to close",
			),
		).toBeVisible();
		await screen.findByRole("list");
	});
});

describe("Close details and View charges", () => {
	test("Close details asks to close", async () => {
		const { user, onClose } = setup();
		await user.click(screen.getByRole("button", { name: "Close details" }));
		expect(onClose).toHaveBeenCalledOnce();
		await screen.findByRole("list");
	});

	test("View charges asks to open the Subscription's charges", async () => {
		const { user, onViewCharges } = setup();
		await user.click(
			await screen.findByRole("button", { name: "View charges" }),
		);
		expect(onViewCharges).toHaveBeenCalledOnce();
	});

	test("Paid so far names the sum and count, from the list's figures", async () => {
		setup();
		expect(screen.getByText("Paid so far ₹1,298.00 · 2 charges")).toBeVisible();
		await screen.findByRole("list");
	});

	test("one charge reads 1 charge", async () => {
		const cult = subscriptionItem("cultGym");
		setup(cult, [paid(cult, "2026-09-10")]);
		expect(screen.getByText("Paid so far ₹1,500.00 · 1 charge")).toBeVisible();
		await screen.findByRole("list");
	});

	test("no charge reads no Paid so far and no View charges", async () => {
		const none = subscriptionItem("netflix", { chargeCount: 0, paidMinor: 0 });
		setup(none, []);
		await screen.findByRole("list");
		expect(screen.queryByText(/Paid so far/)).toBeNull();
		expect(screen.queryByRole("button", { name: "View charges" })).toBeNull();
	});
});

describe("the charges (BR-F05-40, BR-F05-48, AC-F05-33)", () => {
	test("asks for the Subscription's whole charges once", async () => {
		const { reads } = setup();
		await screen.findByRole("list");
		expect(reads).toHaveLength(1);
		expect(reads[0]!.path).toContain(`sub=${NETFLIX.id}`);
		expect(reads[0]!.path).toContain("limit=100");
		expect(reads[0]!.path).toContain("group=none");
	});

	test("shows skeleton lines while they load, as a busy status", async () => {
		setup(NETFLIX, async () => {
			await delay("infinite");
			return ok(listPage([]));
		});
		const loading = screen.getByRole("status", { name: "Loading charges" });
		expect(loading).toHaveAttribute("aria-busy", "true");
		expect(screen.queryByRole("list")).toBeNull();
	});

	describe("the skeleton holds the timeline's place (BR-F05-40)", () => {
		const waiting = async () => {
			await delay("infinite");
			return ok(listPage([]));
		};
		const placeholderLines = () =>
			screen
				.getByRole("status", { name: "Loading charges" })
				.querySelectorAll(".py-2\\.5");

		// AC-F05-39
		test("as many lines as the timeline will have: Netflix's 2 charges and 2 to come make 4", () => {
			setup(NETFLIX, waiting);
			expect(placeholderLines()).toHaveLength(4);
		});

		test("a skipped date counts: Cult Gym's one charge, one skip and two to come make 4", () => {
			setup(subscriptionItem("cultGym"), waiting);
			expect(placeholderLines()).toHaveLength(4);
		});

		test("never more than 7, with a button-sized bar for Show all", () => {
			setup(
				subscriptionItem("netflix", { chargeCount: 30, paidMinor: 1946700 }),
				waiting,
			);
			expect(placeholderLines()).toHaveLength(7);
			expect(
				screen
					.getByRole("status", { name: "Loading charges" })
					.querySelector(".h-8"),
			).not.toBeNull();
		});

		test("an ended Subscription with no charge holds one line of text, for No charges yet.", () => {
			setup(
				subscriptionItem("netflix", {
					status: "ended",
					endDate: "2026-09-04",
					nextDueOn: null,
					chargeCount: 0,
					paidMinor: 0,
				}),
				waiting,
			);
			expect(placeholderLines()).toHaveLength(0);
		});

		test("the real timeline takes the same number of lines when it arrives", async () => {
			setup();
			await screen.findByRole("list");
			expect(lines()).toHaveLength(4);
		});

		test("the skeleton goes when the charges arrive, and so does its status", async () => {
			setup();
			expect(
				screen.getByRole("status", { name: "Loading charges" }),
			).toBeVisible();
			await screen.findByRole("list");
			expect(
				screen.queryByRole("status", { name: "Loading charges" }),
			).toBeNull();
		});
	});

	test("lists the timeline newest first once they load", async () => {
		setup();
		await screen.findByRole("list");
		expect(lines().map((li) => li.textContent)).toEqual([
			"5 Dec 2026₹649.00After that",
			"5 Nov 2026₹649.00Next. Added to Transactions on the day.",
			"5 Oct 2026₹649.00Charged",
			"5 Sept 2026₹649.00Charged",
		]);
		expect(screen.queryByRole("status")).toBeNull();
	});

	test("a failed read says so with Retry, never part of the set, and Retry loads them", async () => {
		let fail = true;
		const { user, reads } = setup(NETFLIX, () =>
			fail ?
				refuse(500, "internal_error")
			:	ok(listPage([paid(NETFLIX, "2026-10-05")])),
		);
		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Charges could not be loaded.");
		expect(screen.queryByRole("list")).toBeNull();
		fail = false;
		await user.click(screen.getByRole("button", { name: "Retry" }));
		await screen.findByRole("list");
		expect(screen.queryByRole("alert")).toBeNull();
		expect(reads).toHaveLength(2);
	});

	test("a failing second page shows the failure, not the first page's rows", async () => {
		const first = Array.from({ length: 2 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 8}-05`),
		);
		setup(NETFLIX, (request) =>
			request.path.includes("cursor=") ?
				refuse(500, "internal_error")
			:	ok({ ...listPage(first), nextCursor: "next-page" }),
		);
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Charges could not be loaded.",
		);
		expect(screen.queryByRole("list")).toBeNull();
	});

	test("no charge and nothing to come reads No charges yet.", async () => {
		const ended = subscriptionItem("netflix", {
			status: "ended",
			endDate: "2026-09-04",
			nextDueOn: null,
			chargeCount: 0,
			paidMinor: 0,
		});
		setup(ended, []);
		expect(await screen.findByText("No charges yet.")).toBeVisible();
		expect(screen.queryByRole("list")).toBeNull();
	});

	test("a skipped date and an edited charge read as such", async () => {
		const cult = subscriptionItem("cultGym");
		setup(cult, [paid(cult, "2026-09-10", { edited: true })]);
		await screen.findByRole("list");
		expect(screen.getByText("Charged · edited")).toBeVisible();
		expect(
			screen.getByText("You deleted this charge. Daybook won't add it again."),
		).toBeVisible();
	});

	test("more than 7 lines show 7 with Show all, and Show fewer goes back", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		const { user } = setup(NETFLIX, many);
		await screen.findByRole("list");
		expect(lines()).toHaveLength(7);
		await user.click(screen.getByRole("button", { name: /^Show all/ }));
		expect(lines().length).toBeGreaterThan(7);
		await user.click(screen.getByRole("button", { name: "Show fewer" }));
		expect(lines()).toHaveLength(7);
	});

	test("a skipped future date has Undo skip, which asks to bring that date back", async () => {
		const { user, onUndoSkip } = setup(
			subscriptionItem("netflix", { skips: ["2026-11-05"] }),
			[],
		);
		await screen.findByText("You skipped it.");
		await user.click(screen.getByRole("button", { name: "Undo skip" }));
		expect(onUndoSkip).toHaveBeenCalledExactlyOnceWith("2026-11-05");
	});
});

describe("the date the calendar marks (BR-F05-38)", () => {
	const marked = () =>
		lines().filter((line) => line.classList.contains("bg-accent-soft"));

	// AC-F05-40
	test("tints the line of that date", async () => {
		setup(NETFLIX, undefined, "2026-10-05");
		await screen.findByRole("list");
		expect(marked()).toHaveLength(1);
		expect(marked()[0]).toHaveTextContent("5 Oct 2026");
	});

	test("with no date marked no line is tinted", async () => {
		setup();
		await screen.findByRole("list");
		expect(marked()).toHaveLength(0);
	});

	test("a date the timeline does not hold marks nothing", async () => {
		setup(NETFLIX, undefined, "2026-10-06");
		await screen.findByRole("list");
		expect(marked()).toHaveLength(0);
	});

	test("a mark within the first 7 lines leaves the rest folded", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		setup(NETFLIX, many, "2026-09-05");
		await screen.findByRole("list");
		expect(lines()).toHaveLength(7);
		expect(screen.getByRole("button", { name: /^Show all/ })).toBeVisible();
	});

	// AC-F05-40
	test("a mark past the first 7 lines opens the rest so it shows", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		setup(NETFLIX, many, "2026-01-05");
		await screen.findByRole("list");
		expect(lines().length).toBeGreaterThan(7);
		expect(marked()).toHaveLength(1);
		expect(marked()[0]).toHaveTextContent("5 Jan 2026");
		expect(screen.getByRole("button", { name: "Show fewer" })).toBeVisible();
	});

	test("a mark on the 8th line, the first folded one, opens the rest", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		setup(NETFLIX, many, "2026-04-05");
		await screen.findByRole("list");
		expect(marked()[0]).toHaveTextContent("5 Apr 2026");
		expect(screen.getByRole("button", { name: "Show fewer" })).toBeVisible();
	});

	test("a mark on the 7th line, the last shown, leaves it folded", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		setup(NETFLIX, many, "2026-05-05");
		await screen.findByRole("list");
		expect(lines()).toHaveLength(7);
		expect(marked()[0]).toHaveTextContent("5 May 2026");
	});

	test("Show fewer folds it and it stays folded for that date", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		const { user, again } = setup(NETFLIX, many, "2026-01-05");
		await screen.findByRole("list");
		await user.click(screen.getByRole("button", { name: "Show fewer" }));
		expect(lines()).toHaveLength(7);
		again("2026-01-05");
		expect(lines()).toHaveLength(7);
	});

	test("another date past the 7 lines opens it again after a fold", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		const { user, again } = setup(NETFLIX, many, "2026-01-05");
		await screen.findByRole("list");
		await user.click(screen.getByRole("button", { name: "Show fewer" }));
		again("2026-02-05");
		expect(lines().length).toBeGreaterThan(7);
		expect(marked()[0]).toHaveTextContent("5 Feb 2026");
	});

	test("clearing the mark leaves what was opened as it is", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		const { again } = setup(NETFLIX, many, "2026-01-05");
		await screen.findByRole("list");
		again(null);
		expect(marked()).toHaveLength(0);
		expect(lines()).toHaveLength(7);
	});

	test("Show all still works with no mark", async () => {
		const many = Array.from({ length: 9 }, (_, i) =>
			paid(NETFLIX, `2026-0${i + 1}-05`),
		);
		const { user } = setup(NETFLIX, many);
		await screen.findByRole("list");
		await user.click(screen.getByRole("button", { name: /^Show all/ }));
		expect(lines().length).toBeGreaterThan(7);
	});
});

describe("the note (BR-F05-40)", () => {
	test("shows a note in full under Note", async () => {
		setup(
			subscriptionItem("netflix", { note: "Family plan\nshared with Asha" }),
		);
		const section = screen.getByRole("region", { name: "Note" });
		expect(section).toHaveTextContent("Family plan");
		expect(within(section).getByText(/Family plan/)).toHaveClass(
			"whitespace-pre-line",
		);
		await screen.findByRole("list");
	});

	test("with no note there is no Note section, but an Add a note that opens Edit", async () => {
		const { user, onAction } = setup();
		await screen.findByRole("list");
		expect(screen.queryByRole("region", { name: "Note" })).toBeNull();
		await user.click(screen.getByRole("button", { name: "Add a note" }));
		expect(onAction).toHaveBeenCalledExactlyOnceWith("edit");
	});

	test("with a note there is no Add a note", async () => {
		setup(subscriptionItem("netflix", { note: "Family plan" }));
		await screen.findByRole("list");
		expect(screen.getByRole("region", { name: "Note" })).toBeVisible();
		expect(screen.queryByRole("button", { name: "Add a note" })).toBeNull();
	});
});

/** The page's keys, which the panel's buttons name while they work. */
function Keys() {
	useHotkey("E", vi.fn());
	useHotkey("P", vi.fn());
	useHotkey("R", vi.fn());
	useHotkey("C", vi.fn());
	useHotkey(DELETE_KEYS, vi.fn());
	return null;
}

describe("its small parts", () => {
	test("each button names its key while the page's keys work", async () => {
		setup(NETFLIX, [], null, (panel) => (
			<>
				<Keys />
				{panel}
			</>
		));
		for (const [name, keys] of [
			["Add a note", "E"],
			["Edit", "E"],
			["Pause", "P"],
			["Cancel Subscription", "C"],
			["Delete", "Delete Backspace"],
		] as const) {
			await waitFor(() =>
				expect(screen.getByRole("button", { name })).toHaveAttribute(
					"aria-keyshortcuts",
					keys,
				),
			);
		}
		await screen.findByRole("list");
	});

	test("with single keys off the hint names only the keys that still work", async () => {
		setup(NETFLIX, [], null, (panel) => (
			<HotkeysProvider suspendCharacterKeys>{panel}</HotkeysProvider>
		));
		expect(screen.queryByText(/E to edit/)).toBeNull();
		expect(screen.getByText(/Esc to close/)).toBeVisible();
		await screen.findByRole("list");
	});

	test("the footer's buttons look like what they do", async () => {
		setup();
		await screen.findByRole("list");
		const look = (name: string) => screen.getByRole("button", { name });
		expect(look("Edit")).toHaveClass("bg-accent");
		expect(look("Pause")).toHaveClass("border-line-strong");
		expect(look("Cancel Subscription")).toHaveClass("border-line-strong");
		expect(look("Delete")).toHaveClass("border-neg");
	});

	test("Close details is small and has no outline", async () => {
		setup();
		const close = screen.getByRole("button", { name: "Close details" });
		expect(close).toHaveClass("size-8");
		expect(close).toHaveClass("border-transparent");
		await screen.findByRole("list");
	});

	test("Add a note and View charges are small and quiet", async () => {
		setup();
		await screen.findByRole("list");
		for (const name of ["Add a note", "View charges"]) {
			const button = screen.getByRole("button", { name });
			expect(button).toHaveClass("h-8");
			expect(button).toHaveClass("not-aria-disabled:hover:border-line-strong");
		}
	});

	test("the category is a dot with its name", async () => {
		setup();
		expect(
			screen.getByText("Entertainment").querySelector(".rounded-full"),
		).not.toBeNull();
		await screen.findByRole("list");
	});

	test("only the paused badge has an icon, and badges are outlined", async () => {
		setup(
			subscriptionItem("netflix", {
				status: "paused",
				pause: { from: "2026-11-05", until: "2027-01-05" },
			}),
		);
		const paused = screen.getByText(/^Paused until/);
		expect(paused).toHaveClass("border-line-strong");
		expect(paused.querySelector("svg")).toHaveClass("lucide-pause");
		await screen.findByRole("list");
		cleanup();
		setup(
			subscriptionItem("netflix", { status: "ending", endDate: "2026-12-31" }),
		);
		const ends = screen.getByText(/^Ends 31 Dec/, { selector: "span" });
		expect(ends).toHaveClass("border-line-strong");
		expect(ends.querySelector("svg")).toBeNull();
		await screen.findByRole("list");
	});

	test("the amount is the panel's large figure", async () => {
		setup();
		expect(screen.getByText("₹649.00")).toHaveClass("sr-only");
		await screen.findByRole("list");
	});

	test("the charges are a region named Charges", async () => {
		setup();
		expect(
			within(screen.getByRole("region", { name: "Charges" })).getByRole(
				"heading",
				{ name: "Charges" },
			),
		).toBeVisible();
		await screen.findByRole("list");
	});

	test("charges that wait for a connection say they could not be loaded", async () => {
		const online = offline();
		setup();
		expect(
			await screen.findByText("Charges could not be loaded."),
		).toBeVisible();
		expect(screen.queryByRole("status")).toBeNull();
		online();
	});
});

test("the amount is written in the user's number format", () => {
	setup(subscriptionItem("netflix", { amountMinor: 12_345_600 }));
	expect(
		screen.getByText("₹1,23,456.00", { selector: ".sr-only" }),
	).toBeInTheDocument();
});
