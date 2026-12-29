import { useMediaQuery } from "./useMediaQuery";

/** From here up a page's panel docks beside its list; the `dock` breakpoint. */
const DOCKED = "(min-width: 1180px)";

/** Whether a page's panel is docked beside its list, else a drawer (BR-F03-70, BR-F04-30,
 * BR-F05-40, BR-F06-23). The server can't know the width: it renders the docked panel, which
 * CSS hides below 1180 px. */
export function useDocked(): boolean {
	return useMediaQuery(DOCKED, true);
}
