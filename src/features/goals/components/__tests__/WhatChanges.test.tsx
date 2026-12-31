import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";

import { BeforeAfter, WhatChanges } from "../WhatChanges";
import { draw } from "./draw";

test("before and after: an arrow to see, a word to hear", () => {
	const { container } = draw(
		<BeforeAfter
			before="16.7%"
			after="33.3%"
		/>,
	);
	expect(container.textContent).toBe("16.7% →  becomes 33.3%");
	expect(screen.getByText("→")).toHaveAttribute("aria-hidden", "true");
	expect(screen.getByText("becomes")).toHaveClass("sr-only");
});

test("each figure in its line: one that changes, one that does not, one still loading", () => {
	draw(
		<WhatChanges
			effects={[
				{ label: "Vacation", before: "₹1.00", after: "₹2.00" },
				{ label: "Income", before: "₹5.00", after: "₹5.00" },
				{ label: "Vacation", before: "", after: "", isLoading: true },
			]}
		/>,
	);
	const region = screen.getByRole("region", { name: "What changes" });
	expect(within(region).getByRole("heading", { level: 3 })).toHaveTextContent(
		"What changes",
	);
	expect(
		within(region)
			.getAllByRole("definition")
			.map((line) => line.textContent),
	).toEqual(["₹1.00 →  becomes ₹2.00", "₹5.00, no change", "Loading"]);
	expect(
		within(region)
			.getAllByRole("term")
			.map((term) => term.textContent),
	).toEqual(["Vacation", "Income", "Vacation"]);
	expect(screen.getByText("Loading")).toHaveClass("sr-only");
	expect(region.querySelector(".w-40")).toBeInTheDocument();
});
