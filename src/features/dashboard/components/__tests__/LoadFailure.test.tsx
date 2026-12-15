import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

import { LoadFailure } from "../LoadFailure";

// AC-F08-22, AC-F08-34
describe("LoadFailure (BR-F08-33, D-656)", () => {
	test("a failed read says This could not be loaded., what to do, and offers Retry", () => {
		render(<LoadFailure onRetry={() => {}} />);
		expect(screen.getByText("This could not be loaded.")).toBeVisible();
		expect(
			screen.getByText("Check your connection and try again."),
		).toBeVisible();
		expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
	});

	test("Retry asks once", async () => {
		const onRetry = vi.fn();
		render(<LoadFailure onRetry={onRetry} />);
		await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
		expect(onRetry).toHaveBeenCalledOnce();
	});

	test("offline with nothing saved says so and why, with no Retry", () => {
		render(
			<LoadFailure
				offline
				onRetry={() => {}}
			/>,
		);
		expect(screen.getByText("You're offline.")).toBeVisible();
		expect(
			screen.getByText(
				"This month isn't saved on this device. It loads when you're back online.",
			),
		).toBeVisible();
		expect(screen.queryByRole("button")).toBeNull();
		expect(screen.queryByText("This could not be loaded.")).toBeNull();
	});

	test("is centered in its box, never in a corner, and fills it", () => {
		const { container } = render(<LoadFailure onRetry={() => {}} />);
		expect(container.firstElementChild).toHaveClass(
			"flex",
			"h-full",
			"items-center",
			"justify-center",
		);
		expect(
			screen.getByText("This could not be loaded.").parentElement,
		).toHaveClass("items-center", "text-center");
	});

	test("takes a className", () => {
		const { container } = render(
			<LoadFailure
				onRetry={() => {}}
				className="probe"
			/>,
		);
		expect(container.firstElementChild).toHaveClass("probe");
	});
});
