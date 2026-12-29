import "server-only";
import { type ProfileBlock, profileBlock } from "@/lib/profile";
import {
	type ClientCapabilities,
	clientCapabilities,
} from "../capabilities/resolve";
import type { ServerEnv } from "../env";
import type { RequestContext } from "./context";
import type { GoalLocks } from "./goals/read";

/** F12's plan block for a user with no plan record (F12 section 11), which every user has
 * until F12 writes plan records (M4, D-505). */
export const NO_PLAN = {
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
} as const;

/** The `/api/me` answer (BR-F02-25, BR-P4-11, D-506). */
export type Me = {
	user: RequestContext["user"];
	/** `null` before onboarding. */
	profile: ProfileBlock | null;
	plan: typeof NO_PLAN;
	/** Which Goals a lapse locked (BR-F06-15); `null` before onboarding. */
	goals: GoalLocks | null;
	/** The client-visible codes only (AC-P4-07). */
	capabilities: ClientCapabilities;
	/** The request clock, ISO 8601 UTC. */
	resolvedAt: string;
	buildId: string;
};

/** Builds `/api/me` for the request's user from its context, which already holds the
 * profile and the capabilities, and from its Goals lock (`goalLocks`). */
export function readMe(
	ctx: RequestContext,
	env: Pick<ServerEnv, "BUILD_ID">,
	goals: GoalLocks | null,
): Me {
	const { id, email, name } = ctx.user;
	return {
		user: { id, email, name },
		profile: ctx.profile ? profileBlock(ctx.profile) : null,
		plan: NO_PLAN,
		goals,
		capabilities: clientCapabilities(ctx.capabilities),
		resolvedAt: ctx.now.toISOString(),
		buildId: env.BUILD_ID,
	};
}
