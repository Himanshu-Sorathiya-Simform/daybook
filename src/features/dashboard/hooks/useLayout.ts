import { useQuery } from "@tanstack/react-query";

import { layoutOptions } from "../lib/queries";

/** The user's live saved views, oldest first (BR-F08-22). Overview is in code, not here. */
export function useLayout() {
	return useQuery(layoutOptions());
}
