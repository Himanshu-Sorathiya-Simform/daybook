import { screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { ok, route, testNetwork } from "@/hooks/__tests__/helpers";
import { GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import {
	GOLDEN_CATEGORIES,
	GOLDEN_PAYEES,
} from "@/lib/transactions/__tests__/payee-fixtures";
import { destinationOptions, startDestination } from "../../lib/destination";
import { MoneyDestination, type MoneyDestinationProps } from "../MoneyDestination";
import { draw } from "./draw";
import { CAR, FUND } from "./money";

const network = testNetwork();
const NONE = { payee: undefined, category: undefined, toGoalId: undefined };

function show({
	others = [FUND, CAR],
	values = {},
	...props
}: Partial<Omit<MoneyDestinationProps, "values">> & {
	values?: Partial<MoneyDestinationProps["values"]>;
} = {}) {
	route(network, "get", "/api/payees", () =>
		ok({
			items: GOLDEN_PAYEES,
			categories: GOLDEN_CATEGORIES,
			currency: "INR",
		}),
	);
	const onChange = vi.fn();
	const view = draw(
		<MoneyDestination
			label="Where is it going?"
			options={destinationOptions(others)}
			values={{ ...startDestination(others), ...values }}
			onChange={onChange}
			messages={NONE}
			others={others}
			amountMinor={100000}
			formats={GOLDEN_FORMATS}
			isDisabled={false}
			{...props}
		/>,
	);
	return { ...view, onChange };
}
const place = (name: string) => screen.queryByRole("group", { name });
const choice = (name: RegExp) => screen.getByRole("radio", { name });

describe("where the money goes (BR-F06-25)", () => {
	test("the three places, and nothing more to say for the first", () => {
		const { container } = show();
		expect(
			screen.getByRole("radiogroup", { name: "Where is it going?" }),
		).toBeVisible();
		expect(choice(/^Back to my unallocated savings/)).toBeChecked();
		expect(screen.getAllByRole("radio")).toHaveLength(3);
		expect(container.querySelector("fieldset")).toBeNull();
	});

	test("choosing another reports it alone", async () => {
		const { user, onChange } = show();
		await user.click(choice(/^I spent it/));
		expect(onChange).toHaveBeenCalledExactlyOnceWith({ to: "expense" });
	});

	test("while a save is out nothing can be chosen", async () => {
		show({ isDisabled: true });
		for (const radio of screen.getAllByRole("radio"))
			expect(radio).toBeDisabled();
	});
});

describe("to another Goal", () => {
	test("of several, which one, and what it does to its percent", () => {
		show({ values: { to: "goal", toGoalId: CAR.id } });
		const group = place("To another Goal")!;
		expect(
			within(group).getByRole("button", { name: /Which Goal/ }),
		).toHaveTextContent("Car");
		expect(group).toHaveTextContent("Car: 16.7% → becomes 20.0%");
	});

	test("choosing one reports its id", async () => {
		const { user, onChange } = show({ values: { to: "goal" } });
		await user.click(screen.getByRole("button", { name: /Which Goal/ }));
		const options = screen.getAllByRole("option");
		expect(options.map((option) => option.textContent)).toEqual([
			"Emergency fund",
			"Car",
		]);
		await user.click(options[1]!);
		expect(onChange).toHaveBeenCalledExactlyOnceWith({ toGoalId: CAR.id });
	});

	test("the only other one needs no choice", () => {
		show({ others: [FUND], values: { to: "goal" } });
		const group = place("To Emergency fund")!;
		expect(within(group).queryByRole("button")).toBeNull();
		expect(group).toHaveTextContent("Emergency fund: 10.0% → becomes 11.0%");
	});

	test("without an amount there is no percent, and with one Goal nothing at all", () => {
		const { container } = show({ values: { to: "goal" }, amountMinor: null });
		expect(place("To another Goal")).not.toHaveTextContent("becomes");
		expect(screen.getByRole("button", { name: /Which Goal/ })).toBeVisible();
		container.remove();
		const alone = show({
			others: [FUND],
			values: { to: "goal" },
			amountMinor: null,
		});
		expect(alone.container.querySelector("fieldset")).toBeNull();
	});

	test("one that can no longer take it is no choice, and its message shows", () => {
		show({
			values: { to: "goal", toGoalId: "gone" },
			messages: { ...NONE, toGoalId: "Choose a Goal." },
		});
		expect(screen.getByText("Choose a Goal.")).toBeVisible();
		expect(place("To another Goal")).not.toHaveTextContent("becomes");
	});

	test("while a save is out the Goal cannot be changed", () => {
		show({ values: { to: "goal" }, isDisabled: true });
		expect(screen.getByRole("button", { name: /Which Goal/ })).toBeDisabled();
	});
});

describe("spent (D-698)", () => {
	const spent = { to: "expense" } as const;
	const payee = () => screen.getByRole("combobox", { name: /Payee/ });
	const tile = (name: string) => screen.getByRole("radio", { name });

	test("asks who was paid and for what, in a group with its name", () => {
		show({ values: { ...spent, payee: "IndiGo", category: "travel" } });
		const group = place("I spent it")!;
		expect(within(group).getByRole("combobox")).toHaveValue("IndiGo");
		expect(tile("Travel")).toBeChecked();
	});

	test("typing a payee and choosing a category are each reported alone", async () => {
		const { user, onChange } = show({ values: spent });
		await user.type(payee(), "I");
		expect(onChange).toHaveBeenLastCalledWith({ payee: "I" });
		onChange.mockClear();
		await user.keyboard("{Escape}");
		await user.click(await screen.findByRole("radio", { name: "Food" }));
		expect(onChange).toHaveBeenCalledExactlyOnceWith({ category: "food" });
	});

	test("a payee from the list fills the category it had last, and says so until it is changed", async () => {
		const { user, onChange } = show({ values: { ...spent, payee: "Zom" } });
		await screen.findByRole("radio", { name: "Food" });
		await user.click(payee());
		await user.keyboard("{ArrowDown}");
		await user.click(await screen.findByRole("option", { name: /Zomato/ }));
		expect(onChange).toHaveBeenCalledWith({ payee: "Zomato" });
		expect(onChange).toHaveBeenCalledWith({ category: "food" });
		expect(screen.getByText("From your last Zomato Transaction")).toBeVisible();
		await user.keyboard("{Escape}");
		await user.click(tile("Transportation"));
		expect(onChange).toHaveBeenLastCalledWith({ category: "transportation" });
		expect(screen.queryByText(/^From your last/)).toBeNull();
	});

	test("each box shows its own message", () => {
		show({
			values: spent,
			messages: { ...NONE, payee: "Who was paid?", category: "For what?" },
		});
		expect(payee()).toHaveAccessibleDescription(/Who was paid\?/);
		expect(screen.getByText("For what?")).toBeVisible();
	});

	test("More shows every category, and Less the first again", async () => {
		const { user } = show({ values: spent });
		const before = screen.getAllByRole("radio").length;
		await user.click(screen.getByRole("button", { name: /^\+ \d+ more/ }));
		expect(screen.getAllByRole("radio").length).toBeGreaterThan(before);
		const fewer = screen.getByRole("button", { name: "Show fewer" });
		expect(fewer).toHaveAttribute("aria-expanded", "true");
		await user.click(fewer);
		expect(screen.getAllByRole("radio")).toHaveLength(before);
	});

	test("while a save is out neither can be changed", () => {
		show({ values: spent, isDisabled: true });
		expect(payee()).toBeDisabled();
		expect(tile("Food")).toBeDisabled();
	});
});
