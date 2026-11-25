/**
 * The summary's layout classes, in one place so the summary and its loading skeleton are drawn
 * on the same grid and cannot drift apart (section 6): when the figures arrive, nothing moves.
 */

/** The summary's section: two halves side by side from 28.75rem a column, stacked below. */
export const SUMMARY_FRAME =
	"relative z-10 grid grid-cols-[repeat(auto-fit,minmax(min(100%,28.75rem),1fr))] gap-x-12 gap-y-7 px-6 py-5.5 max-md:p-4.5";

/** The right half: figures, where net savings went, the Budgets line. */
export const SAVINGS_COLUMN = "flex flex-col gap-6.5 pt-2";

/** Income, Net savings and Savings rate side by side. */
export const FIGURES_GRID =
	"grid grid-cols-[repeat(auto-fit,minmax(8.75rem,1fr))] gap-5";

/** "Where net savings went": its title, the bar and the amounts. */
export const SPLIT_COLUMN = "flex flex-col gap-2.25";
