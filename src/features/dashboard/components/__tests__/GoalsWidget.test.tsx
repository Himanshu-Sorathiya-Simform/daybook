import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { GoalsWidget } from "../GoalsWidget";
import { InvestmentsWidget } from "../InvestmentsWidget";

// AC-F08-23, AC-F08-34
describe("Goals until F06 is built (BR-F08-13, D-640)", () => {
	test("is a section titled Goals that reads No Goals yet.", () => {
		render(<GoalsWidget />);
		expect(screen.getByRole("region", { name: "Goals" })).toBeVisible();
		expect(screen.getByText("No Goals yet.")).toBeVisible();
	});

	test("has no action link and no bar", () => {
		render(<GoalsWidget />);
		expect(screen.queryByRole("link")).toBeNull();
		expect(screen.queryByRole("progressbar")).toBeNull();
	});
});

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
