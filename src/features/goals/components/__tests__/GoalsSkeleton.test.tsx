import { screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { GoalsSkeleton } from "../GoalsSkeleton";
import { draw } from "./draw";

test("it is one busy status, with a summary and 3 rows the size of the real ones", () => {
	draw(<GoalsSkeleton />);
	const status = screen.getByRole("status", { name: "Loading Goals" });
	expect(status).toHaveAttribute("aria-busy", "true");
	expect(status.textContent).toBe("");
	expect(status.querySelectorAll("[data-part=row]")).toHaveLength(3);
	for (const size of ["w-30", "h-11", "size-10", "w-2/5", "w-3/5"])
		expect(status.getElementsByClassName(size).length).toBeGreaterThan(0);
	expect(status.getElementsByClassName("h-2")).toHaveLength(3);
	expect(status.getElementsByClassName("h-2.5")).toHaveLength(4);
});
