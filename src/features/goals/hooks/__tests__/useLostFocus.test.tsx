import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { useLostFocus } from "../useLostFocus";

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

type Props = {
	step: string;
	goalId?: string | null;
	rows?: string[];
	dialog?: "dialog" | "alertdialog" | null;
	hasAdd?: boolean;
};

function Page({
	step,
	goalId = null,
	rows = ["a", "b"],
	dialog = null,
	hasAdd = true,
}: Props) {
	const area = useRef<HTMLDivElement>(null);
	useLostFocus(area, step, goalId);
	return (
		<>
			<div ref={area}>
				{hasAdd && <button data-add-goal="">New Goal</button>}
				{rows.map((id) => (
					<div
						key={id}
						data-key={id}
						tabIndex={-1}
					>
						{id}
					</div>
				))}
			</div>
			<div
				data-key="a"
				tabIndex={-1}
			>
				outside
			</div>
			{dialog && <div role={dialog} />}
		</>
	);
}

const frames = (count: number) =>
	act(() => vi.advanceTimersByTime(Math.ceil(count * 16)));

function setup(first: Props) {
	const view = render(<Page {...first} />);
	return { ...view, go: (next: Props) => view.rerender(<Page {...next} />) };
}

test("the first draw never takes the focus", () => {
	setup({ step: "1", goalId: "a" });
	frames(100);
	expect(document.body).toHaveFocus();
});

test("a step focuses the Goal's row, the page's own", () => {
	const { go } = setup({ step: "1" });
	go({ step: "2", goalId: "a" });
	frames(10);
	expect(screen.getByText("a")).toHaveFocus();
});

test("the Goal it was about counts once it is named no more", () => {
	const { go } = setup({ step: "1", goalId: "b" });
	go({ step: "2", goalId: null });
	frames(10);
	expect(screen.getByText("b")).toHaveFocus();
});

test("with no such row, or none named, New Goal takes it", () => {
	const { go } = setup({ step: "1", goalId: "gone" });
	go({ step: "2" });
	frames(10);
	expect(screen.getByRole("button")).toHaveFocus();
	act(() => screen.getByRole("button").blur());
	go({ step: "3" });
	frames(10);
	expect(screen.getByRole("button")).toHaveFocus();
});

test("with neither there is nothing to focus, and nothing breaks", () => {
	const { go } = setup({ step: "1", rows: [], hasAdd: false });
	go({ step: "2", rows: [], hasAdd: false, goalId: 'x"]' });
	frames(10);
	expect(document.body).toHaveFocus();
});

test("focus that is somewhere stays there", () => {
	const { go } = setup({ step: "1" });
	act(() => screen.getByText("b").focus());
	go({ step: "2", goalId: "a" });
	frames(10);
	expect(screen.getByText("b")).toHaveFocus();
});

test("focus given back a frame after the dialog closed is not lost", () => {
	const { go } = setup({ step: "1", dialog: "dialog" });
	go({ step: "2", goalId: "a", dialog: null });
	frames(1.5);
	act(() => screen.getByText("b").focus());
	frames(10);
	expect(screen.getByText("b")).toHaveFocus();
});

test.each(["dialog", "alertdialog"] as const)(
	"it waits for a %s to close",
	(dialog) => {
		const { go } = setup({ step: "1", dialog });
		go({ step: "2", goalId: "a", dialog });
		frames(20);
		expect(document.body).toHaveFocus();
		go({ step: "2", goalId: "a", dialog: null });
		frames(10);
		expect(screen.getByText("a")).toHaveFocus();
	},
);

test("one that stays open, such as the drawer, ends the wait", () => {
	const { go } = setup({ step: "1", dialog: "dialog" });
	go({ step: "2", goalId: "a", dialog: "dialog" });
	frames(100);
	go({ step: "2", goalId: "a", dialog: null });
	frames(100);
	expect(document.body).toHaveFocus();
});

test("nothing moves once the page is gone", () => {
	const { go, unmount } = setup({ step: "1" });
	go({ step: "2", goalId: "a" });
	unmount();
	expect(() => frames(100)).not.toThrow();
	expect(vi.getTimerCount()).toBe(0);
});
