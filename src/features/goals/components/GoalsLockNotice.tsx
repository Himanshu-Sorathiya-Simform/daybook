import { Lock } from "lucide-react";

import { Button } from "@/components/actions/Button";
import type { GoalSummary } from "@/lib/goals/answers";
import { goalsLockedText, lapseText } from "@/lib/goals/messages";
import { CHOOSE_TEXT } from "../lib/messages";

export type GoalsLockNoticeProps = {
	summary: Pick<GoalSummary, "limit" | "lockedCount" | "needsChoice">;
	/** Opens the choose dialog. */
	onChoose: () => void;
};

/**
 * What the end of Premium locked, over the summary (BR-F06-15): "Premium ended, so 2 Goals are
 * locked. Choose which 3 stay editable." until a choice is made, then "2 Goals are locked." with
 * Change. Nothing shows while no Goal is locked. Its button is one element in both, so the dialog
 * gives the focus back to it after a choice.
 */
export function GoalsLockNotice({
	summary: { limit, lockedCount, needsChoice },
	onChoose,
}: Readonly<GoalsLockNoticeProps>) {
	if (limit === null || lockedCount === 0) return null;
	return (
		<div
			role="status"
			className="rounded-section border-line-strong bg-page text-label text-ink flex items-center gap-2.5 border py-2 pr-2 pl-3 font-medium"
		>
			<Lock
				aria-hidden="true"
				className="text-ink-2 size-4 shrink-0"
			/>
			<span className="min-w-0 flex-1">
				{needsChoice ?
					lapseText(lockedCount, limit)
				:	goalsLockedText(lockedCount)}
			</span>
			<Button
				variant={needsChoice ? "secondary" : "ghost"}
				size="sm"
				onPress={onChoose}
			>
				{needsChoice ? CHOOSE_TEXT.choose : CHOOSE_TEXT.change}
			</Button>
		</div>
	);
}
