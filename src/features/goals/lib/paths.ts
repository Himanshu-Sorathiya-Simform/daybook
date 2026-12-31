import { GOALS_PATH } from "@/lib/api/goals";

/** The routes the page writes to (F06 section 11). A create is `GOALS_PATH` itself; an edit, a
 * state change and a delete go to the Goal. */
export const goalPath = (id: string) => `${GOALS_PATH}/${id}`;
export const takeOutPath = (id: string) => `${goalPath(id)}/take-out`;
export const SHARE_PATH = `${GOALS_PATH}/share`;
/** The choice of editable Goals after Premium ends (BR-F06-13). */
export const EDITABLE_PATH = `${GOALS_PATH}/editable`;
/** Add money writes an ordinary contribution (BR-F06-24). */
export const TRANSACTIONS_PATH = "/api/transactions";
export const UNDO_PATH = `${GOALS_PATH}/undo`;
