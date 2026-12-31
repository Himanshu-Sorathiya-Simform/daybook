import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";

import {
	INVALID_LINK_TEXT,
	InvalidLinkNotice,
} from "@/components/feedback/InvalidLinkNotice";

describe("InvalidLinkNotice (FIL-5)", () => {
	test("says what FIL-5 says", () => {
		expect(INVALID_LINK_TEXT).toBe(
			"Some filters in this link weren't valid and were removed.",
		);
		render(<InvalidLinkNotice onDismiss={() => {}} />);
		expect(screen.getByRole("status")).toHaveTextContent(INVALID_LINK_TEXT);
	});

	test("is a polite info notice, not an alert", () => {
		render(<InvalidLinkNotice onDismiss={() => {}} />);
		const notice = screen.getByRole("status");
		expect(notice).toHaveClass("bg-soft");
		expect(screen.queryByRole("alert")).toBeNull();
	});

	test("is framed like a section, so it sits under a page's header", () => {
		render(<InvalidLinkNotice onDismiss={() => {}} />);
		expect(screen.getByRole("status")).toHaveClass("rounded-section", "border");
	});

	test("Dismiss reports once per press, by pointer or keyboard", async () => {
		const user = userEvent.setup();
		const onDismiss = vi.fn();
		render(<InvalidLinkNotice onDismiss={onDismiss} />);
		await user.click(screen.getByRole("button", { name: "Dismiss" }));
		expect(onDismiss).toHaveBeenCalledTimes(1);
		screen.getByRole("button", { name: "Dismiss" }).focus();
		await user.keyboard("{Enter}");
		expect(onDismiss).toHaveBeenCalledTimes(2);
	});

	// NFR-13, D-716: Dismiss goes with the notice, and with it the focus it had.
	test("Dismiss leaves the focus on the page's title, which is not a tab stop", async () => {
		const user = userEvent.setup();
		function Page() {
			const [isShown, setShown] = useState(true);
			return (
				<>
					<h1>Budgets</h1>
					{isShown && (
						<InvalidLinkNotice onDismiss={() => setShown(false)} />
					)}
					<button>Next</button>
				</>
			);
		}
		render(<Page />);
		screen.getByRole("button", { name: "Dismiss" }).focus();
		await user.keyboard("{Enter}");
		expect(screen.queryByRole("status")).toBeNull();
		expect(screen.getByRole("heading", { name: "Budgets" })).toHaveFocus();
		await user.tab();
		expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
		await user.tab({ shift: true });
		expect(screen.getByRole("heading", { name: "Budgets" })).not.toHaveFocus();
	});

	test("has exactly one action", () => {
		render(<InvalidLinkNotice onDismiss={() => {}} />);
		expect(screen.getAllByRole("button")).toHaveLength(1);
	});
});
