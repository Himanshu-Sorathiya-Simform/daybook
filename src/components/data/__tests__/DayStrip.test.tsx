import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, test, vi } from "vitest";

import { DayStrip, type DayStripHandle, type DayStripProps } from "../DayStrip";

/** Golden October's Out by day (F08 section 5), the 1st first. */
const OCTOBER = Array.from({ length: 31 }, (_, index) => {
	const day = index + 1;
	return (
		{
			1: 1800000,
			4: 230000,
			5: 64900,
			7: 450000,
			9: -150000,
			11: 180000,
			12: 149900,
			14: 290000,
			19: 64000,
			31: 38000,
		}[day] ?? 0
	);
});
/** The cap of section 5: 1.25 times the second-largest day, 450,000. */
const CAP = 562500;

function renderStrip(props: Partial<DayStripProps> = {}) {
	const onSelect = vi.fn();
	const onEscape = vi.fn();
	const ref = createRef<DayStripHandle>();
	const view = render(
		<DayStrip
			days={OCTOBER}
			cap={CAP}
			label="Daily spending"
			dayName={(day, out) => `${day} Oct: ${out === 0 ? "nothing" : out}`}
			cutLabel={(out) => `cut ${out / 100}`}
			onSelect={onSelect}
			onEscape={onEscape}
			ref={ref}
			{...props}
		/>,
	);
	return { ...view, onSelect, onEscape, ref, user: userEvent.setup() };
}

const bar = (day: number) =>
	screen.getByRole("button", { name: new RegExp(`^${day} Oct:`) });
const part = (day: number, name: string) =>
	bar(day).querySelector<HTMLElement>(`[data-part="${name}"]`);

describe("the group and its days (BR-F08-30)", () => {
	test("is one named group of buttons, one for each day", () => {
		renderStrip();
		expect(screen.getByRole("group", { name: "Daily spending" })).toBeVisible();
		expect(screen.getAllByRole("button")).toHaveLength(31);
	});

	test("each day is named by the page's words, with nothing for an empty day", () => {
		renderStrip();
		expect(bar(1)).toHaveAccessibleName("1 Oct: 1800000");
		expect(bar(2)).toHaveAccessibleName("2 Oct: nothing");
		expect(bar(9)).toHaveAccessibleName("9 Oct: -150000");
	});

	test("a month of any length lays out its own columns", () => {
		for (const length of [28, 29, 30, 31]) {
			const { container, unmount } = renderStrip({
				days: Array.from({ length }, () => 0),
				cap: null,
			});
			const group = container.querySelector<HTMLElement>("fieldset");
			expect(group?.style.gridTemplateColumns).toBe(
				`repeat(${length}, minmax(0, 1fr))`,
			);
			expect(screen.getAllByRole("button")).toHaveLength(length);
			unmount();
		}
	});

	test("an empty month draws a group and no buttons, without failing", () => {
		const { container } = renderStrip({ days: [], cap: null });
		expect(container.querySelector<HTMLElement>(".bg-ink")?.style.width).toBe(
			"100%",
		);
		expect(screen.getByRole("group")).toBeVisible();
		expect(screen.queryAllByRole("button")).toHaveLength(0);
	});

	test("takes a className", () => {
		const { container } = renderStrip({ className: "probe" });
		expect(container.firstElementChild).toHaveClass("probe");
	});
});

