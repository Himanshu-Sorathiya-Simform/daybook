import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { testClient } from "@/hooks/__tests__/helpers";
import { goalItem, GOLDEN_GOAL_LIST } from "@/lib/goals/__tests__/fixtures";
import type { GoalItem, GoalList, GoalSummary } from "@/lib/goals/answers";

/** What the tests of the three money dialogs share. */

export const VACATION = goalItem("vacation");
export const FUND = goalItem("emergencyFund");
export const CAR = goalItem("vacation", {
	record: { id: "0199a000-0000-7000-8001-0000000000c0", name: "Car" },
});

/** The golden moment of the profile's day: 12:00:42 on 2 November. Call it in a `beforeEach`. */
export const freezeNow = (at = "2026-11-02T06:30:42.500Z") =>
	vi.useFakeTimers({ toFake: ["Date"], now: new Date(at) });

export const listOf = (
	items: GoalItem[] = GOLDEN_GOAL_LIST.items,
	summary: Partial<GoalSummary> = {},
): GoalList => ({
	...GOLDEN_GOAL_LIST,
	items,
	summary: { ...GOLDEN_GOAL_LIST.summary, ...summary },
});

/** Renders a dialog in the app. `refresh` hands it a newer list, as a refetch does. */
export function showDialog(
	draw: (
		list: GoalList,
		on: { onClose: () => void; onSaved: () => void },
	) => ReactNode,
	list: GoalList,
) {
	const onClose = vi.fn();
	const onSaved = vi.fn();
	const queryClient = testClient();
	const ui = (now: GoalList) => (
		<AppProviders
			navigate={vi.fn()}
			queryClient={queryClient}
		>
			{draw(now, { onClose, onSaved })}
		</AppProviders>
	);
	const view = render(ui(list));
	return {
		onClose,
		onSaved,
		queryClient,
		refresh: (now: GoalList) => view.rerender(ui(now)),
		user: userEvent.setup(),
	};
}
export type User = ReturnType<typeof userEvent.setup>;

export const box = (name: string | RegExp) => screen.getByRole("textbox", { name });
export const fill = async (user: User, name: string | RegExp, text: string) => {
	await user.clear(box(name));
	if (text !== "") await user.type(box(name), text);
};
export const button = (name: string | RegExp) =>
	screen.getByRole("button", { name });
/** The dialog's button that saves: the last one of its footer. */
export const saveButton = () =>
	within(screen.getByRole("dialog"))
		.getAllByRole("button")
		.at(-1) as HTMLButtonElement;
/** Enter in a box: user-event does not play it out for a button outside the form. */
export const pressEnter = () => fireEvent.submit(screen.getByRole("form"));

/** "What changes" as lines of text, or `null` while it does not show. */
export const changes = () => {
	const region = screen.queryByRole("region", { name: "What changes" });
	return (
		region
		&& [...region.querySelectorAll("dl > div")].map((row) => {
			const [label, figures] = row.children;
			return `${label?.textContent}: ${figures?.textContent}`;
		})
	);
};
/** The same, as a screen reader gets it: the arrow is hidden and "becomes" is read. */
export const line = (label: string, before: string, after: string) =>
	`${label}: ${before} →  becomes ${after}`;

export function goOffline() {
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
	onlineManager.setOnline(false);
	act(() => {
		window.dispatchEvent(new Event("offline"));
	});
}
