import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createPortal } from "react-dom";
import { useRef } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { useOutsidePress } from "../useOutsidePress";

afterEach(() => vi.restoreAllMocks());

function Probe({
	onPress,
	isActive = true,
	portal = false,
}: Readonly<{ onPress: () => void; isActive?: boolean; portal?: boolean }>) {
	const ref = useRef<HTMLDivElement>(null);
	useOutsidePress(ref, onPress, isActive);
	return (
		<div>
			<div
				ref={ref}
				data-testid="inside"
			>
				<button type="button">inside button</button>
				<span>inside text</span>
				{portal && createPortal(<span>portaled</span>, document.body)}
			</div>
			<button type="button">outside button</button>
			<p>outside text</p>
		</div>
	);
}

describe("useOutsidePress", () => {
	test("a press outside reports once", async () => {
		const onPress = vi.fn();
		render(<Probe onPress={onPress} />);
		await userEvent.setup().click(screen.getByText("outside text"));
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	test("a press on another control outside reports too, once", async () => {
		const onPress = vi.fn();
		render(<Probe onPress={onPress} />);
		await userEvent
			.setup()
			.click(screen.getByRole("button", { name: "outside button" }));
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	test("a press on the page itself, with nothing under it, is outside", () => {
		const onPress = vi.fn();
		render(<Probe onPress={onPress} />);
		fireEvent.pointerDown(document.body);
		fireEvent.pointerDown(document.documentElement);
		expect(onPress).toHaveBeenCalledTimes(2);
	});

	test("a press inside, on the element, a control or text in it, reports nothing", async () => {
		const onPress = vi.fn();
		render(<Probe onPress={onPress} />);
		const user = userEvent.setup();
		await user.click(screen.getByTestId("inside"));
		await user.click(screen.getByRole("button", { name: "inside button" }));
		await user.click(screen.getByText("inside text"));
		expect(onPress).not.toHaveBeenCalled();
	});

	test.each(["mouse", "touch", "pen"])("a %s press counts", (pointerType) => {
		const onPress = vi.fn();
		render(<Probe onPress={onPress} />);
		fireEvent.pointerDown(screen.getByText("outside text"), { pointerType });
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	test("a right-button press counts too", () => {
		const onPress = vi.fn();
		render(<Probe onPress={onPress} />);
		fireEvent.pointerDown(screen.getByText("outside text"), { button: 2 });
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	test("focus, key and click events alone report nothing", async () => {
		const onPress = vi.fn();
		render(<Probe onPress={onPress} />);
		const user = userEvent.setup();
		await user.tab();
		await user.keyboard("{Enter}a{Escape}");
		fireEvent.click(screen.getByText("outside text"));
		fireEvent.mouseDown(screen.getByText("outside text"));
		expect(onPress).not.toHaveBeenCalled();
	});

	test("a layer drawn in a portal is outside, as the DOM sees it", () => {
		const onPress = vi.fn();
		render(
			<Probe
				onPress={onPress}
				portal
			/>,
		);
		fireEvent.pointerDown(screen.getByText("portaled"));
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	test("listens in the capture phase, so a handler that stops the press cannot hide it", () => {
		const onPress = vi.fn();
		render(
			<>
				<Probe onPress={onPress} />
				<div onPointerDown={(event) => event.stopPropagation()}>
					<span>stopper</span>
				</div>
			</>,
		);
		fireEvent.pointerDown(screen.getByText("stopper"));
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	test("the press goes on to what it hit: it is never prevented", () => {
		render(<Probe onPress={() => {}} />);
		const event = new Event("pointerdown", { bubbles: true, cancelable: true });
		screen.getByText("outside text").dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
	});
});

describe("when it listens", () => {
	test("not while inactive: nothing is added and a press reports nothing", () => {
		const add = vi.spyOn(document, "addEventListener");
		const onPress = vi.fn();
		render(
			<Probe
				onPress={onPress}
				isActive={false}
			/>,
		);
		expect(
			add.mock.calls.filter(([type]) => type === "pointerdown"),
		).toHaveLength(0);
		fireEvent.pointerDown(screen.getByText("outside text"));
		expect(onPress).not.toHaveBeenCalled();
	});

	test("starts when it becomes active and stops when it becomes inactive", () => {
		const onPress = vi.fn();
		const { rerender } = render(
			<Probe
				onPress={onPress}
				isActive={false}
			/>,
		);
		rerender(
			<Probe
				onPress={onPress}
				isActive
			/>,
		);
		fireEvent.pointerDown(screen.getByText("outside text"));
		expect(onPress).toHaveBeenCalledTimes(1);
		rerender(
			<Probe
				onPress={onPress}
				isActive={false}
			/>,
		);
		fireEvent.pointerDown(screen.getByText("outside text"));
		expect(onPress).toHaveBeenCalledTimes(1);
	});

	test("removes its listener when it unmounts, the very one it added", () => {
		const add = vi.spyOn(document, "addEventListener");
		const remove = vi.spyOn(document, "removeEventListener");
		const onPress = vi.fn();
		const { unmount } = render(<Probe onPress={onPress} />);
		const added = add.mock.calls.find(([type]) => type === "pointerdown");
		unmount();
		const removed = remove.mock.calls.find(([type]) => type === "pointerdown");
		expect(removed?.[1]).toBe(added?.[1]);
		expect(removed?.[2]).toBe(true);
		fireEvent.pointerDown(document.body);
		expect(onPress).not.toHaveBeenCalled();
	});

	test("uses the latest handler, never an old one", () => {
		const first = vi.fn();
		const second = vi.fn();
		const { rerender } = render(<Probe onPress={first} />);
		rerender(<Probe onPress={second} />);
		fireEvent.pointerDown(screen.getByText("outside text"));
		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledTimes(1);
	});

	test("one listener at a time, however often it renders", () => {
		const add = vi.spyOn(document, "addEventListener");
		const remove = vi.spyOn(document, "removeEventListener");
		const onPress = vi.fn();
		const { rerender } = render(<Probe onPress={onPress} />);
		rerender(<Probe onPress={onPress} />);
		rerender(<Probe onPress={onPress} />);
		const live =
			add.mock.calls.filter(([type]) => type === "pointerdown").length
			- remove.mock.calls.filter(([type]) => type === "pointerdown").length;
		expect(live).toBe(1);
	});
});

describe("without an element", () => {
	test("a ref nothing is attached to reports nothing and does not fail", () => {
		const onPress = vi.fn();
		renderHook(() => useOutsidePress({ current: null }, onPress, true));
		fireEvent.pointerDown(document.body);
		expect(onPress).not.toHaveBeenCalled();
	});
});
