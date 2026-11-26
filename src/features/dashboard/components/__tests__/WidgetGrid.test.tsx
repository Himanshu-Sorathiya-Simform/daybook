import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";

import { WIDE_COOKIE } from "@/lib/device-cookies";
import { defaultWidgets } from "@/lib/dashboard/views";
import { WIDE_QUERY } from "@/hooks/useWideWindow";
import { GRID_GAP } from "../../lib/grid";
import { WidgetGrid } from "../WidgetGrid";

type Callback = (entries: { contentRect: { width: number } }[]) => void;
let report: Callback | null = null;

/** A grid of `width` pixels, whose width the browser can report changing. */
function gridOf(width: number) {
	vi.stubGlobal(
		"ResizeObserver",
		class {
			constructor(callback: Callback) {
				report = callback;
			}
			observe() {}
			disconnect() {}
		},
	);
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
		width,
	} as DOMRect);
}

/** A window of `width`, as `matchMedia` reports it. */
function windowOf(width: number) {
	window.matchMedia = vi.fn((query: string) => ({
		matches: query === WIDE_QUERY && width >= 768,
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	})) as unknown as typeof window.matchMedia;
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	report = null;
	// @ts-expect-error jsdom has none; some tests set one.
	delete window.matchMedia;
	document.cookie = `${WIDE_COOKIE}=; Max-Age=0; Path=/`;
});

const renderGrid = (
	initialWide: boolean,
	widgets = defaultWidgets(),
	className?: string,
) =>
	render(
		<WidgetGrid
			widgets={widgets}
			initialWide={initialWide}
			renderWidget={(id) => <p>{id}</p>}
			{...(className ? { className } : {})}
		/>,
	);

/** What jsdom makes of a CSS length, which it rewrites (`calc(40px + 0.5 * (100% - 100px))`),
 * so a length is compared as the browser's own parser reads it. */
const css = (property: "width" | "left", value: string) => {
	const probe = document.createElement("div");
	probe.style[property] = value;
	return probe.style[property];
};

const grid = () => screen.getByText("recent").closest("[data-columns]")!;
const box = (id: string) =>
	screen.getByText(id).closest<HTMLElement>("[data-widget]")!;

describe("the grid's columns (AC-F08-31, D-629, D-635)", () => {
	test("from 640 px of its own width it has six columns", () => {
		gridOf(640);
		windowOf(500);
		renderGrid(false);
		expect(grid()).toHaveAttribute("data-columns", "6");
	});

	test("below 640 px it has one, and 639 is below", () => {
		gridOf(639);
		windowOf(1400);
		renderGrid(true);
		expect(grid()).toHaveAttribute("data-columns", "1");
	});

	test("the grid's own width decides, not the window's: a docked sidebar counts (D-626)", () => {
		gridOf(620);
		windowOf(1100);
		renderGrid(true);
		expect(grid()).toHaveAttribute("data-columns", "1");
	});

	test("a width the browser reports later changes it, both ways", () => {
		gridOf(900);
		windowOf(1100);
		renderGrid(true);
		expect(grid()).toHaveAttribute("data-columns", "6");
		act(() => report!([{ contentRect: { width: 400 } }]));
		expect(grid()).toHaveAttribute("data-columns", "1");
		act(() => report!([{ contentRect: { width: 700 } }]));
		expect(grid()).toHaveAttribute("data-columns", "6");
	});

	test("before anything is measured, the window's class decides", () => {
		vi.stubGlobal("ResizeObserver", undefined);
		windowOf(1000);
		renderGrid(false);
		expect(grid()).toHaveAttribute("data-columns", "6");
	});

	test("the server draws six columns when the cookie said wide, and one when it did not", () => {
		const html = (wide: boolean) =>
			renderToString(
				<WidgetGrid
					widgets={defaultWidgets()}
					initialWide={wide}
					renderWidget={(id) => <p>{id}</p>}
				/>,
			);
		expect(html(true)).toContain('data-columns="6"');
		expect(html(false)).toContain('data-columns="1"');
	});

	test("the window class is kept in the device cookie for the next visit (D-629)", () => {
		gridOf(900);
		windowOf(1100);
		renderGrid(false);
		expect(document.cookie).toContain(`${WIDE_COOKIE}=wide`);
	});
});

