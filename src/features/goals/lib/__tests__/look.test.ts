import { describe, expect, test } from "vitest";

import { GOAL_COLORS, GOAL_ICONS } from "@/lib/goals/model";
import {
	COLOR_NAMES,
	DEFAULT_LOOK,
	ICON_NAMES,
	lookText,
	suggestLook,
} from "../look";

/** What a name suggests, as the conflict view writes it. */
const looks = (name: string) => lookText(suggestLook(name));
const NONE = "Piggy bank, blue";

// AC-F06-39
describe("the suggested icon and color (BR-F06-48)", () => {
	test.each([
		["emergency rainy safety", "Shield, blue"],
		["vacation holiday trip travel flight weekend", "Plane, teal"],
		["house home flat deposit rent", "House, green"],
		["car scooter", "Car, orange"],
		["bike bicycle cycle", "Bike, lime"],
		["course college school university degree study", "Graduation cap, amber"],
		["laptop computer mac", "Laptop, purple"],
		["phone smartphone", "Phone, blue"],
		["camera lens", "Camera, amber"],
		["gift birthday diwali", "Gift, pink"],
		["wedding marriage anniversary", "Heart, pink"],
		["baby babies child children", "Baby, pink"],
	])("%s: %s", (words, expected) => {
		for (const word of words.split(" "))
			expect(looks(word), word).toBe(expected);
	});

	test.each([
		["New laptop", "Laptop, purple"],
		["LAPTOP", "Laptop, purple"],
		["Laptops", "Laptop, purple"],
		["Vacations 2027", "Plane, teal"],
		["car-loan", "Car, orange"],
		["Mum's car", "Car, orange"],
		["  car  ", "Car, orange"],
		["🚗car🚗", "Car, orange"],
		["1car2", "Car, orange"],
		// "lens" is a word of its own, not the plural of "len".
		["Lens", "Camera, amber"],
		["Lenss", "Camera, amber"],
	])("%j is read as whole words", (name, expected) => {
		expect(looks(name)).toBe(expected);
	});

	test.each([
		"Card",
		"Career",
		"Healthcare",
		"Scar",
		"Carss",
		"Len",
		"Diwalí",
		"घर",
		"旅行",
		"",
		"   ",
		"12345",
		"🎉",
		"constructor",
		"__proto__",
	])("%j suggests nothing of its own", (name) => {
		expect(suggestLook(name)).toBe(DEFAULT_LOOK);
		expect(looks(name)).toBe(NONE);
	});

	test("the first word in the table wins, not the table's order", () => {
		expect(looks("Car for the vacation")).toBe("Car, orange");
		expect(looks("Vacation by car")).toBe("Plane, teal");
		expect(looks("The big baby car")).toBe("Baby, pink");
	});
});

test("every icon and color has a name of its own", () => {
	for (const [names, keys] of [
		[ICON_NAMES, GOAL_ICONS],
		[COLOR_NAMES, GOAL_COLORS],
	] as const) {
		expect(Object.keys(names).sort()).toEqual([...keys].sort());
		expect(new Set(Object.values(names)).size).toBe(keys.length);
	}
	expect(lookText({ icon: "graduation-cap", color: "amber" })).toBe(
		"Graduation cap, amber",
	);
});
