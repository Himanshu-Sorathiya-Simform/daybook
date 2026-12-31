import { useState } from "react";

import type { GoalItem } from "@/lib/goals/answers";
import type { GoalFormats } from "@/lib/goals/labels";
import { uuidV7 } from "@/lib/ids";
import { withChanges } from "../lib/conflict";
import { createBody, editBody, type FormValues } from "../lib/form";
import { useCreateGoal } from "./useCreateGoal";
import { useEditGoal } from "./useEditGoal";
import { type GoalWriteOptions, useGoalWrite } from "./useGoalWrite";

/**
 * Save in the Goal form (BR-F06-27). A create sends one `POST` whose Goal and opening amount
 * keep their ids while the form is open, so a Save after no answer finds the Goal the first one
 * made. An Edit sends one `PATCH` of what changed at the version the form opened with, and only
 * closes when nothing did. Each press has a new key.
 */
export function useGoalSave({
	goal,
	formats,
	...options
}: GoalWriteOptions & {
	/** The Goal as the form opened, or `null` for New Goal. */
	goal: GoalItem | null;
	formats: GoalFormats;
}) {
	const [ids] = useState(() => ({ id: uuidV7(), openingId: uuidV7() }));
	const create = useCreateGoal();
	const edit = useEditGoal();
	const write = useGoalWrite(options);

	const save = async (values: FormValues): Promise<void> => {
		if (goal === null) {
			const body = createBody(values, { ...ids, now: new Date() }, formats);
			if (body === null) return;
			await write.submit({
				send: async () => ({
					kind: "create",
					saved: await create.mutateAsync({
						body,
						idempotencyKey: uuidV7(),
					}),
				}),
				// A new Goal has no version to be behind of.
				over: (current) => current,
			});
			return;
		}
		const body = editBody(values, goal, formats);
		if (body === null) {
			options.onClose();
			return;
		}
		await write.submit({
			send: async (current) => {
				const before = current ?? goal;
				const saved = await edit.mutateAsync({
					id: before.id,
					version: before.version,
					body,
					idempotencyKey: uuidV7(),
				});
				return { kind: "edit", before, sent: body, saved };
			},
			over: (current) => withChanges(current, body),
		});
	};

	return { ...write, save, isPending: create.isPending || edit.isPending };
}
