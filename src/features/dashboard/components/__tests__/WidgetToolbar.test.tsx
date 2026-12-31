import { getHotkeyManager } from "@tanstack/react-hotkeys";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { WidgetToolbar, type WidgetToolbarProps } from "../WidgetToolbar";

function show(props: Partial<WidgetToolbarProps> = {}) {
	const handlers = { onResize: vi.fn(), onMove: vi.fn(), onHide: vi.fn() };
	const view = render(
		<div
			data-widget="budgets"
			tabIndex={-1}
		>
			<a href="/x">View all</a>
			<WidgetToolbar
				id="budgets"
				size={3}
				canMoveEarlier
				canMoveLater
				{...handlers}
				{...props}
			/>
		</div>,
	);
	return { ...handlers, ...view, user: userEvent.setup() };
}
const toolbar = () => screen.getByRole("toolbar", { name: "Budgets layout" });

describe("a widget's toolbar (BR-F08-25, AC-F08-36)", () => {
	test("is a toolbar named for the widget, with the four sizes, move and hide", () => {
		show();
		const bar = within(toolbar());
		for (const name of [
			"Budgets size ⅓",
			"Budgets size ½",
			"Budgets size ⅔",
			"Budgets size Full",
			"Move Budgets earlier",
			"Move Budgets later",
			"Hide Budgets",
		])
			expect(bar.getByRole("button", { name })).toBeVisible();
	});

	test("the sizes read ⅓ ½ ⅔ Full", () => {
		show();
		expect(
			within(toolbar())
				.getAllByRole("button", { name: /size/ })
				.map((button) => button.textContent),
		).toEqual(["⅓", "½", "⅔", "Full"]);
	});

	test.each([
		[2, "Budgets size ⅓"],
		[3, "Budgets size ½"],
		[4, "Budgets size ⅔"],
		[6, "Budgets size Full"],
	] as const)("a widget of size %s has %s pressed, and only it", (size, name) => {
		show({ size });
		const pressed = within(toolbar())
			.getAllByRole("button", { pressed: true })
			.map((button) => button.getAttribute("aria-label"));
		expect(pressed).toEqual([name]);
	});

	test.each([
		["Budgets size ⅓", 2],
		["Budgets size ⅔", 4],
		["Budgets size Full", 6],
	] as const)("%s sets size %s", async (name, size) => {
		const { onResize, user } = show();
		await user.click(screen.getByRole("button", { name }));
		expect(onResize).toHaveBeenCalledExactlyOnceWith(size);
	});

	test("Move earlier and Move later report their direction", async () => {
		const { onMove, user } = show();
		await user.click(
			screen.getByRole("button", { name: "Move Budgets earlier" }),
		);
		await user.click(screen.getByRole("button", { name: "Move Budgets later" }));
		expect(onMove.mock.calls).toEqual([[-1], [1]]);
	});

	test("Hide reports", async () => {
		const { onHide, user } = show();
		await user.click(screen.getByRole("button", { name: "Hide Budgets" }));
		expect(onHide).toHaveBeenCalledOnce();
	});

	test("at the first place Move earlier is disabled, and Move later is not", () => {
		show({ canMoveEarlier: false });
		expect(
			screen.getByRole("button", { name: "Move Budgets earlier" }),
		).toHaveAttribute("aria-disabled", "true");
		expect(
			screen.getByRole("button", { name: "Move Budgets later" }),
		).not.toHaveAttribute("aria-disabled", "true");
	});

	test("at the last place Move later is disabled, and Move earlier is not", () => {
		show({ canMoveLater: false });
		expect(
			screen.getByRole("button", { name: "Move Budgets later" }),
		).toHaveAttribute("aria-disabled", "true");
		expect(
			screen.getByRole("button", { name: "Move Budgets earlier" }),
		).not.toHaveAttribute("aria-disabled", "true");
	});

	test("a disabled move does nothing when pressed", async () => {
		const { onMove, user } = show({ canMoveEarlier: false });
		await user.click(
			screen.getByRole("button", { name: "Move Budgets earlier" }),
		);
		expect(onMove).not.toHaveBeenCalled();
	});

	test("with the only widget both moves are disabled", () => {
		show({ canMoveEarlier: false, canMoveLater: false });
		expect(
			screen.getByRole("button", { name: "Move Budgets earlier" }),
		).toHaveAttribute("aria-disabled", "true");
		expect(
			screen.getByRole("button", { name: "Move Budgets later" }),
		).toHaveAttribute("aria-disabled", "true");
	});

	test("straddles the widget's top edge, so it covers none of its content (D-664)", () => {
		show();
		expect(toolbar()).toHaveClass("absolute", "-top-5.5", "right-3", "z-10");
		// In a box with room above it, the toolbar lies wholly above the widget.
		expect(toolbar()).toHaveClass("group-data-[room]:-top-15");
	});

	test("takes a className", () => {
		show({ className: "probe" });
		expect(toolbar()).toHaveClass("probe");
	});
});

