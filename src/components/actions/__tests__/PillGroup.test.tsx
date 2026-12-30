import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { PillGroup } from "../PillGroup";

const ITEMS = [
	{ id: "a", label: "Overview" },
	{ id: "b", label: "Budget watch" },
	{ id: "c", label: "Weekly" },
];

describe("PillGroup", () => {
	test("is a named group of one button for each pill", () => {
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={() => {}}
			/>,
		);
		expect(
			screen.getByRole("radiogroup", { name: "Saved views" }),
		).toBeVisible();
		expect(screen.getAllByRole("radio")).toHaveLength(3);
	});

	test("marks the selected pill", () => {
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="b"
				onSelect={() => {}}
			/>,
		);
		expect(screen.getByRole("radio", { name: "Budget watch" })).toBeChecked();
		expect(screen.getByRole("radio", { name: "Overview" })).not.toBeChecked();
	});

	test("marks none while none is known", () => {
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey={null}
				onSelect={() => {}}
			/>,
		);
		for (const radio of screen.getAllByRole("radio"))
			expect(radio).not.toBeChecked();
	});

	test("choosing another pill reports its id", async () => {
		const onSelect = vi.fn();
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={onSelect}
			/>,
		);
		await userEvent.setup().click(screen.getByRole("radio", { name: "Weekly" }));
		expect(onSelect).toHaveBeenCalledExactlyOnceWith("c");
	});

	test("one pill always stays selected: pressing the selected one reports it again and keeps it", async () => {
		const onSelect = vi.fn();
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={onSelect}
			/>,
		);
		await userEvent
			.setup()
			.click(screen.getByRole("radio", { name: "Overview" }));
		expect(screen.getByRole("radio", { name: "Overview" })).toBeChecked();
		for (const call of onSelect.mock.calls) expect(call).toEqual(["a"]);
	});

	test("a pill's label can be more than text", () => {
		render(
			<PillGroup
				label="Saved views"
				items={[{ id: "a", label: <>Food · edited</> }]}
				selectedKey="a"
				onSelect={() => {}}
			/>,
		);
		expect(screen.getByRole("radio", { name: "Food · edited" })).toBeVisible();
	});

	test("takes a className", () => {
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={() => {}}
				className="probe"
			/>,
		);
		expect(screen.getByRole("radiogroup")).toHaveClass("probe", "flex-wrap");
	});

	test("the keyboard moves between pills and chooses one", async () => {
		const onSelect = vi.fn();
		const user = userEvent.setup();
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={onSelect}
			/>,
		);
		await user.tab();
		await user.keyboard("{ArrowRight}");
		expect(screen.getByRole("radio", { name: "Budget watch" })).toHaveFocus();
		await user.keyboard(" ");
		expect(onSelect).toHaveBeenCalledWith("b");
	});

	test("disabled, the pills show but take no press, by pointer or keyboard", async () => {
		const onSelect = vi.fn();
		const user = userEvent.setup();
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={onSelect}
				isDisabled
			/>,
		);
		for (const radio of screen.getAllByRole("radio"))
			expect(radio).toBeDisabled();
		await user.click(screen.getByRole("radio", { name: "Weekly" }));
		await user.keyboard("{Tab}{ArrowRight} ");
		expect(onSelect).not.toHaveBeenCalled();
		expect(screen.getByRole("radio", { name: "Overview" })).toBeChecked();
	});

	test("not disabled by default", () => {
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={() => {}}
			/>,
		);
		for (const radio of screen.getAllByRole("radio"))
			expect(radio).not.toBeDisabled();
	});

	test("a pill is round and on one line, and tall enough to touch on phones", () => {
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={() => {}}
			/>,
		);
		for (const pill of screen.getAllByRole("radio")) {
			expect(pill).toHaveClass(
				"rounded-full",
				"border",
				"whitespace-nowrap",
				"h-8",
				"max-md:min-h-11",
			);
			expect(pill).toHaveClass("transition-colors", "duration-(--dur-fast)");
		}
	});

	test("the selected pill is filled, the others are plain and disabled ones are dimmed", () => {
		render(
			<PillGroup
				label="Saved views"
				items={ITEMS}
				selectedKey="a"
				onSelect={() => {}}
			/>,
		);
		for (const pill of screen.getAllByRole("radio")) {
			expect(pill).toHaveClass("border-line-strong", "bg-page", "text-ink");
			expect(pill).toHaveClass("selected:bg-ink", "selected:text-page");
			expect(pill).toHaveClass(
				"disabled:opacity-55",
				"disabled:cursor-not-allowed",
			);
		}
	});
});