describe("the bars", () => {
	test("height follows Out against the cap, a day above it filling the bar", () => {
		renderStrip();
		expect(part(7, "bar")?.style.height).toBe(`${(450000 / CAP) * 100}%`);
		expect(part(4, "bar")?.style.height).toBe(`${(230000 / CAP) * 100}%`);
		expect(part(1, "bar")?.style.height).toBe("100%");
	});

	test("a tiny day is still drawn, at least 5% high", () => {
		renderStrip({ days: [1, 1000000], cap: null });
		expect(part(1, "bar")?.style.height).toBe("5%");
		expect(part(2, "bar")?.style.height).toBe("100%");
	});

	test("a day with no Out draws no bar", () => {
		renderStrip();
		expect(part(2, "bar")?.style.height).toBe("0%");
	});

	test("with no cap the largest day fills the bar and none is cut", () => {
		const { container } = renderStrip({ cap: null });
		expect(part(1, "bar")?.style.height).toBe("100%");
		expect(part(7, "bar")?.style.height).toBe(`${(450000 / 1800000) * 100}%`);
		expect(container.querySelectorAll('[data-part="cut"]')).toHaveLength(0);
	});

	test("the smallest amounts there are still fill the space", () => {
		renderStrip({ days: [1, -1], cap: null });
		expect(part(1, "bar")?.style.height).toBe("100%");
		expect(part(2, "refund")?.style.height).toBe("100%");
	});

	test("everything drawn is hidden from screen readers, since each day's name says it", () => {
		const { container } = renderStrip({ today: 20 });
		const lines = container.querySelectorAll(".bg-ink, .bg-line");
		expect(lines).toHaveLength(2);
		for (const line of lines)
			expect(line).toHaveAttribute("aria-hidden", "true");
		for (const drawn of bar(1).children)
			expect(drawn).toHaveAttribute("aria-hidden", "true");
	});

	test("a day never submits a form it is in", async () => {
		const onSubmit = vi.fn((event: React.SubmitEvent) => event.preventDefault());
		const onSelect = vi.fn();
		render(
			<form onSubmit={onSubmit}>
				<DayStrip
					days={[100]}
					label="Daily spending"
					dayName={(day) => `Day ${day}`}
					cutLabel={() => ""}
					onSelect={onSelect}
				/>
			</form>,
		);
		await userEvent.setup().click(screen.getByRole("button", { name: "Day 1" }));
		expect(onSelect).toHaveBeenCalledExactlyOnceWith(1);
		expect(onSubmit).not.toHaveBeenCalled();
	});

	test("a lone day scales to itself", () => {
		renderStrip({ days: [0, 500000, 0], cap: null });
		expect(part(2, "bar")?.style.height).toBe("100%");
	});

	test("a month of nothing scales without dividing by zero", () => {
		renderStrip({ days: [0, 0, 0], cap: null });
		expect(part(1, "bar")?.style.height).toBe("0%");
	});
});

describe("refunds below the line (TXN-7)", () => {
	test("a refund day draws below, in the refund part, at its share of the largest refund", () => {
		renderStrip({ days: [100, -200, -100, 0], cap: null });
		expect(part(2, "refund")?.style.height).toBe("100%");
		expect(part(3, "refund")?.style.height).toBe("50%");
		expect(part(1, "refund")?.style.height).toBe("0%");
	});

	test("golden 9 October is the only refund, so it fills its space", () => {
		renderStrip();
		expect(part(9, "refund")?.style.height).toBe("100%");
		expect(part(9, "bar")?.style.height).toBe("0%");
		expect(part(7, "refund")?.style.height).toBe("0%");
	});

	test("the refund part is in the negative colour", () => {
		renderStrip();
		expect(part(9, "refund")).toHaveClass("bg-neg");
	});
});

