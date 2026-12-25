import { afterEach, describe, expect, test, vi } from "vitest";

import { shortcutLabel } from "@/lib/shortcut-label";

describe("shortcutLabel (BR-F03-48)", () => {
	afterEach(() => vi.restoreAllMocks());

	test.each([
		[
			"names Mod as Ctrl, with the key as a word, outside macOS",
			"Linux x86_64",
			"Ctrl Enter",
		],
		["on Windows too", "Win32", "Ctrl Enter"],
		["names Mod as ⌘ on macOS", "MacIntel", "⌘ Enter"],
	])("%s", (_name, platform, label) => {
		vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);

		expect(shortcutLabel("Mod+Enter")).toBe(label);
	});

	test("a single key reads as itself", () => {
		expect(shortcutLabel("N")).toBe("N");
	});
});
