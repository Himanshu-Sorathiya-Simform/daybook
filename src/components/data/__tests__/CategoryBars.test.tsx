import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { CategoryBars, type CategoryBarItem } from "../CategoryBars";

const BASE = {
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	totalLabel: "Total",
	negativeNote: "Refunds exceeded spending",
} as const;

/** Golden October's five categories (F08 section 5). */
const OCTOBER: CategoryBarItem[] = [
	{ category: "housing", minor: 1800000 },
	{ category: "food", minor: 622000 },
	{ category: "shopping", minor: 300000 },
	{ category: "entertainment", minor: 214800 },
	{ category: "transportation", minor: 180000 },
];

const barOf = (name: string) =>
	screen
		.getByText(name)
		.closest("li")!
		.querySelector<HTMLElement>("[data-part=bar]")!;

describe("CategoryBars (BR-F08-11, AC-F08-33)", () => {
	test("lists each category with its amount and its share of the spending", () => {
		render(
			<CategoryBars
				{...BASE}
				items={OCTOBER}
			/>,
		);
		const items = screen.getAllByRole("listitem");
		expect(items).toHaveLength(5);
		expect(items[0]).toHaveTextContent("Housing");
		expect(items[0]).toHaveTextContent("₹18,000.00");
		expect(items[0]).toHaveTextContent("57.8%");
		expect(items[1]).toHaveTextContent("Food");
		expect(items[1]).toHaveTextContent("₹6,220.00");
		expect(items[1]).toHaveTextContent("20.0%");
	});

	test("the total row is 31,168.00 and 100%", () => {
		render(
			<CategoryBars
				{...BASE}
				items={OCTOBER}
			/>,
		);
		const total = screen.getByText("Total").parentElement!;
		// The whole text, so a minus before it would not pass.
		expect(within(total).getByText("₹31,168.00")).toBeInTheDocument();
		expect(total).toHaveTextContent("100%");
	});

	test("the largest bar fills the track and the others are their share of it", () => {
		render(
			<CategoryBars
				{...BASE}
				items={OCTOBER}
			/>,
		);
		expect(barOf("Housing").style.width).toBe("100%");
		expect(parseFloat(barOf("Food").style.width)).toBeCloseTo(
			(622000 / 1800000) * 100,
		);
	});

	test("a bar is in its category's fixed colour", () => {
		render(
			<CategoryBars
				{...BASE}
				items={OCTOBER}
			/>,
		);
		expect(barOf("Housing").style.background).toBe("var(--cat-housing)");
		expect(barOf("Transportation").style.background).toBe(
			"var(--cat-transportation)",
		);
	});

	test("a very small amount still draws a sliver", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[
					{ category: "housing", minor: 1000000 },
					{ category: "food", minor: 1 },
				]}
			/>,
		);
		expect(barOf("Food").style.width).toBe("2%");
	});

	test("a category below zero is drawn at zero, in the negative colour, with the footnote", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[
					{ category: "food", minor: 200000 },
					{ category: "shopping", minor: -50000 },
				]}
			/>,
		);
		expect(barOf("Shopping").style.width).toBe("0%");
		const amount = screen.getByText("−₹500.00");
		expect(amount).toHaveClass("text-neg");
		expect(screen.getByText("Refunds exceeded spending")).toBeInTheDocument();
	});

	test("the total is the net, and shares are of the positive spending", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[
					{ category: "food", minor: 200000 },
					{ category: "shopping", minor: -50000 },
				]}
			/>,
		);
		expect(screen.getByText("Total").parentElement).toHaveTextContent(
			"₹1,500.00",
		);
		const items = screen.getAllByRole("listitem");
		expect(items[0]).toHaveTextContent("100.0%");
		expect(items[1]).toHaveTextContent("0.0%");
	});

	test("shows no footnote without a negative category", () => {
		render(
			<CategoryBars
				{...BASE}
				items={OCTOBER}
			/>,
		);
		expect(
			screen.queryByText("Refunds exceeded spending"),
		).not.toBeInTheDocument();
	});

	test("a category of exactly zero is not below zero: no footnote", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[
					{ category: "food", minor: 2000 },
					{ category: "shopping", minor: 0 },
				]}
			/>,
		);
		expect(
			screen.queryByText("Refunds exceeded spending"),
		).not.toBeInTheDocument();
	});

	test("with every category below zero the shares and the total's share are dashes", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[{ category: "food", minor: -100 }]}
			/>,
		);
		expect(screen.getByText("Total").parentElement).toHaveTextContent("—");
		expect(screen.getByRole("listitem")).toHaveTextContent("—");
	});

	test("a row with an href is a link, and one without is not", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[
					{
						category: "food",
						minor: 622000,
						href: "/transactions?cat=food",
					},
					{ category: "housing", minor: 1800000 },
				]}
			/>,
		);
		const links = screen.getAllByRole("link");
		expect(links).toHaveLength(1);
		expect(links[0]).toHaveAttribute("href", "/transactions?cat=food");
		expect(links[0]).toHaveTextContent("Food");
	});

	test("a link's label, when given, names it for a screen reader", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[
					{
						category: "other",
						minor: 600,
						href: "/transactions?cat=a,b",
						label: "Other, 2 categories",
					},
				]}
			/>,
		);
		expect(
			screen.getByRole("link", { name: "Other, 2 categories" }),
		).toBeInTheDocument();
	});

	test("amounts follow the profile's currency and locale", () => {
		render(
			<CategoryBars
				{...BASE}
				currency="JPY"
				numberLocale="ja-JP"
				items={[{ category: "food", minor: 5000 }]}
			/>,
		);
		expect(
			within(screen.getByRole("listitem")).getByText("￥5,000"),
		).toBeInTheDocument();
	});

	test("takes the caller's classes", () => {
		const { container } = render(
			<CategoryBars
				{...BASE}
				items={OCTOBER}
				className="mt-2"
			/>,
		);
		expect(container.firstElementChild).toHaveClass("mt-2");
	});

	test("the smallest amount alone fills the track, and is all of the total", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[{ category: "food", minor: 1 }]}
			/>,
		);
		expect(barOf("Food").style.width).toBe("100%");
		expect(screen.getByRole("listitem")).toHaveTextContent("100.0%");
		expect(screen.getByText("Total").parentElement).toHaveTextContent("100%");
	});

	test("a category of exactly zero draws no bar and has no share", () => {
		render(
			<CategoryBars
				{...BASE}
				items={[
					{ category: "food", minor: 100 },
					{ category: "shopping", minor: 0 },
				]}
			/>,
		);
		expect(barOf("Shopping").style.width).toBe("0%");
		const row = screen.getByText("Shopping").closest("li")!;
		expect(within(row).getByText("0.0%")).toBeInTheDocument();
	});

	test("the total follows the profile's number format too", () => {
		render(
			<CategoryBars
				{...BASE}
				currency="EUR"
				numberLocale="de-DE-u-nu-latn"
				items={[{ category: "food", minor: 124050 }]}
			/>,
		);
		expect(screen.getByText("Total").parentElement).toHaveTextContent(
			"1.240,50 €",
		);
	});

	test("the bars are hidden from screen readers, since the figures say the same", () => {
		render(
			<CategoryBars
				{...BASE}
				items={OCTOBER}
			/>,
		);
		expect(barOf("Food")).toHaveAttribute("aria-hidden", "true");
	});
});