describe("cut days (BR-F08-30)", () => {
	test("a day above the cap shows its cut gap and its figure", () => {
		const { container } = renderStrip();
		expect(part(1, "cut")).toBeInTheDocument();
		expect(container.querySelectorAll('[data-part="cut"]')).toHaveLength(1);
		expect(
			container.querySelector('[data-label="cut 18000"]'),
		).toBeInTheDocument();
	});

	test("a day exactly at the cap is not cut", () => {
		const { container } = renderStrip({ days: [100, 80], cap: 100 });
		expect(container.querySelectorAll('[data-part="cut"]')).toHaveLength(0);
	});

	test("a day one above the cap is cut", () => {
		const { container } = renderStrip({ days: [101, 80], cap: 100 });
		expect(container.querySelectorAll('[data-part="cut"]')).toHaveLength(1);
	});

	test("only cut days carry a figure", () => {
		const { container } = renderStrip();
		expect(container.querySelector('[data-label="cut 2300"]')).toBeNull();
	});

	test("the gap is in the section's colour, so the bar reads as cut", () => {
		renderStrip();
		expect(part(1, "cut")).toHaveClass("bg-section");
	});

	test("a cut day's figure sits at the left in the first half and at the right in the second", () => {
		const days = Array.from({ length: 10 }, () => 0);
		days[1] = 1000;
		days[8] = 1000;
		days[0] = 100;
		const { container } = renderStrip({ days, cap: 100 });
		const figures = container.querySelectorAll('[data-label^="cut "]');
		expect(figures[0]).toHaveClass("left-0");
		expect(figures[1]).toHaveClass("right-0");
	});

	test("the figure is hidden from screen readers, the button's name says it", () => {
		const { container } = renderStrip();
		expect(
			container
				.querySelector('[data-label="cut 18000"]')!
				.closest("[aria-hidden]"),
		).toHaveAttribute("aria-hidden", "true");
		// The figure is no text of the button, so the label holds every visible word (WCAG 2.5.3).
		expect(screen.getByRole("button", { name: /^1 Oct/ })).not.toHaveTextContent(
			"cut",
		);
	});
});

describe("the axis", () => {
	test("numbers days 1, 8, 15, 22 and 29 only", () => {
		const { container } = renderStrip();
		const labels = [...container.querySelectorAll(".text-axis")]
			.map((node) => node.getAttribute("data-label"))
			.filter(Boolean);
		expect(labels).toEqual(["1", "8", "15", "22", "29"]);
	});

	test("February has no 29 in a common year", () => {
		const { container } = renderStrip({
			days: Array.from({ length: 28 }, () => 0),
			cap: null,
		});
		const labels = [...container.querySelectorAll(".text-axis")]
			.map((node) => node.getAttribute("data-label"))
			.filter(Boolean);
		expect(labels).toEqual(["1", "8", "15", "22"]);
	});
});

describe("the current month (D-643)", () => {
	const NOVEMBER = Array.from({ length: 30 }, (_, index) =>
		index === 0 ? 1842000 : 0,
	);

	test("only days up to today are buttons", () => {
		renderStrip({
			days: NOVEMBER,
			today: 2,
			cap: null,
			dayName: (day) => `${day} Nov`,
		});
		expect(screen.getAllByRole("button")).toHaveLength(2);
		expect(screen.getByRole("button", { name: "1 Nov" })).toBeVisible();
		expect(screen.getByRole("button", { name: "2 Nov" })).toBeVisible();
		expect(screen.queryByRole("button", { name: "3 Nov" })).toBeNull();
	});

	test("the later days are drawn and hidden from screen readers", () => {
		const { container } = renderStrip({ days: NOVEMBER, today: 2, cap: null });
		const later = container.querySelectorAll('[data-part="later"]');
		expect(later).toHaveLength(28);
		for (const node of later)
			expect(node).toHaveAttribute("aria-hidden", "true");
	});

	test("the baseline is solid to today and faint after it", () => {
		const { container } = renderStrip({ days: NOVEMBER, today: 2, cap: null });
		const solid = container.querySelector<HTMLElement>(".bg-ink");
		const faint = container.querySelector<HTMLElement>(".bg-line");
		expect(solid?.style.width).toBe(`${(2 / 30) * 100}%`);
		expect(faint?.style.left).toBe(`${(2 / 30) * 100}%`);
	});

	test("a past month's baseline is solid all the way, with no faint part", () => {
		const { container } = renderStrip();
		expect(container.querySelector<HTMLElement>(".bg-ink")?.style.width).toBe(
			"100%",
		);
		expect(container.querySelector(".bg-line")).toBeNull();
	});

	test("on the last day of the month every day is a button and nothing is faint", () => {
		const { container } = renderStrip({ days: NOVEMBER, today: 30, cap: null });
		expect(screen.getAllByRole("button")).toHaveLength(30);
		expect(container.querySelector(".bg-line")).toBeNull();
	});

	test("a today past the month's end counts as its last day", () => {
		renderStrip({ days: NOVEMBER, today: 45, cap: null });
		expect(screen.getAllByRole("button")).toHaveLength(30);
	});

	test("on the 1st there is one day to choose", () => {
		renderStrip({ days: NOVEMBER, today: 1, cap: null });
		expect(screen.getAllByRole("button")).toHaveLength(1);
	});
});

