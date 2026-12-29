import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { GoalsPage } from "@/features/goals/components/GoalsPage";
import { GOAL_VIEWS, VIEW_COOKIE } from "@/features/goals/lib/view";
import { goalKeys } from "@/lib/api/goals";
import { createQueryClient } from "@/lib/api/query-client";
import { choiceOf, isWideValue, WIDE_COOKIE } from "@/lib/device-cookies";
import { profileBlock } from "@/lib/profile";
import { requireProfile } from "@/server/dal/context";
import { listGoals } from "@/server/dal/goals/read";
import { readAsUser } from "@/server/dal/read";

export const metadata: Metadata = { title: "Goals" };

/**
 * `/goals` (F06 section 6, BR-F06-22): rendered on the server with the list prefetched through
 * the same function as `GET /api/goals`, then hydrated, so the browser asks for none of it
 * again (STATE-5). The view this device remembers and its last window class come from cookies,
 * so the first draw is the right one (D-629). A user with no profile goes to onboarding.
 */
export default async function Page() {
	const queryClient = createQueryClient();
	const prefetched = await readAsUser(async (ctx, tx) => {
		if (!ctx.profile) return null;
		const profiled = requireProfile(ctx);
		queryClient.setQueryData(goalKeys.list(), await listGoals(tx, profiled));
		return { profile: profileBlock(profiled.profile), today: profiled.today };
	});
	if (!prefetched) redirect("/onboarding");

	const { profile, today } = prefetched;
	const jar = await cookies();
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<GoalsPage
				initialView={choiceOf(
					jar.get(VIEW_COOKIE)?.value,
					GOAL_VIEWS,
					"list",
				)}
				initialWide={isWideValue(jar.get(WIDE_COOKIE)?.value)}
				firstDayOfWeek={profile.weekStart}
				locale={{
					today,
					currency: profile.currency,
					numberLocale: profile.numberLocale,
					dateLocale: profile.dateLocale,
					timezone: profile.timezone,
				}}
			/>
		</HydrationBoundary>
	);
}
