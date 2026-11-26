import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/app/PlaceholderPage";

export const metadata: Metadata = { title: "Billing" };

/** `/settings/billing` until F12 builds it (D-652): the Premium locked card's Upgrade and
 * Compare plans open it, as D-504 and D-514 do for any page that is not built. */
export default function BillingPage() {
	return <PlaceholderPage name="Billing" />;
}
