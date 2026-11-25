import { Skeleton } from "@/components/feedback/Skeleton";
import { Section } from "@/components/surfaces/Section";
import { PAGE_TEXT } from "../lib/messages";

/**
 * The page while a month's figures load (section 6): a skeleton of the month summary, sized
 * like the real one so nothing shifts when the figures arrive.
 */
export function DashboardSkeleton() {
	return (
		<div
			role="status"
			aria-busy="true"
			aria-label={PAGE_TEXT.loading}
			className="flex flex-col gap-4"
		>
			<Section className="grid gap-x-12 gap-y-7 px-6 py-5.5 max-md:p-4.5 md:grid-cols-2">
				<div className="flex flex-col gap-3">
					<Skeleton className="h-3.5 w-40" />
					<Skeleton className="h-15 w-65" />
					<Skeleton className="h-3.5 w-60" />
					<Skeleton className="mt-4 h-25 w-full" />
				</div>
				<div className="flex flex-col gap-6.5">
					<div className="grid grid-cols-3 gap-5">
						<Skeleton className="h-12 w-full" />
						<Skeleton className="h-12 w-full" />
						<Skeleton className="h-12 w-full" />
					</div>
					<Skeleton className="h-14 w-full" />
					<Skeleton className="h-4 w-60" />
				</div>
			</Section>
		</div>
	);
}
