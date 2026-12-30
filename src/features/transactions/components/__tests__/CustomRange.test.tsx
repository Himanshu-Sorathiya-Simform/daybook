import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nProvider } from "react-aria-components";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { DateRange } from "@/components/forms/RangeCalendar";
import { CustomRange, DATE_COMMIT_MS, type CustomRangeProps } from "../CustomRange";

// The golden clock (TST-3); the timers tick with real time too, and a test that waits out the
// commit delay advances them by hand.
beforeEach(() => {
	vi.useFakeTimers({ shouldAdvanceTime: true });
	vi.setSystemTime(new Date("2026-11-02T06:30:00Z"));
});
afterEach(() => vi.useRealTimers());

const base: CustomRangeProps = {
	value: null,
	onChange: () => {},
	today: "2026-11-02",
	firstDayOfWeek: "monday",
	count: 4,
};

function renderRange(props: Partial<CustomRangeProps> = {}) {
	const onChange = vi.fn();
	const ui = (value: DateRange | null) => (
		<I18nProvider locale="en-IN">
			<CustomRange
				{...base}
				{...props}
				value={value}
				onChange={onChange}
			/>
		</I18nProvider>
	);
	const view = render(ui(props.value ?? null));
	return {
		onChange,
		user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) }),
		unmount: view.unmount,
		setValue: (value: DateRange | null) => view.rerender(ui(value)),
	};
}

const part = (field: "From" | "To", type: "day" | "month" | "year") =>
	screen.getByRole("spinbutton", { name: `${type}, ${field}` });
const day = (date: string) =>
	screen.getByRole("button", { name: new RegExp(`(^|, )\\w+, ${date}\\b`) });

describe("CustomRange (BR-F03-39, D-538, D-543)", () => {
	test("a range set from elsewhere fills both fields", () => {
		const { setValue } = renderRange();

		setValue({ start: "2026-10-05", end: "2026-10-20" });

		expect(part("From", "day")).toHaveAttribute("aria-valuenow", "5");
		expect(part("To", "day")).toHaveAttribute("aria-valuenow", "20");
	});

	test("a range cleared from elsewhere empties both fields and the line", () => {
		const { setValue } = renderRange({
			value: { start: "2026-10-05", end: "2026-10-20" },
		});
		expect(screen.getByText("16 days · 4 Transactions")).toBeInTheDocument();

		setValue(null);

		expect(part("From", "day")).toHaveAttribute("data-placeholder", "true");
		expect(part("To", "day")).toHaveAttribute("data-placeholder", "true");
		expect(screen.queryByText(/days/)).toBeNull();
	});

	test("with no range yet, the calendar's range commits", async () => {
		const { user, onChange } = renderRange();

		await user.click(day("5 October 2026"));
		await user.click(day("6 October 2026"));

		expect(onChange).toHaveBeenCalledExactlyOnceWith({
			start: "2026-10-05",
			end: "2026-10-06",
		});
	});

	test("one typed date alone commits nothing", async () => {
		const { user, onChange } = renderRange();

		await user.click(part("From", "day"));
		await user.keyboard("05102026");
		await act(() => vi.advanceTimersByTimeAsync(DATE_COMMIT_MS));

		expect(onChange).not.toHaveBeenCalled();
	});

	test("the calendar's range equal to the committed one commits nothing", async () => {
		const { user, onChange } = renderRange({
			value: { start: "2026-10-05", end: "2026-10-06" },
		});

		await user.click(day("5 October 2026"));
		await user.click(day("6 October 2026"));

		expect(onChange).not.toHaveBeenCalled();
	});

	test("a typed change put back before the wait ends commits nothing", async () => {
		const { user, onChange } = renderRange({
			value: { start: "2026-10-05", end: "2026-10-20" },
		});

		await user.click(part("To", "day"));
		await user.keyboard("{ArrowUp}{ArrowDown}");
		await act(() => vi.advanceTimersByTimeAsync(DATE_COMMIT_MS));

		expect(onChange).not.toHaveBeenCalled();
	});

	// AC-F03-74
	test("a typed change left within the wait commits when the control closes", async () => {
		const view = renderRange({
			value: { start: "2026-10-05", end: "2026-10-06" },
		});

		await view.user.click(part("To", "day"));
		await view.user.keyboard("{ArrowUp}");
		expect(view.onChange).not.toHaveBeenCalled();
		view.unmount();

		expect(view.onChange).toHaveBeenCalledExactlyOnceWith({
			start: "2026-10-05",
			end: "2026-10-07",
		});
	});

	// AC-F03-74
	test("leaving a date field commits at once, before the wait ends", async () => {
		const { user, onChange } = renderRange({
			value: { start: "2026-10-05", end: "2026-10-06" },
		});

		await user.click(part("To", "day"));
		await user.keyboard("{ArrowUp}");
		await user.click(document.body);

		expect(onChange).toHaveBeenCalledExactlyOnceWith({
			start: "2026-10-05",
			end: "2026-10-07",
		});
	});

	test("a range with the same start and a new end commits", async () => {
		const { user, onChange } = renderRange({
			value: { start: "2026-10-05", end: "2026-10-06" },
		});

		await user.click(part("To", "day"));
		await user.keyboard("{ArrowUp}");

		await waitFor(() => expect(onChange).toHaveBeenCalled());
		expect(onChange).toHaveBeenCalledExactlyOnceWith({
			start: "2026-10-05",
			end: "2026-10-07",
		});
	});

	test("puts the caller's classes on its root", () => {
		const { container } = render(
			<I18nProvider locale="en-IN">
				<CustomRange
					{...base}
					className="pt-2"
				/>
			</I18nProvider>,
		);

		expect(container.firstElementChild).toHaveClass("flex", "pt-2");
	});
});

