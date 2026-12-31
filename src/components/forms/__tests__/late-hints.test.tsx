import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

import { AmountInput } from "../AmountInput";
import { ChoiceGroup } from "../ChoiceGroup";
import { ComboBox } from "../ComboBox";
import { DateField } from "../DateField";
import { PayeeComboBox } from "../PayeeComboBox";
import { Select } from "../Select";
import { TextInput } from "../TextInput";
import { TimeField } from "../TimeField";

type Help = { hint?: string; error?: string; "aria-describedby"?: string };

const OPTIONS = [
	{ value: "a", label: "First" },
	{ value: "b", label: "Second" },
];
const onChange = vi.fn();

/** Each field that takes a hint, and the control that must read it out. */
const FIELDS: [
	string,
	(help: Help) => ReactNode,
	() => HTMLElement,
	/** Whether the field takes an `aria-describedby` of the caller's. */
	boolean,
][] = [
	[
		"a text box",
		(help) => (
			<TextInput
				label="Name"
				{...help}
			/>
		),
		() => screen.getByRole("textbox"),
		true,
	],
	[
		"a box of several lines",
		(help) => (
			<TextInput
				label="Note"
				multiline
				{...help}
			/>
		),
		() => screen.getByRole("textbox"),
		true,
	],
	[
		"an amount",
		(help) => (
			<AmountInput
				label="Amount"
				currency="INR"
				numberLocale="en-IN"
				{...help}
			/>
		),
		() => screen.getByRole("textbox"),
		true,
	],
	[
		"a select",
		(help) => (
			<Select
				label="Unit"
				options={OPTIONS}
				value="a"
				onChange={onChange}
				{...help}
			/>
		),
		() => screen.getByRole("button"),
		true,
	],
	[
		"a combo box",
		(help) => (
			<ComboBox
				label="Country"
				options={OPTIONS}
				value="a"
				onChange={onChange}
				emptyMessage="None"
				{...help}
			/>
		),
		() => screen.getByRole("combobox"),
		true,
	],
	[
		"a set of choices",
		(help) => (
			<ChoiceGroup
				label="Order"
				options={OPTIONS}
				value="a"
				onChange={onChange}
				{...help}
			/>
		),
		() => screen.getByRole("radiogroup"),
		true,
	],
	[
		"a date",
		(help) => (
			<DateField
				label="Date"
				value="2026-11-02"
				onChange={onChange}
				{...help}
			/>
		),
		() => screen.getByRole("group"),
		true,
	],
	[
		"a time",
		(help) => (
			<TimeField
				label="Time"
				value="12:00"
				onChange={onChange}
				{...help}
			/>
		),
		() => screen.getByRole("group"),
		true,
	],
	[
		"the payee box",
		({ hint, error }) => (
			<PayeeComboBox
				label="Payee"
				placeholder="Where?"
				value=""
				onChange={onChange}
				heading="Payees"
				choices={[]}
				onChoose={onChange}
				hint={hint}
				error={error}
			/>
		),
		() => screen.getByRole("combobox"),
		false,
	],
];

describe.each(FIELDS)("the hint of %s", (_name, field, control) => {
	test("is read out when it comes after the field, and follows its text", () => {
		const { rerender } = render(field({}));
		expect(control()).not.toHaveAccessibleDescription(/Was/);

		rerender(field({ hint: "Was Netflix" }));
		expect(control()).toHaveAccessibleDescription(/Was Netflix/);

		rerender(field({ hint: "Was Spotify" }));
		expect(control()).toHaveAccessibleDescription(/Was Spotify/);

		rerender(field({}));
		expect(control()).not.toHaveAccessibleDescription(/Was/);
		expect(screen.queryByText(/Was/)).toBeNull();
	});

	test("is read out once when it is there from the start", () => {
		render(field({ hint: "Was Netflix" }));
		const read = control().getAttribute("aria-describedby")?.split(" ") ?? [];
		expect(
			read.filter(
				(id) => document.getElementById(id)?.textContent === "Was Netflix",
			),
		).toHaveLength(1);
	});

	test("gives way to an error and comes back when it goes", () => {
		const { rerender } = render(field({ hint: "Was Netflix" }));
		rerender(field({ hint: "Was Netflix", error: "Too long." }));
		expect(control()).toHaveAccessibleDescription(/Too long\./);
		expect(control()).not.toHaveAccessibleDescription(/Was/);

		rerender(field({ hint: "Was Netflix" }));
		expect(control()).toHaveAccessibleDescription(/Was Netflix/);
		expect(control()).not.toHaveAccessibleDescription(/Too long/);
	});
});

describe.each(FIELDS.filter(([, , , describable]) => describable))(
	"the caller's own description of %s",
	(_name, field, control) => {
		test("stays beside the hint and the error", () => {
			const page = (help: Help) => (
				<>
					{field({ "aria-describedby": "note", ...help })}
					<p id="note">Weeks or months.</p>
				</>
			);
			const { rerender } = render(page({}));
			expect(control()).toHaveAccessibleDescription(/Weeks or months\./);

			rerender(page({ hint: "Was Netflix" }));
			expect(control()).toHaveAccessibleDescription(/Was Netflix/);
			expect(control()).toHaveAccessibleDescription(/Weeks or months\./);

			rerender(page({ hint: "Was Netflix", error: "Too long." }));
			expect(control()).toHaveAccessibleDescription(/Too long\./);
			expect(control()).toHaveAccessibleDescription(/Weeks or months\./);
		});
	},
);