describe("selecting (BR-F08-30)", () => {
	test("a press selects the day, once", async () => {
		const { user, onSelect } = renderStrip();
		await user.click(bar(12));
		expect(onSelect).toHaveBeenCalledExactlyOnceWith(12);
	});

	test("Enter and Space press a day too", async () => {
		const { user, onSelect } = renderStrip();
		bar(12).focus();
		await user.keyboard("{Enter}");
		await user.keyboard(" ");
		expect(onSelect).toHaveBeenCalledTimes(2);
		expect(onSelect).toHaveBeenLastCalledWith(12);
	});

	test("the selected day is pressed and in the accent colour; the others are not", () => {
		renderStrip({ selected: 12 });
		expect(bar(12)).toHaveAttribute("aria-pressed", "true");
		expect(part(12, "bar")).toHaveClass("bg-accent");
		expect(bar(11)).toHaveAttribute("aria-pressed", "false");
		expect(part(11, "bar")).toHaveClass("bg-bar");
	});

	test("with none selected every day is not pressed", () => {
		renderStrip();
		for (const button of screen.getAllByRole("button")) {
			expect(button).toHaveAttribute("aria-pressed", "false");
		}
	});
});

describe("one tab stop, and the arrows (BR-F08-30)", () => {
	test("only the last day that can be chosen is in the tab order, without a selection", () => {
		renderStrip();
		const stops = screen
			.getAllByRole("button")
			.filter((button) => button.getAttribute("tabindex") === "0");
		expect(stops).toEqual([bar(31)]);
	});

	test("today is the stop in the current month", () => {
		renderStrip({
			days: Array.from({ length: 30 }, () => 0),
			today: 2,
			cap: null,
		});
		const stops = screen
			.getAllByRole("button")
			.filter((button) => button.getAttribute("tabindex") === "0");
		expect(stops).toHaveLength(1);
		expect(stops[0]).toHaveAttribute("data-day", "2");
	});

	test("the selected day is the stop while a day is selected", () => {
		renderStrip({ selected: 12 });
		const stops = screen
			.getAllByRole("button")
			.filter((button) => button.getAttribute("tabindex") === "0");
		expect(stops).toEqual([bar(12)]);
	});

	test("Tab goes into the strip once and out of it again", async () => {
		const { user } = renderStrip();
		await user.tab();
		expect(bar(31)).toHaveFocus();
		await user.tab();
		expect(document.body).toHaveFocus();
	});

	test("without a selection the arrows move focus and select nothing", async () => {
		const { user, onSelect } = renderStrip();
		bar(10).focus();
		await user.keyboard("{ArrowRight}");
		expect(bar(11)).toHaveFocus();
		await user.keyboard("{ArrowLeft}{ArrowLeft}");
		expect(bar(9)).toHaveFocus();
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("Home and End go to the first and the last day", async () => {
		const { user, onSelect } = renderStrip();
		bar(10).focus();
		await user.keyboard("{Home}");
		expect(bar(1)).toHaveFocus();
		await user.keyboard("{End}");
		expect(bar(31)).toHaveFocus();
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("the arrows stop at the ends", async () => {
		const { user } = renderStrip();
		bar(1).focus();
		await user.keyboard("{ArrowLeft}");
		expect(bar(1)).toHaveFocus();
		bar(31).focus();
		await user.keyboard("{ArrowRight}");
		expect(bar(31)).toHaveFocus();
	});

	test("in the current month End is today, and the arrows stop there", async () => {
		const { user } = renderStrip({
			days: Array.from({ length: 30 }, () => 0),
			today: 2,
			cap: null,
		});
		bar(1).focus();
		await user.keyboard("{End}");
		expect(screen.getByRole("button", { name: /^2 Oct/ })).toHaveFocus();
		await user.keyboard("{ArrowRight}");
		expect(screen.getByRole("button", { name: /^2 Oct/ })).toHaveFocus();
	});

	test("while a day is selected the arrows move the selection with them", async () => {
		const { user, onSelect } = renderStrip({ selected: 12 });
		bar(12).focus();
		await user.keyboard("{ArrowRight}");
		expect(onSelect).toHaveBeenLastCalledWith(13);
		expect(bar(13)).toHaveFocus();
		await user.keyboard("{Home}");
		expect(onSelect).toHaveBeenLastCalledWith(1);
	});

	test("at an end the arrow selects nothing new, so it never closes the day", async () => {
		const { user, onSelect } = renderStrip({ selected: 1 });
		bar(1).focus();
		await user.keyboard("{ArrowLeft}{Home}");
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("while today is selected, the right arrow selects no later day, which is no button (D-643)", async () => {
		const { user, onSelect } = renderStrip({
			days: Array.from({ length: 30 }, () => 0),
			today: 2,
			cap: null,
			selected: 2,
		});
		screen.getByRole("button", { name: /^2 Oct/ }).focus();
		await user.keyboard("{ArrowRight}{End}");
		expect(onSelect).not.toHaveBeenCalled();
		expect(screen.getByRole("button", { name: /^2 Oct/ })).toHaveFocus();
	});

	test("other keys do nothing", async () => {
		const { user, onSelect } = renderStrip({ selected: 12 });
		bar(12).focus();
		await user.keyboard("a{ArrowUp}{ArrowDown}{PageUp}");
		expect(bar(12)).toHaveFocus();
		expect(onSelect).not.toHaveBeenCalled();
	});

	test("an arrow's default action is prevented, so the page does not scroll", async () => {
		renderStrip();
		bar(10).focus();
		const event = new KeyboardEvent("keydown", {
			key: "ArrowRight",
			bubbles: true,
			cancelable: true,
		});
		bar(10).dispatchEvent(event);
		expect(event.defaultPrevented).toBe(true);
	});
});

describe("Escape (BR-F08-31)", () => {
	test("with a day selected it reports once", async () => {
		const { user, onEscape } = renderStrip({ selected: 12 });
		bar(12).focus();
		await user.keyboard("{Escape}");
		expect(onEscape).toHaveBeenCalledTimes(1);
	});

	test("with none selected it does nothing", async () => {
		const { user, onEscape } = renderStrip();
		bar(12).focus();
		await user.keyboard("{Escape}");
		expect(onEscape).not.toHaveBeenCalled();
	});

	test("works without a handler", async () => {
		const user = userEvent.setup();
		render(
			<DayStrip
				days={OCTOBER}
				cap={CAP}
				selected={12}
				label="Daily spending"
				dayName={(day) => `${day} Oct`}
				cutLabel={() => ""}
				onSelect={() => {}}
			/>,
		);
		screen.getByRole("button", { name: "12 Oct" }).focus();
		await user.keyboard("{Escape}");
		expect(screen.getByRole("button", { name: "12 Oct" })).toBeVisible();
	});

	test("is not passed on to what holds the strip", async () => {
		const outer = vi.fn();
		const user = userEvent.setup();
		render(
			<div onKeyDown={outer}>
				<DayStrip
					days={OCTOBER}
					cap={CAP}
					selected={12}
					label="Daily spending"
					dayName={(day) => `${day} Oct`}
					cutLabel={() => ""}
					onSelect={() => {}}
				/>
			</div>,
		);
		screen.getByRole("button", { name: "12 Oct" }).focus();
		await user.keyboard("{Escape}");
		expect(outer).not.toHaveBeenCalled();
	});
});

describe("the handle", () => {
	test("focus puts focus on a day's bar", () => {
		const { ref } = renderStrip();
		ref.current?.focus(12);
		expect(bar(12)).toHaveFocus();
	});

	test("a day that is not a button takes no focus", () => {
		const { ref } = renderStrip({
			days: Array.from({ length: 30 }, () => 0),
			today: 2,
			cap: null,
		});
		ref.current?.focus(20);
		expect(document.body).toHaveFocus();
	});
});
