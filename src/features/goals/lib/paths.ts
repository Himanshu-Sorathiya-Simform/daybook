import { GOALS_PATH } from "@/lib/api/goals";

/** The routes the page writes to (F06 section 11). A create is `GOALS_PATH` itself. */
export const goalPath = (id: string) => `${GOALS_PATH}/${id}`;
export const UNDO_PATH = `${GOALS_PATH}/undo`;
