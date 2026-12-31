import { onlineManager } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import {
	GOLDEN_BLOCK,
	meFor,
	renderInApp,
} from "@/components/app/__tests__/helpers";
import { ok, route } from "../../hooks/__tests__/helpers";
import { fieldsOf } from "../../lib/conflict";
import {
	changedAnswer,
	listPage,
	subscriptionAnswer,
	subscriptionItem,
} from "../../lib/__tests__/fixtures";
import {
	type OpenDialog,
	SubscriptionDialogs,
	type SubscriptionDialogsProps,
} from "../SubscriptionDialogs";
import { FORMATS } from "./rows";

const network = setupServer();
beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
	network.resetHandlers();
	onlineManager.setOnline(true);
	vi.restoreAllMocks();
});
afterAll(() => network.close());

const NETFLIX = subscriptionItem("netflix");
const LOCALE = {
	...FORMATS,
	timezone: "Asia/Kolkata",
	weekStart: "monday" as const,
};

const NO_CONFLICT: SubscriptionDialogsProps["notices"] = {
	conflict: null,
	isUndoing: false,
	closeConflict: vi.fn(),
	keepMine: vi.fn(),
	keepTheirs: vi.fn(),
};

function setup(
	dialog: OpenDialog | null,
	notices: SubscriptionDialogsProps["notices"] = NO_CONFLICT,
) {
	// What the dialogs read: the profile, the payees an Add lists and a Subscription's charges.
	route(network, "get", "/api/me", () => ok(meFor("u1", GOLDEN_BLOCK)));
	route(network, "get", "/api/payees", () => ok({ items: [], currency: "INR" }));
	route(network, "get", "/api/transactions", () => ok(listPage([])));
	const handlers = {
		onClose: vi.fn(),
		onSaved: vi.fn(),
		onCancelInstead: vi.fn(),
	};
	renderInApp(
		<SubscriptionDialogs
			dialog={dialog}
			items={[NETFLIX]}
			locale={LOCALE}
			{...handlers}
			notices={notices}
		/>,
	);
	return { ...handlers, user: userEvent.setup() };
}

