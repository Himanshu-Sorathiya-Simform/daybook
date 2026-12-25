/** Where the Premium locked card's two links go (BR-F08-34, D-652): the Billing page, which is
 * a placeholder until F12 builds it. `from` is the capability that asked, so F12 can tell which
 * card the user came from (P4). */
export const billingHref = (from: string) =>
	`/settings/billing?from=${encodeURIComponent(from)}`;

/** Compare plans: the plan table on the Billing page. */
export const BILLING_COMPARE = "/settings/billing#compare";
