import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { PAGE_ADD, rowSelector, useLostFocus } from "../useLostFocus";

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

type Props = {
	step: string;
	rowId?: string | null;
	rows?: string[];
	dialog?: "dialog" | "alertdialog" | null;
	hasAdd?: boolean;
	/** An add button before it that cannot take the focus, as one hidden at this width. */
	hasHiddenAdd?: boolean;
	/** A dialog that stays open, whose own button the focus goes back to. */
	hasForm?: boolean;
	/** Whether that button is known. */
	isKnown?: boolean;
};

function Page({
	step,
	rowId = null,
	rows = ["a", "b"],
	dialog = null,
	hasAdd = true,
	hasHiddenAdd = false,
	hasForm = false,
	isKnown = true,
}: Props) {
	const area = useRef<HTMLDivElement>(null);
	const save = useRef<HTMLButtonElement>(null);
	const unknown = useRef<HTMLButtonElement>(null);
	useLostFocus(
		area,
		step,
		rowId === null ? null : rowSelector(rowId),
		hasForm ?
			isKnown ? save
			:	unknown
		:	null,
	);
	return (
		<>
			<div ref={area}>
				{hasHiddenAdd && (
					<button
						{...PAGE_ADD}
						disabled
					>
						Hidden
					</button>
				)}
				{hasAdd && <button {...PAGE_ADD}>New Goal</button>}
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
			{hasForm && (
				<div role="dialog">
					<button ref={save}>Create Goal</button>
					<input aria-label="Name" />
				</div>
			)}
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
	setup({ step: "1", rowId: "a" });
	frames(100);
	expect(document.body).toHaveFocus();
});

test("a step focuses the row, the page's own", () => {
	const { go } = setup({ step: "1" });
	go({ step: "2", rowId: "a" });
	frames(10);
	expect(screen.getByText("a")).toHaveFocus();
});

test("the row it was about counts once it is named no more", () => {
	const { go } = setup({ step: "1", rowId: "b" });
	go({ step: "2", rowId: null });
	frames(10);
	expect(screen.getByText("b")).toHaveFocus();
});

test("with no such row, or none named, the add button takes it", () => {
	const { go } = setup({ step: "1", rowId: "gone" });
	go({ step: "2" });
	frames(10);
	expect(screen.getByRole("button")).toHaveFocus();
	act(() => screen.getByRole("button").blur());
	go({ step: "3" });
	frames(10);
	expect(screen.getByRole("button")).toHaveFocus();
});

test("an add button that cannot take the focus is passed over", () => {
	const { go } = setup({ step: "1", hasHiddenAdd: true });
	go({ step: "2", rowId: "gone", hasHiddenAdd: true });
	frames(10);
	expect(screen.getByRole("button", { name: "New Goal" })).toHaveFocus();
});

test("of two add buttons that can take it, the first does", () => {
	const { go, container } = setup({ step: "1" });
	const second = document.createElement("button");
	second.setAttribute("data-page-add", "");
	container.firstElementChild!.append(second);
	go({ step: "2", rowId: "gone" });
	frames(10);
	expect(screen.getByRole("button", { name: "New Goal" })).toHaveFocus();
});

test("a step back to an earlier value counts too, as a dialog that opened and closed", () => {
	const { go } = setup({ step: "closed", rowId: "a" });
	go({ step: "open", rowId: "a", dialog: "dialog" });
	frames(2);
	go({ step: "closed", rowId: "a" });
	frames(10);
	expect(screen.getByText("a")).toHaveFocus();
});

test("with neither there is nothing to focus, and nothing breaks", () => {
	const { go } = setup({ step: "1", rows: [], hasAdd: false });
	go({ step: "2", rows: [], hasAdd: false, rowId: 'x"]' });
	frames(10);
	expect(document.body).toHaveFocus();
});

test("focus that is somewhere stays there", () => {
	const { go } = setup({ step: "1" });
	act(() => screen.getByText("b").focus());
	go({ step: "2", rowId: "a" });
	frames(10);
	expect(screen.getByText("b")).toHaveFocus();
});

test("focus given back a frame after the dialog closed is not lost", () => {
	const { go } = setup({ step: "1", dialog: "dialog" });
	go({ step: "2", rowId: "a", dialog: null });
	frames(1.5);
	act(() => screen.getByText("b").focus());
	frames(10);
	expect(screen.getByText("b")).toHaveFocus();
});

test.each(["dialog", "alertdialog"] as const)(
	"it waits for a %s to close",
	(dialog) => {
		const { go } = setup({ step: "1", dialog });
		go({ step: "2", rowId: "a", dialog });
		frames(20);
		expect(document.body).toHaveFocus();
		go({ step: "2", rowId: "a", dialog: null });
		frames(10);
		expect(screen.getByText("a")).toHaveFocus();
	},
);

test("one that stays open, such as the drawer, ends the wait", () => {
	const { go } = setup({ step: "1", dialog: "dialog" });
	go({ step: "2", rowId: "a", dialog: "dialog" });
	frames(100);
	go({ step: "2", rowId: "a", dialog: null });
	frames(100);
	expect(document.body).toHaveFocus();
});

test("nothing moves once the page is gone", () => {
	const { go, unmount } = setup({ step: "1" });
	go({ step: "2", rowId: "a" });
	unmount();
	expect(() => frames(100)).not.toThrow();
	expect(vi.getTimerCount()).toBe(0);
});

describe("with a dialog that stays open (BR-F06-30)", () => {
	const save = () => screen.getByRole("button", { name: "Create Goal" });

	test("it waits for the one over it, then its own button has the focus", () => {
		const { go } = setup({ step: "1", hasForm: true, dialog: "dialog" });
		go({ step: "2", rowId: "a", hasForm: true, dialog: "dialog" });
		frames(20);
		expect(document.body).toHaveFocus();
		go({ step: "2", rowId: "a", hasForm: true });
		frames(10);
		expect(save()).toHaveFocus();
	});

	test("focus somewhere in it stays there", () => {
		const { go } = setup({ step: "1", hasForm: true });
		act(() => screen.getByRole("textbox").focus());
		go({ step: "2", hasForm: true });
		frames(10);
		expect(screen.getByRole("textbox")).toHaveFocus();
	});

	test("focus on the page behind it is lost too", () => {
		const { go } = setup({ step: "1", hasForm: true });
		act(() => screen.getByText("b").focus());
		go({ step: "2", hasForm: true });
		frames(10);
		expect(save()).toHaveFocus();
	});

	test("with its button unknown the page behind it takes nothing", () => {
		const { go } = setup({ step: "1", hasForm: true });
		go({ step: "2", rowId: "a", hasForm: true, isKnown: false });
		frames(100);
		expect(document.body).toHaveFocus();
	});
});
