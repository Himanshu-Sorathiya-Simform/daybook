import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";

import { GoalsLockNotice, type GoalsLockNoticeProps } from "../GoalsLockNotice";

type Summary = GoalsLockNoticeProps["summary"];
const asked: Summary = { limit: 3, lockedCount: 2, needsChoice: true };
const chosen: Summary = { ...asked, needsChoice: false };

test.each([
	[
		asked,
		"Premium ended, so 2 Goals are locked. Choose which 3 stay editable.",
		"Choose",
	],
	[
		{ ...asked, lockedCount: 1 },
		"Premium ended, so 1 Goal is locked. Choose which 3 stay editable.",
		"Choose",
	],
	[chosen, "2 Goals are locked.", "Change"],
	[{ ...chosen, lockedCount: 1 }, "1 Goal is locked.", "Change"],
])("%o says %s (BR-F06-15)", async (summary, text, action) => {
	const onChoose = vi.fn();
	render(
		<GoalsLockNotice
			summary={summary}
			onChoose={onChoose}
		/>,
	);
	const notice = screen.getByRole("status");
	expect(within(notice).getByText(text)).toBeVisible();
	expect(within(notice).getAllByRole("button")).toHaveLength(1);
	await userEvent.setup().click(screen.getByRole("button", { name: action }));
	expect(onChoose).toHaveBeenCalledOnce();
});

test.each([
	["no Goal is locked", { ...asked, lockedCount: 0 }],
	["no Goal is locked after a choice", { ...chosen, lockedCount: 0 }],
	["there is no limit", { ...asked, limit: null }],
])("nothing shows while %s", (_name, summary) => {
	const { container } = render(
		<GoalsLockNotice
			summary={summary}
			onChoose={vi.fn()}
		/>,
	);
	expect(container).toBeEmptyDOMElement();
});

test("the button that had the focus keeps it when the choice is made", () => {
	const draw = (summary: Summary) => (
		<GoalsLockNotice
			summary={summary}
			onChoose={vi.fn()}
		/>
	);
	const { rerender } = render(draw(asked));
	screen.getByRole("button", { name: "Choose" }).focus();
	rerender(draw(chosen));
	expect(screen.getByRole("button", { name: "Change" })).toHaveFocus();
});

test("Choose stands out while the choice is asked for; Change is quieter", () => {
	const draw = (summary: Summary) => (
		<GoalsLockNotice
			summary={summary}
			onChoose={vi.fn()}
		/>
	);
	const { rerender } = render(draw(asked));
	const button = screen.getByRole("button");
	expect(button).toHaveClass("border-line-strong", "text-ink", "h-8");
	rerender(draw(chosen));
	expect(button).toHaveClass("border-transparent", "text-accent");
});
