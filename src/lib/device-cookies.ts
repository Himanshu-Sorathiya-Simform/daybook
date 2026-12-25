import { isUuid } from "@/lib/ids";

/** One year, the life of the device cookies below (D-629). */
export const DEVICE_COOKIE_MAX_AGE = 31_536_000;

/** The cookie that keeps the last window class of this device, `wide` from 768 px and `narrow`
 * below (D-512, D-629). The server reads it, so a page that draws one thing wide and another
 * narrow is drawn the way the device last showed it. */
export const WIDE_COOKIE = "daybook_wide";

/** The cookie that keeps the Dashboard view this device last showed: a view id, or `overview`
 * (BR-F08-27, D-637). The browser writes it whenever the choice is known and the server reads it,
 * so the first paint is the right view. */
export const DASHBOARD_VIEW_COOKIE = "daybook_view_dashboard";

/** What the server hands the Dashboard page of its view cookie (BR-F08-27): `overview` or a UUID,
 * the two values the browser writes. Anything else, which a hand-edited or foreign cookie can be,
 * is none, so the page shows Overview and a value of any size never reaches the page. */
export const dashboardViewOf = (value: string | undefined): string | null =>
	value === "overview" || isUuid(value) ? value : null;

/** The cookie's value for a window class. */
export const wideValue = (wide: boolean): "wide" | "narrow" =>
	wide ? "wide" : "narrow";

/** Whether a cookie value says the window was wide; anything else, or none, is narrow. */
export const isWideValue = (value: string | undefined): boolean => value === "wide";

/** The one of `allowed` that a cookie or stored value names, else `fallback`. */
export const choiceOf = <T extends string>(
	value: string | null | undefined,
	allowed: readonly T[],
	fallback: T,
): T => allowed.find((choice) => choice === value) ?? fallback;

/** Keeps a device choice in a cookie for a year, on every path, for the server to read
 * (D-513, D-629). `Secure` when the page is served over https, as the queue cookie is (P1). */
export function writeDeviceCookie(name: string, value: string): void {
	const secure = window.location.protocol === "https:" ? "; Secure" : "";
	document.cookie = `${name}=${value}; Max-Age=${DEVICE_COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
}

/** The cookie that keeps whether this device's single-key shortcuts are on (D-672). */
export const SHORTCUTS_COOKIE = "daybook_shortcuts";

/** Whether a cookie value leaves the single-key shortcuts on: only `off` turns them off. */
export const isShortcutsOn = (value: string | undefined): boolean => value !== "off";
