import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { GoalField, type GoalFieldProps } from "../GoalField";

const CHOICE = {
	id: "v",
	icon: "plane",
	color: "teal",
	title: "Vacation · 16.7%",
	detail: "₹5,000.00 in it",
} as const;

function setup(props: Partial<GoalFieldProps> = {}) {
	const handlers = { onChange: vi.fn(), onFollow: vi.fn(), onRetry: vi.fn() };
	render(
		// jsdom opens no pages.
		<div onClick={(event) => event.preventDefault()}>
			<GoalField
				choices={undefined}
				isLoading={false}
				value={null}
				{...handlers}
				{...props}
			/>
		</div>,
	);
	return { ...handlers, user: userEvent.setup() };
}
const group = () => screen.getByRole("group", { name: "Goal" });

describe("GoalField (BR-F03-51)", () => {
	test("with Goals to choose from it is the picker, error and all", async () => {
		const { user, onChange } = setup({
			choices: [CHOICE],
			error: "Choose a Goal.",
			// A read again behind the picker never takes it away.
			isLoading: true,
		});
		expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription(
			"Choose a Goal.",
		);
		expect(screen.queryByRole("status")).toBeNull();
		await user.click(screen.getByText("Vacation · 16.7%"));
		expect(onChange).toHaveBeenCalledExactlyOnceWith("v");
	});

	test("disabled reaches the picker", () => {
		setup({ choices: [CHOICE], isDisabled: true, value: "v" });
		expect(screen.getByRole("radio")).toBeDisabled();
		expect(screen.getByRole("radio")).toBeChecked();
	});

	test("while they load, a skeleton says so", () => {
		setup({ isLoading: true });
		expect(group()).toContainElement(
			screen.getByRole("status", { name: "Loading Goals" }),
		);
		expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
		expect(screen.queryByText("Goals could not be loaded.")).toBeNull();
		expect(screen.queryByRole("link")).toBeNull();
	});

	test("when they fail, Retry asks again", async () => {
		const { user, onRetry } = setup();
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Goals could not be loaded.",
		);
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(onRetry).toHaveBeenCalledOnce();
	});

	test("offline there is no Retry, which could do nothing", () => {
		setup({ onRetry: undefined });
		expect(screen.getByText("Goals could not be loaded.")).toBeVisible();
		expect(screen.queryByRole("button")).toBeNull();
	});

	test("with none to choose, Create a Goal first leads to the Goals page", async () => {
		const { user, onFollow } = setup({ choices: [] });
		const link = screen.getByRole("link", { name: "Create a Goal first" });
		expect(link).toHaveAttribute("href", "/goals");
		await user.click(link);
		expect(onFollow).toHaveBeenCalledOnce();
		expect(screen.queryByRole("status")).toBeNull();
		expect(screen.queryByText("Goals could not be loaded.")).toBeNull();
	});

	test("without the picker, the error still shows, and none by default", () => {
		setup({ choices: [], error: "Choose a Goal." });
		expect(screen.getByRole("alert")).toHaveTextContent("Choose a Goal.");
	});

	test("without an error there is no line for one", () => {
		setup({ choices: [] });
		expect(screen.queryByRole("alert")).toBeNull();
	});
});

test("while they load, the heading is for the eye: the group already has the name", () => {
	setup({ isLoading: true });
	expect(screen.getByText("Goal")).toHaveAttribute("aria-hidden", "true");
});
