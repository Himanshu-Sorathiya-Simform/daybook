import "server-only";
import {
	assetPrices,
	assets,
	budgets,
	categories,
	currencies,
	dailyPassMarkers,
	dashboardViews,
	goals,
	idempotencyRecords,
	investmentTrades,
	profile,
	subscriptionSkips,
	subscriptions,
	transactionViews,
	transactions,
} from "./app";
import { account, rateLimit, session, user, verification } from "./auth";

export * from "./app";
export * from "./auth";

/** Every table, for code that walks the schema (the error mapper's field names). Listed by
 * hand rather than read from this module's exports, which some loaders do not expose; a test
 * checks it against the exports. */
export const ALL_TABLES = [
	user,
	session,
	account,
	verification,
	rateLimit,
	currencies,
	categories,
	assets,
	assetPrices,
	profile,
	idempotencyRecords,
	subscriptions,
	subscriptionSkips,
	goals,
	transactions,
	transactionViews,
	budgets,
	dashboardViews,
	investmentTrades,
	dailyPassMarkers,
] as const;
