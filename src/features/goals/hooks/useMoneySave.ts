import { useRef } from "react";

import { uuidV7 } from "@/lib/ids";
import type { Transaction } from "@/lib/transactions/model";
import { type MoneyBody, valuesOf } from "../lib/money";
import type { Confirmed } from "../lib/notices";
import { EarlierTryError } from "../lib/write-errors";
import { type GoalWriteOptions, useGoalWrite } from "./useGoalWrite";
import { type MoneyRequest, useMoveMoney } from "./useMoveMoney";

/** What one press sends, and what a confirmed answer reports. */
export type MoneySave<Answer> = Omit<MoneyRequest, "body"> & {
	body: MoneyBody;
	confirm: (answer: Answer) => Confirmed;
};

export type MoneySaveOptions<Answer> = Omit<GoalWriteOptions, "onRepeat"> & {
	/** The Transactions an answer holds. */
	rowsOf: (answer: Answer) => readonly Pick<Transaction, "createdAt">[];
};

/**
 * Save in the three money dialogs (BR-F06-24 to BR-F06-26). The Transactions keep their ids
 * while the dialog is open, so a Save after no answer finds what the first one wrote instead of
 * moving the money twice (BR-F06-44). When the values were changed in between, nothing more is
 * written: the dialog stays open and says that the earlier try was saved, and the next Save has
 * new ids (D-708). An answer's rows have the `createdAt` of the press that wrote them, which
 * tells whose values they are.
 */
export function useMoneySave<Answer>({
	rowsOf,
	...options
}: MoneySaveOptions<Answer>) {
	const ids = useRef(new Map<string, string>());
	/** What each press sent, by its time. */
	const presses = useRef(new Map<number, string>());
	const move = useMoveMoney<Answer>();
	const { submit, failure, clearFailure } = useGoalWrite({
		...options,
		onRepeat: () => ids.current.clear(),
	});

	/** The id of one of the request's Transactions, by its part in it. */
	const idOf = (part: string): string => {
		const id = ids.current.get(part) ?? uuidV7();
		ids.current.set(part, id);
		return id;
	};

	return {
		/** `make` builds the request at the moment of the press, or `null` for nothing to send. */
		save: async (
			make: (at: {
				idOf: (part: string) => string;
				now: Date;
			}) => MoneySave<Answer> | null,
		): Promise<void> => {
			const now = new Date();
			const request = make({ idOf, now });
			if (request === null) return;
			const { confirm, ...sent } = request;
			const values = valuesOf(sent.body);
			await submit({
				send: async () => {
					presses.current.set(now.getTime(), values);
					const answer = await move.mutateAsync({
						...sent,
						idempotencyKey: uuidV7(),
					});
					const [row] = rowsOf(answer);
					const wrote =
						row && presses.current.get(Date.parse(row.createdAt));
					if (wrote !== undefined && wrote !== values)
						throw new EarlierTryError();
					return confirm(answer);
				},
				// Money has no version to be behind of.
				over: (current) => current,
			});
		},
		failure,
		clearFailure,
		isPending: move.isPending,
	};
}