describe("the widgets' boxes (AC-F08-31)", () => {
	test("draws a box for each widget, in order, holding what renderWidget gives", () => {
		gridOf(900);
		windowOf(1100);
		renderGrid(true);
		const ids = [...document.querySelectorAll("[data-widget]")].map((each) =>
			each.getAttribute("data-widget"),
		);
		expect(ids).toEqual([
			"recent",
			"budgets",
			"categories",
			"incomeExpenses",
			"goals",
			"upcoming",
			"investments",
			"heatmap",
		]);
		expect(screen.getByText("budgets")).toBeVisible();
	});

	test("places each box from the grid's width and its row", () => {
		gridOf(900);
		windowOf(1100);
		renderGrid(true);
		expect(box("recent").style).toMatchObject({
			top: "0px",
			left: "0px",
			height: "580px",
		});
		expect(box("recent").style.width).toBe(
			css("width", "calc((100% - 100px) / 6 * 3 + 40px)"),
		);
		expect(box("budgets").style.left).toBe(
			css("left", `calc((100% - 100px) / 6 * 3 + ${3 * GRID_GAP}px)`),
		);
		expect(box("categories").style.top).toBe("600px");
	});

	test("the grid is as tall as its rows, which the server knows", () => {
		gridOf(900);
		windowOf(1100);
		renderGrid(true);
		expect(grid()).toHaveStyle({ height: "1710px" });
	});

	test("one column stacks them, each the full width", () => {
		gridOf(400);
		windowOf(400);
		renderGrid(false);
		expect(box("recent").style.width).toBe("100%");
		expect(box("budgets").style.top).toBe("600px");
		expect(box("budgets").style.left).toBe("0px");
		expect(grid()).toHaveStyle({ height: "3380px" });
	});

	test("marks the stretched widget of a row, and gives every box its size", () => {
		gridOf(900);
		windowOf(1100);
		renderGrid(true);
		expect(box("heatmap")).toHaveAttribute("data-stretched");
		expect(box("heatmap")).toHaveAttribute("data-size", "3");
		expect(box("recent")).not.toHaveAttribute("data-stretched");
	});

	test("every box is positioned inside the grid, which is the positioning parent", () => {
		gridOf(900);
		windowOf(1100);
		renderGrid(true);
		expect(box("recent")).toHaveClass("absolute");
		expect(grid()).toHaveClass("relative");
	});

	test("no widgets give a grid of no height", () => {
		gridOf(900);
		windowOf(1100);
		const { container } = render(
			<WidgetGrid
				widgets={[]}
				initialWide
				renderWidget={(id) => <p>{id}</p>}
			/>,
		);
		expect(container.firstElementChild).toHaveStyle({ height: "0px" });
		expect(document.querySelectorAll("[data-widget]")).toHaveLength(0);
	});

	test("takes a className", () => {
		gridOf(900);
		windowOf(1100);
		renderGrid(true, defaultWidgets(), "probe");
		expect(grid()).toHaveClass("probe", "relative");
	});
});

