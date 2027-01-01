"use client";

import { CategoryBarsSkeleton } from "@/components/data/CategoryBarsSkeleton";
import { CategoryTagSkeleton } from "@/components/data/CategoryTagSkeleton";
import { TransactionRowSkeleton } from "@/components/data/TransactionRowSkeleton";
import { LineSkeleton } from "@/components/feedback/LineSkeleton";
import { Skeleton } from "@/components/feedback/Skeleton";
import type { WidgetId } from "@/lib/dashboard/widgets";
import { widgetTitle } from "@/lib/dashboard/widgets";
import { PAGE_TEXT } from "../lib/messages";
import {
	BUDGET_HEAD,
	BUDGET_LIST,
	BUDGET_NOT_BUDGETED,
	BUDGET_ROW,
	BUDGET_TOTAL,
	BUDGETS_COLUMN,
} from "./budgetsLayout";
import { GOAL_HEAD, GOAL_LINES, GOAL_LIST, GOAL_ROW } from "./goalsLayout";
import { WidgetFrame } from "./WidgetFrame";

export type WidgetSkeletonProps = { id: Exclude<WidgetId, "heatmap"> };

/** A group of rows under a day header, as the Recent Transactions widget draws them. These
 * drawing helpers are not components, so the skeleton stays one component. */
const dayRows = (rows: number) => (
	<div>
		<div className="pt-4 pb-1">
			<LineSkeleton
				size="caption"
				width="w-32"
			/>
		</div>
		{Array.from({ length: rows }, (_, index) => (
			<TransactionRowSkeleton
				key={index}
				density="compact"
			/>
		))}
	</div>
);

/** The Budgets widget's first lines, drawn from the widget's own layout classes: 4 bars, the
 * total and the Not budgeted line. */
const budgetsBody = () => (
	<div className={BUDGETS_COLUMN}>
		<ul className={BUDGET_LIST}>
			{[0, 1, 2, 3].map((index) => (
				<li key={index}>
					<div className={BUDGET_ROW}>
						<span className={BUDGET_HEAD}>
							<CategoryTagSkeleton />
							<span className="flex-1" />
							<LineSkeleton
								size="body"
								width="w-24"
							/>
						</span>
						<Skeleton className="h-2 rounded-full" />
						<LineSkeleton
							size="caption"
							width="w-56"
						/>
					</div>
				</li>
			))}
		</ul>
		<div className={BUDGET_TOTAL}>
			<div className="flex min-w-0 flex-col">
				<LineSkeleton
					size="body"
					width="w-28"
				/>
				<LineSkeleton
					size="caption"
					width="w-44"
				/>
			</div>
			<span className="flex-1" />
			<LineSkeleton
				size="body"
				width="w-28"
			/>
		</div>
		<div className={BUDGET_NOT_BUDGETED}>
			<LineSkeleton
				size="label"
				width="w-72"
			/>
			<span className="flex-1" />
			<LineSkeleton
				size="label"
				width="w-24"
			/>
		</div>
	</div>
);

/** Goals: 3 Goals, as many as Free keeps active, each with its icon, name and percent, the bar and
 * the amounts. */
const goalsBody = () => (
	<ul className={GOAL_LIST}>
		{[0, 1, 2].map((index) => (
			<li key={index}>
				<div className={GOAL_ROW}>
					<Skeleton className="rounded-control size-7 shrink-0" />
					<div className={GOAL_LINES}>
						<div className={GOAL_HEAD}>
							<LineSkeleton
								size="body"
								width="w-32"
							/>
							<span className="flex-1" />
							<LineSkeleton
								size="body"
								width="w-12"
							/>
						</div>
						<Skeleton className="h-2 rounded-full" />
						<LineSkeleton
							size="caption"
							width="w-44"
						/>
					</div>
				</div>
			</li>
		))}
	</ul>
);

/** The one line Investments shows until its page is built: an empty state's own line. */
const emptyLine = () => (
	<div className="py-2">
		<LineSkeleton
			size="body-lg"
			width="w-40"
		/>
	</div>
);

/** Coming up: 4 renewals, each a name and date and an amount, and the monthly cost line. */
const upcomingBody = () => (
	<div className="flex flex-col gap-2.5">
		<div className="flex flex-col gap-2.5">
			{[0, 1, 2, 3].map((index) => (
				<div
					key={index}
					className="flex items-baseline gap-2.5"
				>
					<div className="flex min-w-0 flex-1 flex-col">
						<LineSkeleton
							size="body"
							width="w-32"
						/>
						<LineSkeleton
							size="caption"
							width="w-16"
						/>
					</div>
					<LineSkeleton
						size="body"
						width="w-20"
					/>
				</div>
			))}
		</div>
		<div className="border-line border-t pt-2.5">
			<LineSkeleton
				size="caption"
				width="w-64"
			/>
		</div>
	</div>
);

function body(id: WidgetSkeletonProps["id"]) {
	switch (id) {
		case "recent":
			return (
				<>
					{dayRows(3)}
					{dayRows(2)}
				</>
			);
		case "budgets":
			return budgetsBody();
		case "categories":
			return <CategoryBarsSkeleton />;
		case "incomeExpenses":
			return (
				<div className="flex flex-col gap-2">
					<Skeleton className="h-58" />
					<LineSkeleton
						size="caption"
						width="w-40"
					/>
				</div>
			);
		case "goals":
			return goalsBody();
		case "investments":
			return emptyLine();
		case "upcoming":
			return upcomingBody();
	}
}

/**
 * A widget while its month loads (section 6): its own section at the reserved height, with its
 * title, and a body of the same shape as the real one, drawn from the real widget's own layout
 * classes, so nothing moves when the figures arrive. Hidden from screen readers like every
 * skeleton; the part around it says it is busy.
 */
export function WidgetSkeleton({ id }: Readonly<WidgetSkeletonProps>) {
	return (
		<WidgetFrame title={widgetTitle(id)}>
			<div
				role="status"
				aria-busy="true"
				aria-label={PAGE_TEXT.loading}
			>
				{body(id)}
			</div>
		</WidgetFrame>
	);
}
