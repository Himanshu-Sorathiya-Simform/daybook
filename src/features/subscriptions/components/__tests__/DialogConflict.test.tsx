import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import type { ChangeRequest } from "../../lib/conflict";
import {
	IN_LOCALE,
	subscriptionAnswer,
	subscriptionItem,
} from "../../lib/__tests__/fixtures";
import { DialogConflict, type DialogConflictProps } from "../DialogConflict";

/** Saved on the other device: another name and amount than the dialog was opened with. */
const CURRENT = subscriptionAnswer("netflix", {
	version: 9,
	name: "Netflix Premium",
	amountMinor: 79900,
});
const CHANGE: ChangeRequest = {
	kind: "change",
	id: CURRENT.id,
	body: { name: "Netflix India" },
};
const DELETE: ChangeRequest = { kind: "delete", id: CURRENT.id, body: {} };

function setup(request: ChangeRequest, props: Partial<DialogConflictProps> = {}) {
	const handlers = {
		onKeepMine: vi.fn(),
		onKeepTheirs: vi.fn(),
		onClose: vi.fn(),
	};
	render(
		<DialogConflict
			conflict={{ current: CURRENT, request }}
			origin={subscriptionItem("netflix")}
			formats={IN_LOCALE}
			isPending={false}
			{...handlers}
			{...props}
		/>,
	);
	return { ...handlers, user: userEvent.setup() };
}

const cells = (label: RegExp) =>
	within(
		screen
			.getAllByRole("row")
			.find((row) => label.test(row.textContent ?? "")) as HTMLElement,
	)
		.getAllByRole("cell")
		.map((cell) => cell.textContent);

describe("a change (BR-F05-34)", () => {
	test("puts the user's fields over the saved ones: what they never touched does not differ", () => {
		setup(CHANGE);
		expect(cells(/^Name/)).toEqual(["Netflix India", "Netflix Premium"]);
		expect(cells(/^Amount/)).toEqual(["₹799.00", "₹799.00"]);
		expect(screen.getAllByText("Differs")).toHaveLength(1);
	});

	test("says what Keep mine does, and each choice does its own", async () => {
		const { user, onKeepMine, onKeepTheirs, onClose } = setup(CHANGE);
		expect(
			screen.getByText(
				"Keep mine saves your change to the Subscription as it is saved now.",
			),
		).toBeVisible();
		await user.click(screen.getByRole("button", { name: "Keep mine" }));
		expect(onKeepMine).toHaveBeenCalledOnce();
		await user.click(screen.getByRole("button", { name: "Keep theirs" }));
		expect(onKeepTheirs).toHaveBeenCalledOnce();
		expect(onClose).not.toHaveBeenCalled();
	});

	test("closing without a choice goes back to the dialog", async () => {
		const { user, onKeepMine, onKeepTheirs, onClose } = setup(CHANGE);
		await user.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalledOnce();
		expect(onKeepMine).not.toHaveBeenCalled();
		expect(onKeepTheirs).not.toHaveBeenCalled();
	});

	test("while Keep mine is sent, the choices wait", async () => {
		const { user, onKeepTheirs, onClose } = setup(CHANGE, { isPending: true });
		await user.click(screen.getByRole("button", { name: "Keep theirs" }));
		await user.keyboard("{Escape}");
		expect(onKeepTheirs).not.toHaveBeenCalled();
		expect(onClose).not.toHaveBeenCalled();
	});
});

describe("a delete (BR-F05-14)", () => {
	test("shows the Subscription as the dialog was opened beside the saved one", () => {
		setup(DELETE);
		expect(cells(/^Name/)).toEqual(["Netflix", "Netflix Premium"]);
		expect(cells(/^Amount/)).toEqual(["₹649.00", "₹799.00"]);
	});

	test("offers Delete anyway and Keep it, and says where its charges go", () => {
		setup(DELETE);
		expect(screen.getByRole("button", { name: "Delete anyway" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Keep it" })).toBeVisible();
		expect(
			screen.getByText(
				"Its charges stay in Transactions as ordinary expenses.",
			),
		).toBeVisible();
	});
});
