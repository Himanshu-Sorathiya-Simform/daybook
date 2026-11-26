"use client";

import { useRouter } from "next/navigation";

import { SampleHeatmap } from "@/components/surfaces/SampleHeatmap";
import { LockedCard } from "@/components/surfaces/LockedCard";
import { useOnline } from "@/hooks/useOnline";
import { BILLING_COMPARE, billingHref } from "../lib/billing";
import { WIDGET_TEXT } from "../lib/messages";

/**
 * Calendar heat map (BR-F08-34, D-634, D-642): P4's locked card, with its sample picture, for
 * every user until F09 builds the heat map and F12 the plans, and no request for the map is
 * sent. Upgrade opens Billing with where it came from, Compare plans its plan table (D-652);
 * offline the card's button says "Connect to upgrade". The card is the whole widget, so it has
 * no frame of its own.
 */
export function HeatmapWidget() {
	const router = useRouter();
	const online = useOnline();
	return (
		<LockedCard
			className="h-full overflow-hidden"
			offline={!online}
			feature={WIDGET_TEXT.heatmapFeature}
			sample={<SampleHeatmap />}
			onUpgrade={() => router.push(billingHref(WIDGET_TEXT.heatmapFrom))}
			compareHref={BILLING_COMPARE}
		/>
	);
}