describe("Alt+Up and Alt+Down on a widget (BR-F08-25, AC-F08-36)", () => {
	test("Alt+Up moves it earlier, with focus anywhere inside the widget", async () => {
		const { onMove, user } = show();
		screen.getByRole("link", { name: "View all" }).focus();
		await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
		expect(onMove).toHaveBeenCalledExactlyOnceWith(-1);
	});

	test("Alt+Down moves it later", async () => {
		const { onMove, user } = show();
		screen.getByRole("link", { name: "View all" }).focus();
		await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
		expect(onMove).toHaveBeenCalledExactlyOnceWith(1);
	});

	test("with focus on one of the toolbar's own buttons too", async () => {
		const { onMove, user } = show();
		screen.getByRole("button", { name: "Hide Budgets" }).focus();
		await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
		expect(onMove).toHaveBeenCalledWith(1);
	});

	test("the arrow alone moves nothing", async () => {
		const { onMove, user } = show();
		screen.getByRole("link", { name: "View all" }).focus();
		await user.keyboard("{ArrowUp}{ArrowDown}");
		expect(onMove).not.toHaveBeenCalled();
	});

	test("at the first place Alt+Up does nothing, and Alt+Down still moves", async () => {
		const { onMove, user } = show({ canMoveEarlier: false });
		screen.getByRole("link", { name: "View all" }).focus();
		await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
		expect(onMove).not.toHaveBeenCalled();
		await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
		expect(onMove).toHaveBeenCalledWith(1);
	});

	test("at the last place Alt+Down does nothing", async () => {
		const { onMove, user } = show({ canMoveLater: false });
		screen.getByRole("link", { name: "View all" }).focus();
		await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
		expect(onMove).not.toHaveBeenCalled();
	});

	test("with focus outside the widget nothing moves", async () => {
		const { onMove, user } = show();
		const outside = document.createElement("button");
		document.body.append(outside);
		outside.focus();
		await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
		expect(onMove).not.toHaveBeenCalled();
		outside.remove();
	});

	test("another widget's toolbar is not moved by this one's keys", async () => {
		const onOther = vi.fn();
		const { onMove, user } = show();
		render(
			<div data-widget="goals">
				<button type="button">Goals link</button>
				<WidgetToolbar
					id="goals"
					size={2}
					canMoveEarlier
					canMoveLater
					onResize={() => {}}
					onMove={onOther}
					onHide={() => {}}
				/>
			</div>,
		);
		screen.getByRole("button", { name: "Goals link" }).focus();
		await user.keyboard("{Alt>}{ArrowUp}{/Alt}");
		expect(onOther).toHaveBeenCalledOnce();
		expect(onMove).not.toHaveBeenCalled();
	});
});

describe("with no connection (BR-F08-22, D-667, AC-F08-20)", () => {
	test("every button rests and presses do nothing", async () => {
		const { user, onResize, onMove, onHide } = show({ isDisabled: true });
		const buttons = within(toolbar()).getAllByRole("button");
		expect(buttons).toHaveLength(7);
		for (const button of buttons) {
			// The size toggles are disabled for real, the icon buttons by aria-disabled.
			expect(
				(button as HTMLButtonElement).disabled
					|| button.getAttribute("aria-disabled") === "true",
			).toBe(true);
			await user.click(button);
		}
		expect(onResize).not.toHaveBeenCalled();
		expect(onMove).not.toHaveBeenCalled();
		expect(onHide).not.toHaveBeenCalled();
	});

	test("Alt+Up and Alt+Down do nothing", async () => {
		const { user, onMove } = show({ isDisabled: true });
		screen.getByRole("link", { name: "View all" }).focus();
		await user.keyboard("{Alt>}{ArrowUp}{ArrowDown}{/Alt}");
		expect(onMove).not.toHaveBeenCalled();
	});

	test("online everything works", async () => {
		const { user, onHide } = show();
		await user.click(screen.getByRole("button", { name: "Hide Budgets" }));
		expect(onHide).toHaveBeenCalledOnce();
	});
});

describe("its shortcuts and the look of its buttons", () => {
	test("the shortcuts are listed under Dashboard by what they do", () => {
		show();
		const listed = [...getHotkeyManager().registrations.state.values()].map(
			(registration) => registration.options.meta,
		);
		expect(listed).toEqual([
			{ name: "Move the widget earlier", group: "Dashboard" },
			{ name: "Move the widget later", group: "Dashboard" },
		]);
	});

	test("Move earlier and Move later tell assistive tech their keys, and Hide has none", () => {
		show();
		const keys = (name: string) =>
			screen.getByRole("button", { name }).getAttribute("aria-keyshortcuts");
		expect(keys("Move Budgets earlier")).toBe("Alt+ArrowUp");
		expect(keys("Move Budgets later")).toBe("Alt+ArrowDown");
		expect(keys("Hide Budgets")).toBeNull();
	});

	test.each(["Move Budgets earlier", "Move Budgets later", "Hide Budgets"])(
		"%s is a small, plain icon button",
		(name) => {
			show();
			expect(screen.getByRole("button", { name })).toHaveClass(
				"size-8",
				"border-transparent",
			);
		},
	);
});
