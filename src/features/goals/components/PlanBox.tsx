export type PlanBoxProps = {
	/** The emphasized start, and what follows it. Either can be empty. */
	lead: string;
	rest: string;
};

/** A soft box with one thing to know about a Goal: its plan, or that it reached its target. */
export function PlanBox({ lead, rest }: Readonly<PlanBoxProps>) {
	return (
		<p className="bg-soft rounded-control text-body text-ink figures px-3.5 py-2.5 wrap-anywhere">
			{lead !== "" && <strong className="font-semibold">{lead}</strong>} {rest}
		</p>
	);
}
