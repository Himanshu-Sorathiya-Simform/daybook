"use client";

import { Money } from "@/components/data/Money";
import type { CurrencyCode } from "@/lib/currency";
import type { DashboardAnswer } from "@/lib/dashboard/answers";
import { formatMoney } from "@/lib/money";
import { PAGE_TEXT } from "../lib/messages";
import { netSplit, toGoalsHref } from "../lib/summary";
import { FigureLink } from "./FigureLink";
import { SPLIT_COLUMN } from "./summaryLayout";

export type NetSavingsSplitProps = {
	savings: DashboardAnswer["savings"];
	month: string;
	currency: CurrencyCode;
	numberLocale: string;
};

/**
 * "Where net savings went" (BR-F08-08, D-25): a bar split into To Goals and Unallocated, each
 * named with its amount, To Goals opening the month's Goal Transactions. When net savings is
 * below zero the bar is drawn below zero (TXN-7), with the amount and the line that says
 * nothing is unallocated yet. The bar is decoration: the amounts say the same in text.
 */
export function NetSavingsSplit({
	savings,
	month,
	currency,
	numberLocale,
}: Readonly<NetSavingsSplitProps>) {
	const split = netSplit(savings.netMinor, savings.toGoalsMinor);
	return (
		<div className={SPLIT_COLUMN}>
			<div className="text-label text-ink-2">{PAGE_TEXT.netSavingsWent}</div>
			{split.kind === "split" ?
				<>
					<div
						aria-hidden="true"
						className="flex h-2.5 gap-0.75"
					>
						{split.toGoalsShare > 0 && (
							<div
								data-part="to-goals"
								style={{ width: `${split.toGoalsShare * 100}%` }}
								className="bg-accent rounded-[5px]"
							/>
						)}
						<div
							data-part="rest"
							className="bg-bar flex-1 rounded-[5px] opacity-35"
						/>
					</div>
					<div className="text-label flex flex-wrap gap-2 font-medium">
						<FigureLink
							href={toGoalsHref(month, currency)}
							label={`${PAGE_TEXT.toGoals} ${formatMoney(savings.toGoalsMinor, currency, numberLocale)}, open these Transactions`}
						>
							<span className="text-ink-2">{PAGE_TEXT.toGoals}</span>{" "}
							<b>
								<Money
									minor={savings.toGoalsMinor}
									currency={currency}
									numberLocale={numberLocale}
									tone="neutral"
								/>
							</b>
						</FigureLink>
						<span className="flex-1" />
						<div>
							<span className="text-ink-2">
								{PAGE_TEXT.unallocated}
							</span>{" "}
							<b>
								<Money
									minor={savings.unallocatedMinor}
									currency={currency}
									numberLocale={numberLocale}
								/>
							</b>
						</div>
					</div>
				</>
			:	<>
					<div
						aria-hidden="true"
						className="relative h-2.5"
					>
						<div
							data-part="below"
							className="bg-neg absolute top-0 right-1/2 bottom-0 left-[12%] rounded-l-[5px]"
						/>
						<div
							data-part="zero"
							className="bg-ink absolute -top-1.25 -bottom-1.25 left-1/2 w-0.5"
						/>
					</div>
					<div className="text-label font-bold">
						<Money
							minor={savings.unallocatedMinor}
							currency={currency}
							numberLocale={numberLocale}
						/>
					</div>
					<div className="text-label text-ink-2 font-normal">
						{PAGE_TEXT.belowZero}
					</div>
				</>
			}
		</div>
	);
}
