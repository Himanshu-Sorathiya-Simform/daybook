import type { AnyFieldApi } from "@tanstack/react-form";
import { useState } from "react";

/** What the server said under each box of a dialog, until the box changes. */
export function useServerMessages<Box extends string>() {
	const [said, setSaid] = useState<Partial<Record<Box, string>>>({});
	return {
		/** Replaces them all; with `{}`, as a new Save starts, they are gone. */
		say: setSaid,
		/** The box changed, so what was said of it no longer holds. */
		forget: (box: Box) =>
			setSaid((now) => {
				const rest = { ...now };
				delete rest[box];
				return rest;
			}),
		/** The server's message under a box, else the first of the form's own. */
		messageOf: (field: AnyFieldApi): string | undefined =>
			said[field.name as Box]
			?? (field.state.meta.errors as (string | undefined)[])[0],
	};
}
