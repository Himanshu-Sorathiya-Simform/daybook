import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";

import type { PayeeItem } from "@/lib/transactions/answers";
import { named } from "@/lib/transactions/__tests__/payee-fixtures";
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
