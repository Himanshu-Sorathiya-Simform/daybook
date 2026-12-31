import type { AnyFieldApi } from "@tanstack/react-form";
import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";

import { useServerMessages } from "../useServerMessages";

const field = (name: string, ...errors: (string | undefined)[]) =>
	({ name, state: { meta: { errors } } }) as unknown as AnyFieldApi;
const setup = () => renderHook(() => useServerMessages<"name" | "target">()).result;

test("before the server said anything a box shows the first of its own", () => {
	const messages = setup();
	expect(messages.current.messageOf(field("name"))).toBeUndefined();
	expect(messages.current.messageOf(field("name", "First", "Second"))).toBe(
		"First",
	);
});

test("the server's message comes before the form's own, under its box alone", () => {
	const messages = setup();
	act(() => messages.current.say({ name: "Taken." }));
	expect(messages.current.messageOf(field("name", "Own"))).toBe("Taken.");
	expect(messages.current.messageOf(field("target", "Own"))).toBe("Own");
});

test("a box that changed forgets its message, and the others keep theirs", () => {
	const messages = setup();
	act(() => messages.current.say({ name: "Taken.", target: "Too low." }));
	act(() => messages.current.forget("name"));
	expect(messages.current.messageOf(field("name", "Own"))).toBe("Own");
	expect(messages.current.messageOf(field("target"))).toBe("Too low.");
});

test("a new Save starts with none", () => {
	const messages = setup();
	act(() => messages.current.say({ name: "Taken." }));
	act(() => messages.current.say({}));
	expect(messages.current.messageOf(field("name"))).toBeUndefined();
});
