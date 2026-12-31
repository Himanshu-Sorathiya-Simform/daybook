import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/components/charts/Chart", () => import("./chartStub"));

import { type WidgetId, WIDGETS } from "@/lib/dashboard/widgets";
import { dashboardAnswer, goldenRecent } from "../../lib/__tests__/fixtures";
import { DashboardWidget } from "../DashboardWidget";
import { InRouter, IN, routerFake } from "./helpers";

const TITLES = Object.fromEntries(
	WIDGETS.map((widget) => [widget.id, widget.title]),
) as Record<WidgetId, string>;
const DATA_IDS = WIDGETS.map((widget) => widget.id).filter(
	(id): id is Exclude<WidgetId, "heatmap"> => id !== "heatmap",
);

function show(
	id: WidgetId,
	{
		data = dashboardAnswer({ recent: goldenRecent() }),
		failure = null,
	}: {
		data?: ReturnType<typeof dashboardAnswer> | null;
		failure?: "error" | "offline" | null;
	} = {},
) {
	const onRetry = vi.fn();
	const view = render(
		<InRouter
			pathname="/dashboard"
			router={routerFake()}
		>
			<DashboardWidget
				id={id}
				data={data ?? undefined}
				failure={failure}
				onRetry={onRetry}
				locale={IN}
			/>
		</InRouter>,
	);
	return { onRetry, ...view, user: userEvent.setup() };
}

describe("a widget with its month's figures (AC-F08-31)", () => {
	test.each([
		["recent", "Sat, 31 Oct"],
		["budgets", "Total budgeted"],
		["categories", "Total"],
		["goals", "Vacation"],
		["upcoming", "Netflix"],
		["investments", "No investments yet."],
	] as const)("%s shows its own figures under its title", (id, text) => {
		show(id);
		const section = screen.getByRole("region", { name: TITLES[id] });
		expect(within(section).getByText(text)).toBeVisible();
	});

	test("Income vs expenses draws its chart", () => {
		show("incomeExpenses");
		expect(screen.getByTestId("chart")).toBeVisible();
	});

	test("the heat map is the locked card", () => {
		show("heatmap");
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
	});
});

describe("a widget while its month loads (section 6, AC-F08-34)", () => {
	test.each(DATA_IDS)("%s shows its skeleton, titled, with no figures", (id) => {
		show(id, { data: null });
		const section = screen.getByRole("region", { name: TITLES[id] });
		expect(
			within(section).getByRole("status", { name: "Loading the Dashboard" }),
		).toHaveAttribute("aria-busy", "true");
	});

	test("the heat map card stays through it", () => {
		show("heatmap", { data: null });
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
		expect(screen.queryByRole("status")).toBeNull();
	});
});

describe("a widget when the dashboard read failed (BR-F08-33, D-644, AC-F08-22)", () => {
	test.each(DATA_IDS)(
		"%s shows This could not be loaded. with Retry, under its title",
		(id) => {
			show(id, { data: null, failure: "error" });
			const section = screen.getByRole("region", { name: TITLES[id] });
			expect(
				within(section).getByText("This could not be loaded."),
			).toBeVisible();
			expect(
				within(section).getByRole("button", { name: "Retry" }),
			).toBeVisible();
		},
	);

	test("Retry asks for the read again, once", async () => {
		const { onRetry, user } = show("budgets", { data: null, failure: "error" });
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(onRetry).toHaveBeenCalledOnce();
	});

	test("a failure wins over figures that are still there", () => {
		show("recent", { failure: "error" });
		expect(screen.getByText("This could not be loaded.")).toBeVisible();
		expect(screen.queryByText("Sat, 31 Oct")).toBeNull();
	});

	test("the heat map card stays, with no Retry", () => {
		show("heatmap", { data: null, failure: "error" });
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
		expect(screen.queryByText("This could not be loaded.")).toBeNull();
		expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
	});
});

describe("a widget with no connection and nothing saved (D-656, AC-F08-34)", () => {
	test.each(DATA_IDS)("%s says it is offline and why, under its title", (id) => {
		show(id, { data: null, failure: "offline" });
		const section = screen.getByRole("region", { name: TITLES[id] });
		expect(within(section).getByText("You're offline.")).toBeVisible();
		expect(
			within(section).getByText(
				"This month isn't saved on this device. It loads when you're back online.",
			),
		).toBeVisible();
	});

	test("offers no Retry, since pressing it would change nothing", () => {
		show("budgets", { data: null, failure: "offline" });
		expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
		expect(screen.queryByText("This could not be loaded.")).toBeNull();
	});

	test("the heat map card stays, offline form and all", () => {
		show("heatmap", { data: null, failure: "offline" });
		expect(screen.getByText("Part of Daybook Premium")).toBeVisible();
	});
});

describe("a widget that fails while drawing (BR-F08-33, D-644, AC-F08-22)", () => {
	/** Golden's recent rows with one that cannot be drawn: Recent Transactions throws. */
	const broken = () => {
		const answer = dashboardAnswer({ recent: goldenRecent() });
		return {
			...answer,
			recent: {
				...answer.recent,
				items: [
					{ ...answer.recent.items[0]!, occurredAt: "not a time" },
					...answer.recent.items.slice(1),
				],
			},
		};
	};

	test("shows This could not be loaded. with Retry in its own section, under its title", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		show("recent", { data: broken() });
		const section = screen.getByRole("region", { name: "Recent Transactions" });
		expect(within(section).getByText("This could not be loaded.")).toBeVisible();
		expect(within(section).getByRole("button", { name: "Retry" })).toBeVisible();
	});

	test("Retry draws it again, and it fails again while the data is still bad", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { user } = show("recent", { data: broken() });
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(screen.getByText("This could not be loaded.")).toBeVisible();
	});

	test("a new answer draws it again, and it shows its figures", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const view = (data: ReturnType<typeof dashboardAnswer>) => (
			<InRouter
				pathname="/dashboard"
				router={routerFake()}
			>
				<DashboardWidget
					id="recent"
					data={data}
					failure={null}
					onRetry={() => {}}
					locale={IN}
				/>
			</InRouter>
		);
		const { rerender } = render(view(broken()));
		expect(screen.getByText("This could not be loaded.")).toBeVisible();
		rerender(view(dashboardAnswer({ recent: goldenRecent() })));
		expect(screen.getByText("Sat, 31 Oct")).toBeVisible();
	});

	test("the other widgets are untouched", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		render(
			<InRouter
				pathname="/dashboard"
				router={routerFake()}
			>
				<DashboardWidget
					id="recent"
					data={broken()}
					failure={null}
					onRetry={() => {}}
					locale={IN}
				/>
				<DashboardWidget
					id="budgets"
					data={broken()}
					failure={null}
					onRetry={() => {}}
					locale={IN}
				/>
			</InRouter>,
		);
		expect(
			within(screen.getByRole("region", { name: "Budgets" })).getByText(
				"Total budgeted",
			),
		).toBeVisible();
	});
});

test("Retry on a widget that could not be drawn draws it again", async () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	let broken = true;
	const data = dashboardAnswer();
	Object.defineProperty(data, "recent", {
		get: () => {
			if (broken) throw new Error("cannot be drawn");
			return goldenRecent();
		},
	});
	const { user } = show("recent", { data });
	expect(screen.getByText("This could not be loaded.")).toBeVisible();
	broken = false;
	await user.click(screen.getByRole("button", { name: "Retry" }));
	expect(screen.getByText("Sat, 31 Oct")).toBeVisible();
	expect(screen.queryByText("This could not be loaded.")).toBeNull();
	vi.restoreAllMocks();
});
