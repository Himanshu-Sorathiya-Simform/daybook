import { describe, expect, test } from "vitest";

import { ApiRequestError } from "../client";
import { isHandled, reasonOf } from "../refusals";

const refusal = (
	status: number | null,
	code: string | null,
	extra: { message?: string; fields?: Record<string, string> } = {},
) => new ApiRequestError("http", { status, code, ...extra });

describe("isHandled (STATE-4)", () => {
	test.each([
		["a 401 with a code", refusal(401, "unauthenticated"), true],
		["a 401 without an envelope", refusal(401, null), true],
		["profile_required", refusal(403, "profile_required"), true],
		["another 403", refusal(403, "premium_required"), false],
		["a 404", refusal(404, "not_found"), false],
		["a 409", refusal(409, "version_conflict"), false],
		["a 422", refusal(422, "validation_failed"), false],
		["a 500", refusal(500, "internal_error"), false],
		["no answer at all", new ApiRequestError("network"), false],
		["no answer in time", new ApiRequestError("timeout"), false],
	])("%s: %s", (_name, error, expected) => {
		expect(isHandled(error)).toBe(expected);
	});
});

describe("reasonOf", () => {
	const reason = (error: ApiRequestError) => reasonOf(error, error.status!);

	test("is the message of a refusal without field messages", () => {
		expect(reason(refusal(429, "rate_limited", { message: "Slow down." }))).toBe(
			"Slow down.",
		);
	});

	test("is the first field message when there are some", () => {
		expect(
			reason(
				refusal(422, "validation_failed", {
					message: "Check the fields.",
					fields: {
						name: "Enter a name.",
						targetMinor: "Enter a target.",
					},
				}),
			),
		).toBe("Enter a name.");
	});

	test.each([500, 502, 503, 599])("a %i has none worth showing", (status) => {
		expect(
			reason(refusal(status, "internal_error", { message: "Stack trace" })),
		).toBeNull();
	});

	test("a 499 still has one", () => {
		expect(reason(refusal(499, "x", { message: "Words" }))).toBe("Words");
	});

	test("an answer without a code, such as a proxy's page, has none", () => {
		expect(reason(refusal(413, null, { message: "Too large" }))).toBeNull();
	});

	test("empty words are none, in the message or the first field", () => {
		expect(reason(refusal(422, "x", { message: "" }))).toBeNull();
		expect(
			reason(refusal(422, "x", { message: "Words", fields: { name: "" } })),
		).toBeNull();
	});
});
