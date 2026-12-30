import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";

import { RetryLine } from "../RetryLine";

test("reads the line out as an alert, and asks again once per press", async () => {
	const onRetry = vi.fn();
	render(
		<RetryLine
			message="Charges could not be loaded."
			retryLabel="Try again"
			onRetry={onRetry}
		/>,
	);
	expect(screen.getByRole("alert")).toHaveTextContent(
		"Charges could not be loaded.",
	);
	expect(onRetry).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole("button", { name: "Try again" }));
	expect(onRetry).toHaveBeenCalledOnce();
});

test("its button is a small one that stands apart from a row's tint", () => {
	render(
		<RetryLine
			message="Charges could not be loaded."
			retryLabel="Try again"
			onRetry={() => {}}
		/>,
	);
	const button = screen.getByRole("button", { name: "Try again" });
	expect(button).toHaveClass("h-8", "bg-transparent", "text-accent");
	expect(button).toHaveClass("not-aria-disabled:hover:bg-page");
});
