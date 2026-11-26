import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { DashboardPage } from "@/features/dashboard/components/DashboardPage";
import { dashboardKeys } from "@/features/dashboard/lib/keys";
import { readDashboardMonth } from "@/features/dashboard/lib/url";
import { createQueryClient } from "@/lib/api/query-client";
import { monthOf } from "@/lib/budgets/months";
import { isWideValue, WIDE_COOKIE } from "@/lib/device-cookies";
import { profileBlock } from "@/lib/profile";
import { toSearchParams } from "@/lib/search-params";
import { requireProfile } from "@/server/dal/context";
import { dashboardData } from "@/server/dal/dashboard/read";
import { readAsUser } from "@/server/dal/read";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * `/dashboard?month=YYYY-MM` (F08 section 6, BR-F08-01, BR-F08-05): rendered on the server with
 * the month's figures prefetched through the same function as `GET /api/dashboard`, then
 * hydrated, so the browser asks for none of it again (STATE-5). A `month` that is invalid shows
 * the current month here as in the browser, which then removes it from the URL with the notice
 * (FIL-5). A user with no profile goes to onboarding. The device's last window class comes from
 * its cookie, so the widget grid is drawn wide or narrow from the first paint (D-629).
 */
export default async function Page({ searchParams }: PageProps<"/dashboard">) {
	const query = toSearchParams(await searchParams);
	const queryClient = createQueryClient();
	const prefetched = await readAsUser(async (ctx, tx) => {
		if (!ctx.profile) return null;
		const profiled = requireProfile(ctx);
		const { month } = readDashboardMonth(query, monthOf(profiled.today));
		queryClient.setQueryData(
			dashboardKeys.month(month),
			await dashboardData(tx, profiled, month),
		);
		return { profile: profileBlock(profiled.profile), today: profiled.today };
	});
	if (!prefetched) redirect("/onboarding");

	const { profile, today } = prefetched;
	const jar = await cookies();
	return (
		<HydrationBoundary state={dehydrate(queryClient)}>
			<DashboardPage
				initialWide={isWideValue(jar.get(WIDE_COOKIE)?.value)}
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
