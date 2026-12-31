import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { testClient } from "@/hooks/__tests__/helpers";
import { GOLDEN_FORMATS } from "@/lib/goals/__tests__/fixtures";
import type { GoalFormats } from "@/lib/goals/labels";

/** Draws one part of the page inside the app. `again` draws it with other props. */
export function draw(ui: ReactElement) {
	const queryClient = testClient();
	const inApp = (part: ReactElement) => (
		<AppProviders
			navigate={vi.fn()}
			queryClient={queryClient}
		>
			{part}
		</AppProviders>
	);
	const view = render(inApp(ui));
	return {
		...view,
		again: (part: ReactElement) => view.rerender(inApp(part)),
		user: userEvent.setup(),
	};
}

/** A profile whose numbers are written 1.234,56. */
export const GERMAN_NUMBERS: GoalFormats = {
	...GOLDEN_FORMATS,
	numberLocale: "de-DE",
};

/** A Goal's mark, by its size: the box around its icon. */
export const markOf = (area: Element, box: "size-7" | "size-10" | "size-12") =>
	area.querySelector<HTMLElement>(`.${box}`);
