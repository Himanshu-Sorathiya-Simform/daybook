// @vitest-environment node
import { describe, expect, test } from "vitest";
import { readCapabilities, type RequestContext } from "../context";
import { NO_PLAN, readMe } from "../me";

const NOW = new Date("2026-11-02T06:30:00.000Z");

const USER_ID = "0192f0c4-0000-7000-8000-000000000001";

const base: RequestContext = {
	requestId: "0192f0c4-0000-7000-8000-00000000000a",
	user: {
		id: USER_ID,
		email: "golden@daybook.test",
		name: "Golden",
	},
	profile: null,
	now: NOW,
	today: null,
	capabilities: readCapabilities(USER_ID, {}),
	pricesUpdated: false,
};

const golden: RequestContext = {
	...base,
	profile: {
		country: "IN",
		currency: "INR",
		timezone: "Asia/Kolkata",
		weekStart: "monday",
		lastCatchUpOn: "2026-11-02",
	},
	today: "2026-11-02",
};

const UNLOCKED = { lockedCount: 0, needsChoice: false };
const env = { BUILD_ID: "2026-11-01.3" };

/** The golden context with some flags switched off or on (`FLAG_*`). */
const switched = (switches: Parameters<typeof readCapabilities>[1]) => ({
	...golden,
	capabilities: readCapabilities(USER_ID, switches),
});

describe("readMe (BR-F02-25, BR-P4-11)", () => {
	test("before onboarding, profile and goals are null", () => {
		const me = readMe(base, env, null);
		expect(me.profile).toBeNull();
		expect(me.goals).toBeNull();
	});

	test("after onboarding, the profile block leaves out lastCatchUpOn", () => {
		expect(readMe(golden, env, UNLOCKED).profile).toEqual({
			country: "IN",
			currency: "INR",
			timezone: "Asia/Kolkata",
			weekStart: "monday",
			numberLocale: "hi-IN-u-nu-latn",
			dateLocale: "en-IN",
		});
	});

	test("goals is the lock it is given, as it is", () => {
		const locks = { lockedCount: 2, needsChoice: true };
		expect(readMe(golden, env, locks).goals).toEqual(locks);
		expect(readMe(golden, env, UNLOCKED).goals).toEqual(UNLOCKED);
	});

	test("the plan is F12's no-plan block, with or without a profile (D-505)", () => {
		expect(readMe(base, env, null).plan).toBe(NO_PLAN);
		expect(readMe(golden, env, UNLOCKED).plan).toBe(NO_PLAN);
	});

	test("no plan is not Premium, has no billing and nothing ahead of it", () => {
		expect(NO_PLAN).toEqual({
			premium: false,
			status: "none",
			source: null,
			hasBillingAccount: false,
			interval: null,
			price: null,
			currentPeriodEnd: null,
			endsAt: null,
			scheduledInterval: null,
			scheduledAt: null,
			endedAt: null,
			lapseSeenAt: null,
			duplicate: false,
		});
	});

	test("copies only id, email and name from the user", () => {
		const extra = {
			...golden,
			user: { ...golden.user, password: "never" } as RequestContext["user"],
		};
		expect(readMe(extra, env, UNLOCKED).user).toEqual({
			id: golden.user.id,
			email: "golden@daybook.test",
			name: "Golden",
		});
	});

	test("resolvedAt is the request clock in ISO 8601 UTC, and buildId the server's", () => {
		const me = readMe(golden, env, UNLOCKED);
		expect(me.resolvedAt).toBe("2026-11-02T06:30:00.000Z");
		expect(me.buildId).toBe("2026-11-01.3");
	});

	test("a kill switch shows as feature_off", () => {
		const me = readMe(switched({ "offline.writes": "off" }), env, UNLOCKED);
		expect(me.capabilities["offline.writes"]).toEqual({
			allowed: false,
			reason: "feature_off",
		});
		expect(me.capabilities["sync.background"]).toEqual({
			allowed: true,
			reason: "ok",
		});
	});

	// AC-P4-07
	test("a hidden flag's kill switch never reaches the answer", () => {
		const me = readMe(
			switched({ "insights.detector.outlier": "off" }),
			env,
			UNLOCKED,
		);
		expect(Object.keys(me.capabilities)).not.toContain(
			"insights.detector.outlier",
		);
	});

	test("no entitlements are read yet, so premium codes are refused and the limit is Free (D-505)", () => {
		const { capabilities } = readMe(golden, env, UNLOCKED);
		expect(capabilities["analytics.heatmap.view"]?.reason).toBe(
			"premium_required",
		);
		expect(capabilities["goals.active.max"]?.limit).toBe(3);
	});
});