describe("the dialog the page has open", () => {
	test("none open shows nothing", () => {
		setup(null);
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	test("Add opens the Subscription dialog for nobody", async () => {
		setup({ kind: "add", item: null });
		expect(
			await screen.findByRole("dialog", { name: "Add a Subscription" }),
		).toBeVisible();
	});

	test.each([
		["edit", "Edit Netflix"],
		["cancel", "Cancel Netflix?"],
		["resume", "Resume Netflix?"],
		["pause", "Pause Netflix"],
	] as const)(
		"%s opens its dialog for its Subscription, and only that one",
		async (kind, title) => {
			setup({ kind, item: NETFLIX });
			expect(await screen.findByRole("dialog", { name: title })).toBeVisible();
			expect(screen.getAllByRole("dialog")).toHaveLength(1);
		},
	);

	test("delete opens its confirmation for its Subscription", async () => {
		setup({ kind: "delete", item: NETFLIX });
		expect(
			await screen.findByRole("alertdialog", { name: "Delete Netflix?" }),
		).toBeVisible();
	});

	test.each(["cancel", "resume", "pause", "delete"] as const)(
		"%s with no Subscription opens nothing",
		(kind) => {
			setup({ kind, item: null });
			expect(screen.queryByRole("dialog")).toBeNull();
			expect(screen.queryByRole("alertdialog")).toBeNull();
		},
	);

	test("a conflict opens its view beside no dialog", async () => {
		setup(null, {
			...NO_CONFLICT,
			conflict: {
				current: subscriptionAnswer("netflix"),
				yours: fieldsOf(NETFLIX),
				line: "Keep mine puts it back.",
				isDelete: false,
			},
		});
		expect(
			await screen.findByRole("dialog", {
				name: "This Subscription changed on another device",
			}),
		).toBeVisible();
		expect(screen.getAllByRole("dialog")).toHaveLength(1);
		expect(screen.getByText("Keep mine puts it back.")).toBeVisible();
	});
});

describe("what the dialogs report", () => {
	const button = (name: string | RegExp) => screen.getByRole("button", { name });
	const PATH = `/api/subscriptions/${NETFLIX.id}`;
	const confirm = async (
		user: ReturnType<typeof userEvent.setup>,
		name: string | RegExp,
	) => {
		await waitFor(() =>
			expect(button(name)).not.toHaveAttribute("aria-disabled", "true"),
		);
		await user.click(button(name));
	};

	test.each([
		["add", "Cancel"],
		["edit", "Cancel"],
		["cancel", "Keep Netflix"],
		["resume", "Not now"],
		["pause", "Not now"],
		["delete", "Keep Netflix"],
	] as const)("%s closes from its %s", async (kind, name) => {
		const { user, onClose } = setup({
			kind,
			item: kind === "add" ? null : NETFLIX,
		});
		if (kind === "add") await user.keyboard("{Tab}");
		await user.click(button(name));
		expect(onClose).toHaveBeenCalledOnce();
	});

	test.each([
		["cancel", "Cancel Netflix"],
		["resume", "Resume Netflix"],
		["pause", /^Pause until/],
	] as const)("%s reports what it saved", async (kind, name) => {
		route(network, "patch", PATH, () =>
			ok(
				changedAnswer(
					subscriptionAnswer("netflix", { version: NETFLIX.version + 1 }),
				),
			),
		);
		const { user, onSaved } = setup({ kind, item: NETFLIX });
		await confirm(user, name);
		await waitFor(() =>
			expect(onSaved).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({ kind }),
			),
		);
	});

	test("Edit reports what it saved", async () => {
		route(network, "patch", PATH, () =>
			ok(
				changedAnswer(
					subscriptionAnswer("netflix", { version: NETFLIX.version + 1 }),
				),
			),
		);
		const { user, onSaved } = setup({ kind: "edit", item: NETFLIX });
		await user.type(screen.getByRole("textbox", { name: "Name" }), " Two");
		await confirm(user, "Save changes");
		await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
	});

	test("Delete reports what it deleted, and hands on to Cancel instead", async () => {
		route(network, "delete", PATH, () =>
			ok({
				changeDate: "2026-11-02",
				chargesCreated: 0,
				chargesKept: 2,
				chargesDeleted: 0,
				months: [],
			}),
		);
		const { user, onSaved, onCancelInstead } = setup({
			kind: "delete",
			item: NETFLIX,
		});
		await user.click(button("cancel it instead"));
		expect(onCancelInstead).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ id: NETFLIX.id }),
		);
		await confirm(user, "Delete Netflix");
		await waitFor(() =>
			expect(onSaved).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({ kind: "delete" }),
			),
		);
	});
});

describe("the conflict view's buttons", () => {
	const conflicted = (
		changes: Partial<SubscriptionDialogsProps["notices"]> = {},
		isDelete = false,
	) => {
		const notices = {
			...NO_CONFLICT,
			closeConflict: vi.fn(),
			keepMine: vi.fn(),
			keepTheirs: vi.fn(),
			conflict: {
				current: subscriptionAnswer("netflix", { amountMinor: 79900 }),
				yours: fieldsOf(NETFLIX),
				line: "Keep mine puts it back.",
				isDelete,
			},
			...changes,
		};
		return { ...notices, ...setup(null, notices) };
	};
	const button = (name: string) => screen.getByRole("button", { name });

	test("Keep mine, Keep theirs and Escape each do their own thing", async () => {
		const { user, keepMine, keepTheirs, closeConflict } = conflicted();
		await user.click(button("Keep mine"));
		expect(keepMine).toHaveBeenCalledOnce();
		await user.click(button("Keep theirs"));
		expect(keepTheirs).toHaveBeenCalledOnce();
		expect(closeConflict).not.toHaveBeenCalled();
		await user.keyboard("{Escape}");
		expect(closeConflict).toHaveBeenCalledOnce();
	});

	test("shows what differs, both values", () => {
		conflicted();
		expect(screen.getByText("₹649.00")).toBeVisible();
		expect(screen.getByText("₹799.00")).toBeVisible();
	});

	test("while it writes, Keep mine waits", async () => {
		const { user, keepMine } = conflicted({ isUndoing: true });
		await user.click(screen.getByRole("button", { name: /Keep mine/ }));
		expect(keepMine).not.toHaveBeenCalled();
	});

	test("a delete's buttons are Delete anyway and Keep it", () => {
		conflicted({}, true);
		expect(button("Delete anyway")).toBeVisible();
		expect(button("Keep it")).toBeVisible();
	});
});
