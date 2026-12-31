"use client";

import { usePathname, useRouter } from "next/navigation";

import { Banner } from "@/components/feedback/Banner";
import { useMe } from "@/hooks/useMe";
import { lapseText } from "@/lib/goals/messages";
import { CHOOSE_GOALS_PATH } from "@/lib/open-param";

export type LapseBannerProps = { className?: string };

/** The lapse banner (BR-F06-15, D-703) at the top of every page but `/goals`, which has its own:
 * Premium ended with more active Goals than Free keeps editable, and no choice was made since.
 * Choose opens the dialog on `/goals`. */
export function LapseBanner({ className }: Readonly<LapseBannerProps>) {
	const pathname = usePathname();
	const router = useRouter();
	const { data: me } = useMe();
	const limit = me?.capabilities["goals.active.max"]?.limit ?? null;
	if (!me?.goals?.needsChoice || limit === null || pathname === "/goals")
		return null;
	return (
		<Banner
			{...(className ? { className } : {})}
			action="Choose"
			onAction={() => router.push(CHOOSE_GOALS_PATH)}
		>
			{lapseText(me.goals.lockedCount, limit)}
		</Banner>
	);
}
