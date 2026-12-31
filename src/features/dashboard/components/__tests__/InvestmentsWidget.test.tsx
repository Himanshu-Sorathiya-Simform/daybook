import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { InvestmentsWidget } from "../InvestmentsWidget";

describe("Investments until F07 is built (BR-F08-15, D-640)", () => {
	test("is a section titled Investments that reads No investments yet.", () => {
		render(<InvestmentsWidget />);
		expect(screen.getByRole("region", { name: "Investments" })).toBeVisible();
		expect(screen.getByText("No investments yet.")).toBeVisible();
	});

	test("has no Simulated badge and no link", () => {
		render(<InvestmentsWidget />);
		expect(screen.queryByText("Simulated")).toBeNull();
		expect(screen.queryByRole("link")).toBeNull();
	});
});

test("its line starts at the left", () => {
	render(<InvestmentsWidget />);
	expect(screen.getByText("No investments yet.").parentElement).toHaveClass(
		"items-start",
		"text-left",
	);
});
