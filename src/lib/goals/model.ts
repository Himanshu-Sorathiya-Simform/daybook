import type { Month } from "@/lib/budgets/months";

/** What a Goal is (F06 section 3), shared by the server and the browser. The lists mirror the
 * checks of `app.goals`; a test compares them with the migration. */

export const GOAL_STATES = ["active", "completed", "archived"] as const;
export type GoalState = (typeof GOAL_STATES)[number];
/** Completed or archived: what a Goal ends as. */
export type EndedState = Exclude<GoalState, "active">;

/** The fixed icons, by lucide name (BR-F06-04, D-262). The first is the default. */
export const GOAL_ICONS = [
	"piggy-bank",
	"shield",
	"plane",
	"house",
	"car",
	"bike",
	"graduation-cap",
	"laptop",
	"smartphone",
	"camera",
	"gift",
	"heart",
	"baby",
] as const;
export type GoalIcon = (typeof GOAL_ICONS)[number];

/** The fixed colors, by design token (BR-F06-04). The first is the default. */
export const GOAL_COLORS = [
	"blue",
	"teal",
	"green",
	"lime",
	"amber",
	"orange",
	"pink",
	"purple",
] as const;
export type GoalColor = (typeof GOAL_COLORS)[number];

/** How far ahead a target date may lie, in months (BR-F06-05, D-691). */
export const TARGET_MONTHS_AHEAD = 360;

/** The furthest month a pace may lead to, in months from now (BR-F06-33). */
export const PROJECTION_MONTHS = 600;

/** How many full months a pace and the summary's averages cover at most (BR-F06-33, D-683). */
export const AVERAGE_MONTHS = 3;

/** The most Goals one share out may add to, and rows one Undo may name (BR-F06-26, BR-F06-32). */
export const MAX_ITEMS = 50;

/** A Goal's stored fields. Instants are UTC with milliseconds, as `Date.toISOString()` writes
 * them, so they compare as text. */
export type GoalRecord = {
	id: string;
	name: string;
	targetMinor: number;
	targetDate: string | null;
	icon: GoalIcon;
	color: GoalColor;
	state: GoalState;
	completedAt: string | null;
	/** What it held when it was completed (D-680). */
	completedMinor: number | null;
	archivedAt: string | null;
	/** Picked to stay editable after a lapse (BR-F06-13). */
	keepEditable: boolean;
	demo: boolean;
	version: number;
	createdAt: string;
	updatedAt: string;
};

/** Which case of BR-F06-16 the required monthly amount is in. */
export type RequiredStatus =
	"none" | "monthly" | "dueThisMonth" | "passed" | "reached";

/** How a Goal is going (BR-F06-34). */
export type PaceStatus =
	| "reached"
	| "passed"
	| "due"
	| "onTime"
	| "early"
	| "onPace"
	| "behind"
	| "noDate"
	| "idle";

/** What is derived from a Goal and its Transactions (F06 section 3), its lock aside. */
export type GoalFigures = {
	progressMinor: number;
	percentTenths: number;
	remainingMinor: number;
	requiredMonthlyMinor: number | null;
	requiredStatus: RequiredStatus;
	paceMinor: number | null;
	projectedMonth: Month | null;
	/** This month's share. */
	startNowMinor: number | null;
	paceStatus: PaceStatus | null;
	/** Contributions less withdrawals dated this month. */
	addedThisMonthMinor: number;
};
