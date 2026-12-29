import { PAGE_TEXT } from "../lib/messages";

export type GoalsHeaderProps = {
	/** "2 of 3 active", or `null` while there is no Goal to count. */
	count: string | null;
	/** "as of 14:05" while offline (F06 section 10), or `null`. */
	asOf: string | null;
};

/** The page's header (BR-F06-22): the title, the active count, and "as of" while offline. */
export function GoalsHeader({ count, asOf }: Readonly<GoalsHeaderProps>) {
	return (
		<div className="flex min-h-9.5 flex-wrap items-center gap-3 max-md:min-h-11">
			<h1 className="text-title text-ink">{PAGE_TEXT.title}</h1>
			{count !== null && (
				<span className="text-label text-ink-2 figures">{count}</span>
			)}
			{asOf !== null && <span className="text-label text-ink-2">{asOf}</span>}
		</div>
	);
}
