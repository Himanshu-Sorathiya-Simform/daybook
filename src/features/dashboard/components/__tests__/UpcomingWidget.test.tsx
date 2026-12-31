import { render, screen, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { dashboardAnswer } from "../../lib/__tests__/fixtures";
import { DASHBOARD_MESSAGES } from "@/lib/dashboard/messages";
import { UpcomingWidget } from "../UpcomingWidget";
import { IN } from "./helpers";

const show = (data = dashboardAnswer()) =>
	render(
		<UpcomingWidget
			data={data}
			locale={IN}
		/>,
	);

describe("Coming up (BR-F08-14, D-633, AC-F08-34)", () => {
	test("is a section titled Coming up, with the Subscriptions action", () => {
		show();
		expect(screen.getByRole("region", { name: "Coming up" })).toBeVisible();
		expect(screen.getByRole("link", { name: "Subscriptions" })).toHaveAttribute(
			"href",
			"/subscriptions",
		);
	});

	test("the action takes no change of underline or thickness on hover, only its colour", () => {
		show();
		expect(screen.getByRole("link", { name: "Subscriptions" })).toHaveClass(
			"underline",
			"hover:decoration-1",
			"hover:text-accent-hover",
		);
	});

	test("lists golden's 4 renewals with their dates and amounts", () => {
		show();
		const items = screen.getAllByRole("listitem");
		expect(items).toHaveLength(4);
		expect(items[0]).toHaveTextContent("Netflix");
		expect(items[0]).toHaveTextContent("5 Nov");
		expect(items[0]).toHaveTextContent("₹649.00");
		expect(items[1]).toHaveTextContent("Cult Gym");
		expect(items[1]).toHaveTextContent("10 Nov");
		expect(items[1]).toHaveTextContent("₹1,500.00");
		expect(items[2]).toHaveTextContent("Sunrise Apartments");
		expect(items[2]).toHaveTextContent("1 Dec");
		expect(items[2]).toHaveTextContent("₹18,000.00");
	});

	test("a date in another year has the year: 12 Oct 2027", () => {
		show();
		const prime = screen.getAllByRole("listitem")[3]!;
		expect(prime).toHaveTextContent("Amazon Prime");
		expect(prime).toHaveTextContent("12 Oct 2027");
		expect(
			within(screen.getAllByRole("listitem")[0]!).queryByText(/2026/),
		).toBeNull();
	});

	test("the monthly cost line reads ₹20,273.92 a month across 4 Subscriptions", () => {
		show();
		expect(
			screen.getByText("₹20,273.92 a month across 4 Subscriptions"),
		).toBeVisible();
	});

	test("fewer than 4 renewals lists those it has", () => {
		const answer = dashboardAnswer();
		show(
			dashboardAnswer({
				subscriptions: {
					...answer.subscriptions,
					upcoming: answer.subscriptions.upcoming.slice(0, 2),
				},
			}),
		);
		expect(screen.getAllByRole("listitem")).toHaveLength(2);
	});

	test("without a renewal it reads No upcoming renewals. and keeps the action", () => {
		const answer = dashboardAnswer();
		show(
			dashboardAnswer({
				subscriptions: { ...answer.subscriptions, upcoming: [], count: 0 },
			}),
		);
		expect(screen.getByText("No upcoming renewals.")).toBeVisible();
		expect(screen.queryAllByRole("listitem")).toHaveLength(0);
		expect(screen.queryByText(/a month across/)).toBeNull();
		expect(screen.getByRole("link", { name: "Subscriptions" })).toBeVisible();
	});

	test("a long name is cut with an ellipsis and never wraps the amount", () => {
		const answer = dashboardAnswer();
		const [first] = answer.subscriptions.upcoming;
		show(
			dashboardAnswer({
				subscriptions: {
					...answer.subscriptions,
					upcoming: [{ ...first!, name: "A".repeat(120) }],
				},
			}),
		);
		expect(screen.getByText("A".repeat(120))).toHaveClass("truncate");
	});
});

test("its amounts are in the user's number format", () => {
	render(
		<UpcomingWidget
			data={dashboardAnswer()}
			locale={{ ...IN, numberLocale: "de-DE" }}
		/>,
	);
	expect(screen.getAllByRole("listitem")[2]).toHaveTextContent(/18\.000,00\s₹/);
});

test("with no renewals the line starts at the left", () => {
	const answer = dashboardAnswer();
	show(
		dashboardAnswer({
			subscriptions: { ...answer.subscriptions, upcoming: [] },
		}),
	);
	expect(
		screen.getByText(DASHBOARD_MESSAGES.noRenewals).parentElement,
	).toHaveClass("items-start", "text-left");
});
