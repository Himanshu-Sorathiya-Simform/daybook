import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider } from "react-aria-components";
import { describe, expect, test } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { testClient } from "@/hooks/__tests__/helpers";
import { FigureLink } from "../FigureLink";

/** The app's shell gives every link its router, so a press is a client navigation. */
function renderLink(navigate: (href: string) => void = () => {}) {
	return render(
		<AppProviders
			navigate={() => {}}
			queryClient={testClient()}
		>
			<RouterProvider navigate={navigate}>
				<FigureLink
					href="/transactions?type=income"
					label="₹85,000.00, open these Transactions"
					className="probe"
				>
					₹85,000.00
				</FigureLink>
			</RouterProvider>
		</AppProviders>,
	);
}

describe("FigureLink (BR-F08-08)", () => {
	test("is a link to its address, named for the figure and where it goes", () => {
		renderLink();
		expect(
			screen.getByRole("link", {
				name: "₹85,000.00, open these Transactions",
			}),
		).toHaveAttribute("href", "/transactions?type=income");
	});

	test("the name starts with what is shown, so it still contains the visible text", () => {
		renderLink();
		const link = screen.getByRole("link");
		expect(
			link.getAttribute("aria-label")?.startsWith(link.textContent ?? "?"),
		).toBe(true);
	});

	test("shows its figure and takes a className", () => {
		renderLink();
		expect(screen.getByRole("link")).toHaveTextContent("₹85,000.00");
		expect(screen.getByRole("link")).toHaveClass("probe");
	});

	test("is not underlined at rest: the figure is the page's own number", () => {
		renderLink();
		expect(screen.getByRole("link")).not.toHaveClass("underline");
	});

	test("a press goes through the app's router, not a page load", async () => {
		const calls: string[] = [];
		renderLink((href) => calls.push(href));
		await userEvent.setup().click(screen.getByRole("link"));
		expect(calls).toEqual(["/transactions?type=income"]);
	});

	test("the keyboard reaches it and Enter follows it", async () => {
		const calls: string[] = [];
		renderLink((href) => calls.push(href));
		const user = userEvent.setup();
		await user.tab();
		expect(screen.getByRole("link")).toHaveFocus();
		await user.keyboard("{Enter}");
		expect(calls).toEqual(["/transactions?type=income"]);
	});
});
