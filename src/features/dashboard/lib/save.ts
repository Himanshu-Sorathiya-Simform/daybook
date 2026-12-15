import { apiFetch } from "@/lib/api/client";
import type { LayoutWriteAnswer } from "@/lib/dashboard/answers";
import { MAX_VIEWS_PER_REQUEST, VIEW_FORMAT_VERSION } from "@/lib/dashboard/views";
import { LAYOUT_PATH } from "./paths";
import { type ScreenView, writeOf } from "./viewState";

/** A change is sent this long after the last one (BR-F08-22, D-641). */
export const SAVE_WAIT_MS = 1000;

/** The views as `PUT /api/layout`'s requests, at most 10 each, in the order given (BR-F08-22). */
export function inRequests(views: readonly ScreenView[]): ScreenView[][] {
	const requests: ScreenView[][] = [];
	for (let at = 0; at < views.length; at += MAX_VIEWS_PER_REQUEST) {
		requests.push(views.slice(at, at + MAX_VIEWS_PER_REQUEST));
	}
	return requests;
}

/**
 * `PUT /api/layout` with the given views (BR-F08-23): the server keeps each one only if it is
 * newer than the one it holds, and answers what it did for each. Every call is its own send, so
 * it has its own `Idempotency-Key`. `keepalive` lets one sent while the page is being left finish
 * after the page is gone.
 */
export function putViews(
	views: readonly ScreenView[],
	{ keepalive = false }: { keepalive?: boolean } = {},
) {
	return apiFetch<LayoutWriteAnswer>(LAYOUT_PATH, {
		method: "PUT",
		body: { formatVersion: VIEW_FORMAT_VERSION, views: views.map(writeOf) },
		keepalive,
	});
}
