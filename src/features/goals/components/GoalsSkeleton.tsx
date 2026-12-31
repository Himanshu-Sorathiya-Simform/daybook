import { Skeleton } from "@/components/feedback/Skeleton";
import { Section } from "@/components/surfaces/Section";
import { PAGE_TEXT } from "../lib/messages";

/** Skeleton rows while the list loads: as many as Goals a Free plan keeps active. */
const ROWS = 3;

/** The page while the list loads (F06 section 6): a skeleton summary and rows, sized like the
 * real ones so little moves when the figures arrive. */
export function GoalsSkeleton() {
	return (
		<div
			aria-busy="true"
			aria-label={PAGE_TEXT.loading}
			role="status"
			className="flex flex-col gap-4"
		>
			<Section className="flex flex-col gap-3 px-6 py-5.5 max-md:p-4.5">
				<Skeleton className="w-30" />
				<Skeleton className="h-11 w-60 max-w-full" />
				<Skeleton className="h-2.5" />
			</Section>
			<Section className="px-5 py-3 max-md:px-4">
				{Array.from({ length: ROWS }, (_, row) => (
					<div
						key={row}
						data-part="row"
						className="flex gap-3.5 py-3.5"
					>
						<Skeleton className="rounded-chip size-10 shrink-0" />
						<div className="flex flex-1 flex-col gap-2.5">
							<Skeleton className="w-2/5" />
							<Skeleton className="h-2" />
							<Skeleton className="h-2.5 w-3/5" />
						</div>
					</div>
				))}
			</Section>
		</div>
	);
}
