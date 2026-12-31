import { moneyOf } from "@/lib/budgets/labels";
import { formatDateYear } from "@/lib/date-format";
import type { GoalFormats } from "@/lib/goals/labels";
import type { GoalRecord } from "@/lib/goals/model";
import { type GoalLook, lookText } from "./look";
import { LIST_TEXT } from "./messages";

/** The conflict view's words (BR-F06-29): F03's view, worded for a Goal. */
export const CONFLICT_TEXT = {
	title: "This Goal changed on another device",
	intro: "Your version and the saved one are side by side, with the differences marked.",
	deleteIntro:
		"It changed after you chose to undo it. Delete it anyway, or keep it as it is saved now.",
	/** For Delete, in place of an Undo's. */
	chosenDeleteIntro:
		"It changed after you chose to delete it. Delete it anyway, or keep it as it is saved now.",
	field: "Field",
	mine: "Yours",
	theirs: "Saved now",
	differs: "Differs",
	keepMine: "Keep mine",
	keepTheirs: "Keep theirs",
	deleteAnyway: "Delete anyway",
	keepIt: "Keep it",
	/** Under the table: what Keep mine does. */
	writeLine: "Keep mine saves your change to the Goal as it is saved now.",
	undoLine: "Keep mine puts the Goal back as it was before your change.",
	deleteLine: "Its opening amount goes back to your unallocated savings.",
	noDate: "No date",
} as const;

/** What the view compares: the values of a Goal the user can change, and its state. */
export type ConflictFields = Pick<
	GoalRecord,
	"name" | "targetMinor" | "targetDate" | "icon" | "color" | "state"
>;

/** The values an edit or an Undo sends, over the ones saved now: what it does not send is left,
 * so a field the user never touched reads the same on both sides. */
export function withChanges(
	saved: ConflictFields,
	changes: {
		[Field in keyof ConflictFields]?: ConflictFields[Field] | undefined;
	},
): ConflictFields {
	return {
		name: changes.name ?? saved.name,
		targetMinor: changes.targetMinor ?? saved.targetMinor,
		// `null` is a change of its own: no date.
		targetDate:
			changes.targetDate === undefined ? saved.targetDate : changes.targetDate,
		icon: changes.icon ?? saved.icon,
		color: changes.color ?? saved.color,
		state: changes.state ?? saved.state,
	};
}

/** One row of the table. `look` draws the icon beside its words. */
export type ConflictRow = {
	key: string;
	label: string;
	mine: { text: string; look?: GoalLook };
	theirs: { text: string; look?: GoalLook };
	differs: boolean;
};

const ROWS: readonly {
	key: string;
	label: string;
	read: (goal: ConflictFields, f: GoalFormats) => ConflictRow["mine"];
}[] = [
	{ key: "name", label: "Name", read: ({ name }) => ({ text: name }) },
	{
		key: "target",
		label: "Target",
		read: ({ targetMinor }, f) => ({ text: moneyOf(targetMinor, f) }),
	},
	{
		key: "date",
		label: "Reach it by",
		read: ({ targetDate }, f) => ({
			text:
				targetDate === null ?
					CONFLICT_TEXT.noDate
				:	formatDateYear(targetDate, f),
		}),
	},
	{
		key: "look",
		label: "Icon and color",
		read: ({ icon, color }) => ({
			text: lookText({ icon, color }),
			look: { icon, color },
		}),
	},
	{
		key: "state",
		label: "State",
		read: ({ state }) => ({ text: LIST_TEXT[state] }),
	},
];

/** The table's five rows (BR-F06-29), the user's version beside the one saved now. */
export function conflictRows(
	yours: ConflictFields,
	saved: ConflictFields,
	f: GoalFormats,
): ConflictRow[] {
	return ROWS.map(({ key, label, read }) => {
		const mine = read(yours, f);
		const theirs = read(saved, f);
		return { key, label, mine, theirs, differs: mine.text !== theirs.text };
	});
}
