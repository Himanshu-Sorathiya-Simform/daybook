// @vitest-environment node
import { renderToString } from "react-dom/server";
import { prerender } from "react-dom/static";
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

	test("leaves the chart's code out of the page even when the server waits for every part", async () => {
		const page = await prerender(
			<Chart
				option={{}}
				label="x"
				height={128}
			/>,
			// The part that only a browser draws is reported here, and the box stays.
			{ onError: () => {} },
		);
		const html = await new Response(page.prelude).text();
		expect(html).toContain("height:128px");
		expect(html).not.toContain("data-testid");
	});
});
