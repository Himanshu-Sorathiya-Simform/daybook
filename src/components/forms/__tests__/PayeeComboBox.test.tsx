import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import type { PayeeItem } from "@/lib/transactions/answers";
import { named } from "@/lib/transactions/__tests__/payee-fixtures";
import { giveBox } from "../../__tests__/box";
import { PayeeComboBox, type PayeeComboBoxProps } from "../PayeeComboBox";

const LIST = [named("Swiggy"), named("Zomato")];

function show(props: Partial<PayeeComboBoxProps> = {}, start = "") {
	const onChoose = vi.fn<(item: PayeeItem) => void>();
	function Held() {
		const [value, setValue] = useState(start);
		return (
			<PayeeComboBox
				label="Shop"
				placeholder="Any shop"
				heading="Shops"
				choices={LIST}
				{...props}
				value={value}
				onChange={setValue}
				onChoose={(item) => {
					onChoose(item);
					setValue(item.payee);
				}}
			/>
		);
	}
	const view = render(<Held />);
	return { ...view, onChoose, user: userEvent.setup() };
}
const box = () => screen.getByRole("combobox", { name: "Shop" });
const options = () => within(screen.getByRole("listbox")).getAllByRole("option");

describe("PayeeComboBox", () => {
	test("wears the caller's label, placeholder and heading", async () => {
		const { user } = show();
		expect(box()).toHaveAttribute("placeholder", "Any shop");
		await user.click(box());
		expect(within(screen.getByRole("listbox")).getByText("Shops")).toBeVisible();
	});

	test("lists the choices as given, in order, and never filters them itself", async () => {
		const { user } = show();
		await user.type(box(), "q");
		expect(options().map((each) => each.textContent)).toEqual([
			expect.stringContaining("Swiggy"),
			expect.stringContaining("Zomato"),
		]);
	});

	test("a payee shows its newest row's category unless the caller picks another", async () => {
		const { user, unmount } = show();
		await user.click(box());
		expect(options()[0]).toHaveTextContent("Food · 1 time");
		unmount();
		const second = show({ categoryOf: () => "travel" });
		await second.user.click(box());
		expect(options()[0]).toHaveTextContent("Travel · 1 time");
	});

	test("offers a new payee only when it is given one, last", async () => {
		const { user, unmount } = show();
		await user.click(box());
		expect(screen.queryByText(/as a new payee/)).toBeNull();
		unmount();
		const second = show({ newPayee: "Kirana" });
		await second.user.click(box());
		expect(options().at(-1)).toHaveTextContent("Use “Kirana” as a new payee");
	});

	test("a new payee alone still opens a list, without the heading", async () => {
		const { user } = show({ choices: [], newPayee: "Kirana" });
		await user.click(box());
		expect(options()).toHaveLength(1);
		expect(screen.queryByText("Shops")).toBeNull();
	});

	test("with nothing to list, no list opens", async () => {
		const { user } = show({ choices: [] });
		await user.click(box());
		expect(screen.queryByRole("listbox")).toBeNull();
	});

	test("a payee named like the new-payee option is still a payee", async () => {
		const { user, onChoose } = show({ choices: [named("new")], newPayee: "ne" });
		await user.click(box());
		await user.click(options()[0]!);
		expect(onChoose).toHaveBeenCalledExactlyOnceWith(named("new"));
	});

	test("the line under the list shows only when given", async () => {
		const { user, unmount } = show();
		await user.click(box());
		expect(screen.queryByText("Press Enter")).toBeNull();
		unmount();
		const second = show({ listHint: "Press Enter" });
		await second.user.click(box());
		expect(screen.getByText("Press Enter")).toBeVisible();
	});

	test("choosing fills the field, tells the caller once and closes the list", async () => {
		const { user, onChoose } = show();
		await user.click(box());
		await user.click(options()[1]!);
		expect(onChoose).toHaveBeenCalledExactlyOnceWith(LIST[1]);
		expect(box()).toHaveValue("Zomato");
		await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
	});

	test("shows a hint and a counter, and an error in place of the hint", () => {
		const { unmount } = show({ hint: "A hint", counter: "61 / 80" });
		expect(screen.getByText("A hint")).toBeVisible();
		expect(screen.getByText("61 / 80")).toBeVisible();
		expect(box()).toBeValid();
		unmount();
		show({ hint: "A hint", error: "Enter a shop." });
		expect(screen.queryByText("A hint")).toBeNull();
		expect(box()).toBeInvalid();
		expect(box()).toHaveAccessibleDescription("Enter a shop.");
	});

	test("takes focus only when asked", () => {
		const { unmount } = show();
		expect(box()).not.toHaveFocus();
		unmount();
		show({ autoFocus: true });
		expect(box()).toHaveFocus();
	});

	test("disabled, it takes no typing and opens no list", async () => {
		const { user } = show({ isDisabled: true });
		await user.type(box(), "a");
		expect(box()).toBeDisabled();
		expect(box()).toHaveValue("");
		expect(screen.queryByRole("listbox")).toBeNull();
	});

	test("takes a class name on its root", () => {
		const { container } = show({ className: "col-span-2" });
		expect(container.querySelector(".col-span-2")).toContainElement(box());
	});
});

const closed = () => waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());

