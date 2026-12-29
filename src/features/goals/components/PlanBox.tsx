import { Button } from "@/components/actions/Button";

export type PlanBoxProps = {
	/** The emphasized start, and what follows it. Either can be empty. */
	lead: string;
	rest: string;
	/** A button under the words, or `null` for none. */
	action?: { label: string; onPress: () => void } | null;
};

/** A soft box with one thing to know about a Goal: its plan, or that it reached its target,
 * with a button that acts on it. */
export function PlanBox({ lead, rest, action = null }: Readonly<PlanBoxProps>) {
	return (
		<div className="bg-soft rounded-control text-body text-ink figures flex flex-col items-start gap-1 px-3.5 py-2.5">
			<p className="wrap-anywhere">
				{lead !== "" && <strong className="font-semibold">{lead}</strong>}{" "}
				{rest}
			</p>
			{action && (
				<Button
					variant="row"
					size="sm"
					className="-ms-3"
					onPress={action.onPress}
				>
					{action.label}
				</Button>
			)}
		</div>
	);
}
