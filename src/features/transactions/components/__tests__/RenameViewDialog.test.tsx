import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";

import { renderInApp } from "@/components/app/__tests__/helpers";
import { Toaster } from "@/components/feedback/Toaster";
import { testNetwork } from "@/hooks/__tests__/helpers";
import type { SavedView } from "@/lib/transactions/views";
import { ok, refuse, route } from "../../hooks/__tests__/helpers";
import { idOf } from "../../lib/__tests__/fixtures";
import { RenameViewDialog, type RenameViewDialogProps } from "../RenameViewDialog";

const network = testNetwork({ restoreMocks: true });

const FOOD: SavedView = {
	id: idOf(1),
	name: "Food last month",
	filter: { range: "last_month", cat: ["food"] },
	sort: "date",
	dir: "desc",
	group: "day",
	version: 1,
	createdAt: "2026-11-01T06:30:00.000Z",
	updatedAt: "2026-11-01T06:30:00.000Z",
};
const PATH = `/api/transaction-views/${FOOD.id}`;

function show(props: Partial<RenameViewDialogProps> = {}) {
	const onClose = vi.fn();
	route(network, "get", "/api/transaction-views", () => ok({ items: [FOOD] }));
	renderInApp(
		<>
			<RenameViewDialog
				view={FOOD}
				others={["Rent"]}
				onClose={onClose}
				isOffline={false}
				{...props}
			/>
			<Toaster />
		</>,
	);
	return { onClose, user: userEvent.setup() };
}
const dialog = () => screen.getByRole("dialog", { name: "Rename view" });
const name = () => within(dialog()).getByRole("textbox", { name: "Name" });
const save = () => within(dialog()).getByRole("button", { name: "Save" });

describe("RenameViewDialog (BR-F03-69)", () => {
	test("sends the new name at the view's version, says so quietly, then closes", async () => {
		const seen = route(network, "patch", PATH, () =>
			ok({ ...FOOD, name: "Food", version: 2 }),
		);
		const { onClose, user } = show();
		await user.clear(name());
		await user.type(name(), "Food");
		await user.click(save());
		const toast = await screen.findByText("View renamed.");
		expect(seen).toHaveLength(1);
		expect(seen[0]!.body).toEqual({ name: "Food" });
		expect(seen[0]!.headers.get("if-match")).toBe('"1"');
		expect(toast.parentElement!.querySelector("svg.text-neg-soft")).toBeNull();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
	});

	test("a name another view has is refused with no request", async () => {
		const seen = route(network, "patch", PATH, () => ok(FOOD));
		const { onClose, user } = show();
		await user.clear(name());
		await user.type(name(), "rent");
		await user.click(save());
		await waitFor(() => expect(name()).toHaveAttribute("aria-invalid", "true"));
		expect(seen).toEqual([]);
		expect(onClose).not.toHaveBeenCalled();
	});

	test.each([
		["an ended session", 401, "unauthenticated"],
		["a missing profile", 403, "profile_required"],
	])(
		"%s keeps it open with the text and no message of its own",
		async (_, status, code) => {
			const seen = route(network, "patch", PATH, () => refuse(status, code));
			const { onClose, user } = show();
			await user.type(name(), "!");
			await user.click(save());
			await waitFor(() => expect(seen).toHaveLength(1));
			await waitFor(() => expect(name()).toBeEnabled());
			expect(name()).toHaveValue("Food last month!");
			expect(name()).not.toHaveAttribute("aria-invalid");
			expect(within(dialog()).queryByRole("alert")).toBeNull();
			expect(onClose).not.toHaveBeenCalled();
		},
	);

	test("a view deleted elsewhere closes it with a toast marked as an error", async () => {
		route(network, "patch", PATH, () => refuse(404, "not_found"));
		const { onClose, user } = show();
		await user.type(name(), "!");
		await user.click(save());
		const text = await screen.findByText(
			"This view was deleted on another device.",
		);
		expect(
			text.closest("[data-sonner-toast]")!.querySelector("svg.text-neg-soft"),
		).not.toBeNull();
		await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
	});

	test("no answer keeps it open and says so in the dialog", async () => {
		route(network, "patch", PATH, () => HttpResponse.error());
		const { onClose, user } = show();
		await user.type(name(), "!");
		await user.click(save());
		expect(await within(dialog()).findByRole("alert")).toHaveTextContent(
			"Your change wasn't saved. Try again.",
		);
		expect(onClose).not.toHaveBeenCalled();
	});

	test("takes a className", () => {
		show({ className: "probe" });
		expect(document.querySelector(".probe")).toContainElement(dialog());
	});
});
