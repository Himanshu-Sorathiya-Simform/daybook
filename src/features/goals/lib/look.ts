import type { GoalRecord } from "@/lib/goals/model";
import {
	GOAL_COLORS,
	GOAL_ICONS,
	type GoalColor,
	type GoalIcon,
} from "@/lib/goals/model";

/** A Goal's icon and color, which the form suggests and picks together (BR-F06-27). */
export type GoalLook = Pick<GoalRecord, "icon" | "color">;

/** Each icon's name, for the picker and the conflict view. */
export const ICON_NAMES: Record<GoalIcon, string> = {
	"piggy-bank": "Piggy bank",
	shield: "Shield",
	plane: "Plane",
	house: "House",
	car: "Car",
	bike: "Bike",
	"graduation-cap": "Graduation cap",
	laptop: "Laptop",
	smartphone: "Phone",
	camera: "Camera",
	gift: "Gift",
	heart: "Heart",
	baby: "Baby",
};

/** Each color's name. */
export const COLOR_NAMES: Record<GoalColor, string> = {
	blue: "Blue",
	teal: "Teal",
	green: "Green",
	lime: "Lime",
	amber: "Amber",
	orange: "Orange",
	pink: "Pink",
	purple: "Purple",
};

/** "Plane, teal" */
export const lookText = ({ icon, color }: GoalLook): string =>
	`${ICON_NAMES[icon]}, ${COLOR_NAMES[color].toLowerCase()}`;

/** What a Goal has until something says otherwise: the first of each list. */
export const DEFAULT_LOOK: GoalLook = { icon: GOAL_ICONS[0], color: GOAL_COLORS[0] };

/** BR-F06-48's table: the words of a name, and the icon and color they suggest. */
const HINTS: readonly (readonly [words: string, GoalIcon, GoalColor])[] = [
	["emergency rainy safety", "shield", "blue"],
	["vacation holiday trip travel flight weekend", "plane", "teal"],
	["house home flat deposit rent", "house", "green"],
	["car scooter", "car", "orange"],
	["bike bicycle cycle", "bike", "lime"],
	["course college school university degree study", "graduation-cap", "amber"],
	["laptop computer mac", "laptop", "purple"],
	["phone smartphone", "smartphone", "blue"],
	["camera lens", "camera", "amber"],
	["gift birthday diwali", "gift", "pink"],
	["wedding marriage anniversary", "heart", "pink"],
	["baby babies child children", "baby", "pink"],
];

const LOOK_OF = new Map(
	HINTS.flatMap(([words, icon, color]) =>
		words.split(" ").map((word) => [word, { icon, color }] as const),
	),
);

/** The icon and color a name suggests (BR-F06-48): those of its first word that is in the table,
 * compared whole, whatever its case, with or without a final "s". A word is a run of letters.
 * `DEFAULT_LOOK` when no word is in it. */
export function suggestLook(name: string): GoalLook {
	for (const [word] of name.toLowerCase().matchAll(/\p{L}+/gu)) {
		const look = LOOK_OF.get(word) ?? LOOK_OF.get(word.replace(/s$/, ""));
		if (look) return look;
	}
	return DEFAULT_LOOK;
}
