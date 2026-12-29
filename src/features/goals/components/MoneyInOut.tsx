"use client";

import { ButtonLink } from "@/components/actions/ButtonLink";
import { Money } from "@/components/data/Money";
import { Skeleton } from "@/components/feedback/Skeleton";
import { formatShortDate } from "@/lib/date-format";
import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import type { Transaction } from "@/lib/transactions/model";
import { goalTransactionsHref } from "../lib/deep-link";
import { PANEL_TEXT } from "../lib/messages";

/** How many of the latest Transactions the panel lists. */
const LATEST = 5;

export type MoneyInOutProps = {
	goal: Pick<GoalItem, "id" | "transactionCount">;
	/** Every Transaction of the Goal, newest first, or `undefined` while they load. */
	rows: readonly Transaction[] | undefined;
	formats: GoalFormats;
};

const lineClass =
	"border-line text-body grid min-h-9.5 grid-cols-[6rem_minmax(0,1fr)_auto] items-center gap-2 border-t";

/** "Money in and out" (BR-F06-23): the 5 latest Transactions, then a link to all of them. It is
 * left out for a Goal with none. While they load it has as many lines as it will have, so the
 * panel does not move when they arrive. */
export function MoneyInOut({ goal, rows, formats }: Readonly<MoneyInOutProps>) {
	const count = rows?.length ?? goal.transactionCount;
	if (count === 0) return null;
	return (
		<section
			aria-label={PANEL_TEXT.moneyTitle}
			className="flex flex-col"
		>
			<h3 className="text-body text-ink mb-1.5 font-semibold">
				{PANEL_TEXT.moneyTitle}
			</h3>
			{rows === undefined ?
				<div
					role="status"
					aria-busy="true"
					aria-label={PANEL_TEXT.moneyLoading}
				>
					{Array.from({ length: Math.min(count, LATEST) }, (_, line) => (
						<div
							key={line}
							data-part="line"
							className={lineClass}
						>
							<Skeleton className="w-14" />
							<Skeleton className="w-16" />
							<Skeleton className="w-20" />
						</div>
					))}
				</div>
			:	<ul className="figures">
					{rows.slice(0, LATEST).map((row) => {
						const isIn = row.type === "goal_contribution";
						return (
							<li
								key={row.id}
								className={lineClass}
							>
								<span className="text-ink-2">
									{formatShortDate(row.occurredOn, formats)}
								</span>{" "}
								<span>
									{isIn ? PANEL_TEXT.added : PANEL_TEXT.takenOut}
								</span>{" "}
								<Money
									minor={isIn ? row.amountMinor : -row.amountMinor}
									currency={formats.currency}
									numberLocale={formats.numberLocale}
									tone="neutral"
									className="font-semibold"
								/>
							</li>
						);
					})}
				</ul>
			}
			<ButtonLink
				size="sm"
				variant="row"
				className="-ms-3 self-start"
				href={goalTransactionsHref(goal.id)}
			>
				{`See ${count} ${count === 1 ? "Transaction" : "Transactions"}`}
			</ButtonLink>
		</section>
	);
}