describe("the grid in Customize mode (BR-F08-25, AC-F08-36)", () => {
	const renderEditing = (editing: boolean) => {
		gridOf(900);
		windowOf(1100);
		return render(
			<WidgetGrid
				widgets={defaultWidgets()}
				initialWide
				editing={editing}
				renderWidget={(id) => <p>{id}</p>}
				renderToolbar={(placement) => (
					<span data-testid="toolbar">{`${placement.id}:${placement.size}`}</span>
				)}
			/>,
		);
	};

	test("outlines every box, dashed on a stretched widget and solid on the others", () => {
		renderEditing(true);
		expect(box("heatmap")).toHaveClass("outline-dashed", "outline-edge");
		expect(box("heatmap")).not.toHaveClass("outline-solid");
		for (const id of [
			"recent",
			"budgets",
			"categories",
			"goals",
			"investments",
		]) {
			expect(box(id)).toHaveClass("outline-solid", "outline-edge");
			expect(box(id)).not.toHaveClass("outline-dashed");
		}
	});

	test("gives each box its toolbar, with the widget's id and its own size", () => {
		renderEditing(true);
		const toolbars = screen
			.getAllByTestId("toolbar")
			.map((each) => each.textContent);
		expect(toolbars).toHaveLength(8);
		expect(toolbars).toContain("goals:2");
		expect(toolbars).toContain("heatmap:3");
		expect(box("goals")).toContainElement(screen.getByText("goals:2"));
	});

	test("a move or a resize animates for 260 ms, the grid's height too, and not with reduced motion", () => {
		renderEditing(true);
		for (const element of [grid(), box("recent")]) {
			expect(element).toHaveClass(
				"transition-[left,top,width,height]",
				"duration-260",
				"motion-reduce:transition-none",
			);
			expect(element.className).toContain(
				"ease-[cubic-bezier(0.2,0.7,0.2,1)]",
			);
		}
	});

	test("outside Customize there is no outline, no toolbar and no animation", () => {
		renderEditing(false);
		expect(screen.queryAllByTestId("toolbar")).toHaveLength(0);
		for (const element of [grid(), box("recent"), box("heatmap")]) {
			expect(element.className).not.toContain("outline");
			expect(element.className).not.toContain("duration-260");
		}
	});

	test("without a toolbar slot, editing only outlines", () => {
		gridOf(900);
		windowOf(1100);
		render(
			<WidgetGrid
				widgets={defaultWidgets()}
				initialWide
				editing
				renderWidget={(id) => <p>{id}</p>}
			/>,
		);
		expect(box("recent")).toHaveClass("outline-solid");
		expect(screen.queryAllByTestId("toolbar")).toHaveLength(0);
	});

	test("the boxes keep their places in Customize mode", () => {
		renderEditing(true);
		expect(box("recent").style.top).toBe("0px");
		expect(box("categories").style.top).toBe("600px");
		expect(grid()).toHaveStyle({ height: "1710px" });
	});

	describe("room for the toolbars in one column (D-664, AC-F08-36)", () => {
		const renderIn = (width: number, editing: boolean) => {
			gridOf(width);
			windowOf(width);
			return render(
				<WidgetGrid
					widgets={defaultWidgets()}
					initialWide={width >= 640}
					editing={editing}
					renderWidget={(id) => <p>{id}</p>}
				/>,
			);
		};

		test("editing in one column gives the grid and the boxes their room, and marks each box", () => {
			renderIn(400, true);
			expect(box("recent").style.top).toBe("60px");
			expect(box("budgets").style.top).toBe("712px");
			expect(box("recent")).toHaveAttribute("data-room");
			expect(grid()).toHaveStyle({ height: "3804px" });
		});

		test("not editing, the same width has no room", () => {
			renderIn(400, false);
			expect(box("recent").style.top).toBe("0px");
			expect(box("recent")).not.toHaveAttribute("data-room");
			expect(grid()).toHaveStyle({ height: "3380px" });
		});

		test("editing in six columns has none: the toolbar straddles the top edge", () => {
			renderIn(900, true);
			expect(box("recent").style.top).toBe("0px");
			expect(box("recent")).not.toHaveAttribute("data-room");
			expect(grid()).toHaveStyle({ height: "1710px" });
		});

		test("every box is a group, so its toolbar can read the room", () => {
			renderIn(400, true);
			expect(box("recent")).toHaveClass("group");
		});
	});
});
