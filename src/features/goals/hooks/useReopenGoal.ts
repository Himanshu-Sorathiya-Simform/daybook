import { useRef } from "react";

import { useOnline } from "@/hooks/useOnline";
import type { GoalItem, GoalList } from "@/lib/goals/answers";
import { uuidV7 } from "@/lib/ids";
import { withChanges } from "../lib/conflict";
import { isAtLimit } from "../lib/limit";
import { FORM_TEXT, WRITE_TEXT } from "../lib/messages";
import type { Confirmed } from "../lib/notices";
import { useChangeState } from "./useChangeState";
import { useGoalWrite } from "./useGoalWrite";

/**
 * Reopen, which has no dialog (BR-F06-09). With no free place it opens the popover instead of
 * sending, and so does the server's 403 (BR-F06-30). Refused or offline, the page's notice reads
 * why; a 409 opens the conflict view.
 */
export function useReopenGoal({
	list,
	onSaved,
	onLimit,
	onFailed,
}: {
	list: GoalList | undefined;
	onSaved: (confirmed: Confirmed) => void;
	onLimit: (goal: GoalItem) => void;
	onFailed: (goal: GoalItem, message: string) => void;
}) {
	const online = useOnline();
	const change = useChangeState();
	/** The Goal of the press, for what comes back later. One is sent at a time. */
	const asked = useRef<GoalItem | null>(null);
	const withAsked = (tell: (goal: GoalItem) => void) => {
		if (asked.current !== null) tell(asked.current);
	};
	const { submit, conflict } = useGoalWrite({
		onClose: () => {},
		onSaved,
		onFields: (fields) => Object.values(fields)[0] ?? null,
		onLimit: () => withAsked(onLimit),
		onFailure: (message) => withAsked((goal) => onFailed(goal, message)),
		failedText: WRITE_TEXT.undoFailed,
	});

	const reopen = (goal: GoalItem) => {
		if (list === undefined || change.isPending) return;
		if (isAtLimit(list.summary)) {
			onLimit(goal);
			return;
		}
		if (!online) {
			onFailed(goal, FORM_TEXT.offline);
			return;
		}
		asked.current = goal;
		const body = {
			state: "active" as const,
			changedAt: new Date().toISOString(),
		};
		void submit({
			send: async (current) => {
				const before = current ?? goal;
				const saved = await change.mutateAsync({
					goal: before,
					body,
					idempotencyKey: uuidV7(),
					limit: list.summary.limit,
					currency: list.currency,
				});
				return { kind: "reopen", before, saved };
			},
			over: (current) => withChanges(current, { state: "active" }),
		});
	};

	return { reopen, conflict, isPending: change.isPending };
}
