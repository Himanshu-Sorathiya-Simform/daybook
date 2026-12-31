import { act, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { PasswordInput } from "../PasswordInput";

// The library reads lock state from trusted events only, which no test can make, so its one
// hook is faked here; a real Caps Lock is checked by hand.
vi.mock("@tanstack/react-hotkeys", async (original) => ({
	...(await original()),
	useKeyLockState: (key: string) => key === "CapsLock",
}));

describe("Caps Lock on a password box (D-677)", () => {
	test("warns only while the box has focus", () => {
		render(
			<PasswordInput
				label="Password"
				autoComplete="current-password"
			/>,
		);
		expect(screen.queryByText("Caps Lock is on.")).not.toBeInTheDocument();

		act(() => screen.getByLabelText("Password", { selector: "input" }).focus());

		expect(screen.getByText("Caps Lock is on.")).toHaveAttribute(
			"aria-live",
			"polite",
		);
	});

	test("the warning goes when focus leaves the box", () => {
		render(
			<>
				<PasswordInput
					label="Password"
					autoComplete="current-password"
				/>
				<button type="button">Next</button>
			</>,
		);
		act(() => screen.getByLabelText("Password", { selector: "input" }).focus());
		expect(screen.getByText("Caps Lock is on.")).toBeInTheDocument();
		act(() => screen.getByRole("button", { name: "Next" }).focus());
		expect(screen.queryByText("Caps Lock is on.")).toBeNull();
	});
});
