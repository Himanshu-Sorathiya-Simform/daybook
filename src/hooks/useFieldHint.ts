import { type ReactNode, useId } from "react";

/**
 * Links a field's hint to its control, so it is read out with it. React Aria looks for a field's
 * description when the field first renders and when its error changes, so it never links a hint
 * that comes later, such as "Was Netflix". `describedBy` is the description the caller gave the
 * field itself, which stays. `hintId` goes on the hint and `hintProps` on the React Aria field.
 */
export function useFieldHint({
	hint,
	error,
	describedBy,
}: {
	hint: string | undefined;
	/** An error replaces the hint, and React Aria links it. */
	error: ReactNode;
	describedBy?: string | undefined;
}): { hintId: string; hintProps: { "aria-describedby"?: string } } {
	const hintId = useId();
	const ids = [hint && !error && hintId, describedBy].filter(Boolean).join(" ");
	return { hintId, hintProps: ids ? { "aria-describedby": ids } : {} };
}
