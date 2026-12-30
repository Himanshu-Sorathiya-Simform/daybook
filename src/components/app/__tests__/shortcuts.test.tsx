import { HotkeysProvider, useHotkey } from "@tanstack/react-hotkeys";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";

import { Header } from "../Header";
import { NavShortcuts } from "../NavShortcuts";
import { ShortcutsDialog } from "../ShortcutsDialog";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function Keys({
	onAdd,
	onSave,
}: Readonly<{ onAdd: () => void; onSave: () => void }>) {
	useHotkey("N", onAdd, {
		meta: { name: "Add a Transaction", group: "Anywhere" },
	});
	useHotkey("Mod+Enter", onSave);
	useHotkey("S", handlers.onSkip);
	// Each has only half of what the list needs, so neither is in it.
	useHotkey("X", handlers.onSkip, { meta: { name: "Named only" } });
	useHotkey("Y", handlers.onSkip, { meta: { group: "Grouped only" } });
	return null;
}

function App({ off = false }: Readonly<{ off?: boolean }>) {
	const [isOpen, setOpen] = useState(false);
	return (
		<HotkeysProvider suspendCharacterKeys={off}>
			<NavShortcuts />
			<Keys
				onAdd={handlers.onAdd}
				onSave={handlers.onSave}
			/>
			<Header onAdd={() => {}}>
				<button
					type="button"
					onClick={() => setOpen(true)}
				>
					Help
				</button>
			</Header>
			<ShortcutsDialog
				isOpen={isOpen}
				onOpenChange={setOpen}
			/>
		</HotkeysProvider>
	);
}

const handlers = { onAdd: vi.fn(), onSave: vi.fn(), onSkip: vi.fn() };

function setup(off = false) {
	push.mockClear();
	handlers.onAdd.mockClear();
	handlers.onSave.mockClear();
	handlers.onSkip.mockClear();
	render(<App off={off} />);
	return userEvent.setup();
}

const addButton = () => screen.getByRole("button", { name: "Add Transaction" });

describe("single-key shortcuts (D-672)", () => {
	test("on, the Add button shows and announces its key", () => {
		setup();
		expect(addButton()).toHaveAttribute("aria-keyshortcuts", "N");
		expect(within(addButton()).getByText("N")).toBeInTheDocument();
	});

	test("off, letters rest and the button names no key, but Mod+Enter still works", async () => {
		const user = setup(true);

		await user.keyboard("n{Control>}{Enter}{/Control}");

		expect(handlers.onAdd).not.toHaveBeenCalled();
		expect(handlers.onSave).toHaveBeenCalledOnce();
		expect(addButton()).not.toHaveAttribute("aria-keyshortcuts");
		expect(within(addButton()).queryByText("N")).not.toBeInTheDocument();
	});
});

describe("G then a letter (D-675)", () => {
	test.each([
		["d", "/dashboard"],
		["t", "/transactions"],
		["b", "/budgets"],
		["s", "/subscriptions"],
		["g", "/goals"],
	])("G then %s opens %s", async (key, href) => {
		const user = setup();
		await user.keyboard(`g${key}`);
		expect(push).toHaveBeenCalledExactlyOnceWith(href);
	});

	test("the S of G then S does not also act as S, which skips a charge", async () => {
		const user = setup();
		await user.keyboard("gs");
		expect(handlers.onSkip).not.toHaveBeenCalled();
	});

	test("one G, or G held down, opens nothing", async () => {
		const user = setup();
		await user.keyboard("{g>5/}");
		expect(push).not.toHaveBeenCalled();
	});

	test("G, G, then D opens Goals only: the second G starts nothing new", async () => {
		const user = setup();
		await user.keyboard("ggd");
		expect(push).toHaveBeenCalledExactlyOnceWith("/goals");
	});

	test("rests with single keys off", async () => {
		const user = setup(true);
		await user.keyboard("gdgg");
		expect(push).not.toHaveBeenCalled();
	});
});

describe("the shortcut list (D-676)", () => {
	test("lists the registered keys and turns single keys off", async () => {
		const user = setup();
		await user.click(screen.getByRole("button", { name: "Help" }));
		const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });

		expect(within(dialog).getByText("Add a Transaction")).toBeInTheDocument();
		expect(within(dialog).getByText("Go to Budgets")).toBeInTheDocument();

		const single = within(dialog).getByRole("switch", {
			name: "Single-key shortcuts",
		});
		expect(single).toBeChecked();
		await user.click(single);
		expect(single).not.toBeChecked();

		await user.keyboard("{Escape}");
		await user.keyboard("n");
		expect(handlers.onAdd).not.toHaveBeenCalled();
	});

	async function openList() {
		const user = setup();
		await user.click(screen.getByRole("button", { name: "Help" }));
		return {
			user,
			dialog: screen.getByRole("dialog", { name: "Keyboard shortcuts" }),
		};
	}

	test("lists each group's shortcuts with their keys, and no key that has no name or group", async () => {
		const { dialog } = await openList();
		const groups = within(dialog)
			.getAllByRole("region")
			.map((region) => ({
				name: region.getAttribute("aria-label"),
				heading: within(region).getByRole("heading").textContent,
				rows: within(region)
					.getAllByRole("term")
					.map((term) => [
						term.textContent,
						term.nextElementSibling?.textContent,
					]),
			}));
		expect(groups).toEqual([
			{
				name: "Go to",
				heading: "Go to",
				rows: [
					["Go to Dashboard", "G then D"],
					["Go to Transactions", "G then T"],
					["Go to Budgets", "G then B"],
					["Go to Subscriptions", "G then S"],
					["Go to Goals", "G then G"],
				],
			},
			{
				name: "Anywhere",
				heading: "Anywhere",
				rows: [["Add a Transaction", "N"]],
			},
		]);
	});

	test("says what single keys are and why to turn them off", async () => {
		const { dialog } = await openList();
		expect(
			within(dialog).getByText(
				"Letters, / and ? on their own. Turn them off if voice typing or an accidental press triggers them. Saved on this device.",
			),
		).toBeVisible();
	});

	test("a press outside closes it, since nothing in it can be lost", async () => {
		const { user, dialog } = await openList();
		await user.click(document.body);
		expect(dialog).not.toBeInTheDocument();
	});
});