describe("the text that is kept", () => {
	test("any text stays when the box is left, though it is no payee", async () => {
		const { user, onChoose } = show();
		await user.type(box(), "Kirana");
		expect(box()).toHaveValue("Kirana");
		await user.tab();
		expect(box()).toHaveValue("Kirana");
		expect(onChoose).not.toHaveBeenCalled();
	});

	test("the box shows the caller's text, and follows it when it changes", () => {
		const props = {
			label: "Shop",
			placeholder: "Any shop",
			heading: "Shops",
			choices: LIST,
			onChange: () => {},
			onChoose: () => {},
		};
		const { rerender } = render(
			<PayeeComboBox
				{...props}
				value="Chai"
			/>,
		);
		expect(box()).toHaveValue("Chai");
		rerender(
			<PayeeComboBox
				{...props}
				value="Tea"
			/>,
		);
		expect(box()).toHaveValue("Tea");
	});

	test("choosing the new payee keeps the text as typed, chooses none and closes the list", async () => {
		const { user, onChoose } = show({ newPayee: "Kirana" }, "Kirana");
		await user.click(box());
		await user.click(options().at(-1)!);
		await closed();
		expect(box()).toHaveValue("Kirana");
		expect(onChoose).not.toHaveBeenCalled();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(screen.queryByRole("listbox")).toBeNull();
	});

	test("typing on after a choice is plain typing: it opens the list and chooses none", async () => {
		const { user, onChoose } = show();
		await user.click(box());
		await user.click(options()[1]!);
		await closed();
		expect(onChoose).toHaveBeenCalledOnce();
		await user.type(box(), " Gold");
		expect(box()).toHaveValue("Zomato Gold");
		expect(screen.getByRole("listbox")).toBeInTheDocument();
		await user.tab();
		expect(box()).toHaveValue("Zomato Gold");
		expect(onChoose).toHaveBeenCalledOnce();
	});

	test("the payee just chosen is the selected one when the list opens again", async () => {
		const { user } = show();
		await user.click(box());
		for (const option of options())
			expect(option).toHaveAttribute("aria-selected", "false");
		await user.click(options()[1]!);
		await closed();
		await user.keyboard("{ArrowDown}");
		expect(options()[1]).toHaveAttribute("aria-selected", "true");
		expect(options()[0]).toHaveAttribute("aria-selected", "false");
	});

	test("the arrows and Enter choose a payee, whatever case it is written in", async () => {
		const { user, onChoose } = show({
			choices: [named("SWIGGY"), named("zomato")],
		});
		await user.click(box());
		await user.keyboard("{ArrowDown}{Enter}");
		expect(onChoose).toHaveBeenCalledExactlyOnceWith(named("SWIGGY"));
		expect(box()).toHaveValue("SWIGGY");
	});
});

describe("how a payee is shown", () => {
	test.each([
		[1, "Food · 1 time"],
		[2, "Food · 2 times"],
		[0, "Food · 0 times"],
	])("used %i times it says %j", async (count, text) => {
		const { user } = show({ choices: [{ ...named("Swiggy"), count }] });
		await user.click(box());
		expect(within(options()[0]!).getByText(text)).toBeVisible();
	});

	test("with its own small avatar: the payee's initials in the category's colour", async () => {
		const { user } = show({ categoryOf: () => "travel" });
		await user.click(box());
		const avatar = options()[0]!.querySelector<HTMLElement>("[aria-hidden]")!;
		expect(avatar.querySelector("[data-initials]")).toHaveAttribute(
			"data-initials",
			"SW",
		);
		expect(avatar).toHaveClass("size-7");
		expect(avatar.style.background).toContain("var(--cat-travel)");
	});

	test("the list sits 4px under the box, with its hint as a quiet line", async () => {
		const { user } = show({ listHint: "Press Enter" });
		giveBox(box().parentElement!);
		await user.click(box());
		expect(screen.getByRole("listbox").parentElement).toHaveStyle({
			top: "136px",
		});
		expect(screen.getByText("Press Enter").tagName).toBe("P");
		expect(screen.getByText("Press Enter")).toHaveClass("text-small");
	});

	test("without a hint there is no line under the list", async () => {
		const { user } = show();
		await user.click(box());
		expect(screen.getByRole("listbox").nextElementSibling?.tagName).not.toBe(
			"P",
		);
	});
});

test("the chosen payee leaving the list keeps the text, and leaving the box chooses nothing more", async () => {
	const onChoose = vi.fn();
	const box = (choices: PayeeItem[], value: string) => (
		<PayeeComboBox
			label="Shop"
			placeholder="Any shop"
			heading="Shops"
			choices={choices}
			value={value}
			onChange={() => {}}
			onChoose={onChoose}
		/>
	);
	const user = userEvent.setup();
	const { rerender } = render(box(LIST, ""));
	const input = screen.getByRole("combobox", { name: "Shop" });
	await user.click(input);
	await user.click(options()[1]!);
	rerender(box(LIST, "Zomato"));
	await closed();
	// The list is asked for again and no longer has it.
	rerender(box([named("Swiggy")], "Zomato"));
	await user.tab();
	expect(input).not.toHaveFocus();
	expect(input).toHaveValue("Zomato");
	expect(onChoose).toHaveBeenCalledExactlyOnceWith(named("Zomato"));
});

describe("with VoiceOver, which React Aria tells of a choice itself", () => {
	afterEach(() => vi.restoreAllMocks());

	test.each([
		["a payee", 1, "Zomato, selected"],
		["the new payee", 2, "Kirana, selected"],
	])("choosing %s says its name", async (_, at, said) => {
		vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
		const { user } = show({ newPayee: "Kirana" }, "Kirana");
		await user.click(box());
		await user.click(options()[at]!);
		await waitFor(() =>
			expect(
				document.querySelector("[data-live-announcer]"),
			).toHaveTextContent(said),
		);
	});
});
