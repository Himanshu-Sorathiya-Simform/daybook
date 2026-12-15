// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

vi.mock("../ChartCanvas", () => ({
	default: () => <div data-testid="canvas" />,
}));

import { Chart } from "../Chart";

describe("Chart on the server (BR-F09-14, BR-F09-21)", () => {
	test("draws the box at its reserved height and never the chart", () => {
		const html = renderToString(
			<Chart
				option={{}}
				label="x"
				height={128}
				className="probe"
			/>,
		);
		expect(html).toContain("height:128px");
		expect(html).toContain("probe");
		expect(html).not.toContain("data-testid");
	});
});
