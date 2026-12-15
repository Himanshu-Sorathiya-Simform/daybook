import { type ReactNode } from "react";
import { beforeEach, vi } from "vitest";

import { EntryDialogContext } from "@/features/transactions/hooks/useEntryDialog";
import type { EntryDialogApi } from "@/features/transactions/hooks/useEntryDialog";
import type { PageLocale } from "@/lib/profile";

/** The golden profile on the golden clock's day (TST-3). */
export const IN: PageLocale = {
	today: "2026-11-02",
	currency: "INR",
	numberLocale: "hi-IN-u-nu-latn",
	dateLocale: "en-IN",
	timezone: "Asia/Kolkata",
};

/** jsdom lays nothing out; months sit in four columns so React Aria's grid finds them. Call it
 * once at the top of a file that opens the month menu. */
export function monthGridRects() {
	beforeEach(() => {
		vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
			function (this: HTMLElement) {
				const key = this.getAttribute("data-key") ?? "";
				const index =
					/^\d{4}-\d{2}$/.test(key) ? Number(key.slice(5)) - 1 : 0;
				const left = (index % 4) * 80;
				const top = Math.floor(index / 4) * 50;
				return {
					x: left,
					y: top,
					left,
					top,
					width: 80,
					height: 50,
					right: left + 80,
					bottom: top + 50,
					toJSON: () => ({}),
				} as DOMRect;
			},
		);
	});
}

/** The entry dialog's API with every call a spy, for what opens it. */
export function entryApi(): EntryDialogApi {
	return {
		openNew: vi.fn(),
		openEdit: vi.fn(),
		openDuplicate: vi.fn(),
		answerCreates: vi.fn(() => () => {}),
		answerGone: vi.fn(() => () => {}),
	};
}

/** Gives a page the app's one entry dialog, as the logged-in layout does. */
export function WithEntryDialog({
	api,
	children,
}: Readonly<{ api: EntryDialogApi; children: ReactNode }>) {
	return <EntryDialogContext value={api}>{children}</EntryDialogContext>;
}

/** What the widgets need of Next's router, with spies. */
export { InRouter, routerFake } from "@/components/app/__tests__/router";