describe("the calendar beside the fields", () => {
	test("typing waits 300 ms", () => {
		expect(DATE_COMMIT_MS).toBe(300);
	});

	test("choosing two days fills both fields before the page answers", async () => {
		const { user } = renderRange({ months: 1 });
		await user.click(day("1 November 2026"));
		await user.click(day("2 November 2026"));
		expect(part("From", "day")).toHaveAttribute("aria-valuenow", "1");
		expect(part("To", "day")).toHaveAttribute("aria-valuenow", "2");
	});

	test("choosing days drops a typed change still waiting", async () => {
		const { user, onChange } = renderRange({
			value: { start: "2026-11-01", end: "2026-11-02" },
			months: 1,
		});
		const from = part("From", "month");
		act(() => from.focus());
		await user.keyboard("{ArrowDown}");
		// The press on the calendar leaves the field, which sends what was typed first.
		onChange.mockClear();
		await user.click(day("1 November 2026"));
		onChange.mockClear();
		await user.click(day("1 November 2026"));
		await act(() => vi.advanceTimersByTimeAsync(DATE_COMMIT_MS));
		expect(onChange.mock.calls).toEqual([
			[{ start: "2026-11-01", end: "2026-11-01" }],
		]);
	});

	test("shows the range, two months unless told one, no day after today, and the week's own start", () => {
		const { setValue } = renderRange({ firstDayOfWeek: "saturday" });
		setValue({ start: "2026-10-05", end: "2026-10-05" });
		expect(screen.getAllByRole("grid")).toHaveLength(2);
		const weekdays = screen
			.getAllByRole("columnheader", { hidden: true })
			.map((each) => each.textContent?.[0]);
		expect(weekdays.slice(0, 3)).toEqual(["S", "S", "M"]);
		expect(day("5 October 2026").closest("[aria-selected]")).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});

	test("one month is one month, with tomorrow disabled", () => {
		renderRange({ months: 1 });
		expect(screen.getAllByRole("grid")).toHaveLength(1);
		expect(day("3 November 2026")).toHaveAttribute("aria-disabled", "true");
		expect(day("2 November 2026")).not.toHaveAttribute("aria-disabled");
	});

	test("one day reads in the singular", () => {
		renderRange({ value: { start: "2026-10-05", end: "2026-10-05" }, count: 1 });
		expect(screen.getByText("1 day · 1 Transaction")).toBeVisible();
	});

	test("the same day typed in both fields is a range of one day, not an error", async () => {
		const { user, onChange } = renderRange({
			value: { start: "2026-10-05", end: "2026-10-06" },
		});
		act(() => part("From", "day").focus());
		await user.keyboard("{ArrowUp}");
		expect(screen.queryByText(/on or before To/)).toBeNull();
		await act(() => vi.advanceTimersByTimeAsync(DATE_COMMIT_MS));
		expect(onChange).toHaveBeenCalledExactlyOnceWith({
			start: "2026-10-06",
			end: "2026-10-06",
		});
	});

	test("a new end alone, or a new start alone, reaches its field", () => {
		const { setValue } = renderRange({
			value: { start: "2026-10-05", end: "2026-10-20" },
		});
		setValue({ start: "2026-10-05", end: "2026-10-21" });
		expect(part("To", "day")).toHaveAttribute("aria-valuenow", "21");
		setValue({ start: "2026-10-04", end: "2026-10-21" });
		expect(part("From", "day")).toHaveAttribute("aria-valuenow", "4");
	});
});
