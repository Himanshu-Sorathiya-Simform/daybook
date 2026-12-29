import type { ApiRequestError } from "./client";

/** What every feature reads the same way in a refused write. What a refusal then shows is each
 * feature's own. */

/** The app already answers a 401 with the banner and `profile_required` with onboarding
 * (STATE-4), so the page that asked shows nothing. */
export function isHandled(error: ApiRequestError): boolean {
	return error.status === 401 || error.code === "profile_required";
}

/** A refusal's own words: its first field message, else its message. A 5xx, or an answer
 * without a code or words, has none worth showing. */
export function reasonOf(error: ApiRequestError, status: number): string | null {
	if (status >= 500 || error.code === null) return null;
	const reason = Object.values(error.fields)[0] ?? error.message;
	return reason === "" ? null : reason;
}
