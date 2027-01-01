/**
 * `pnpm db:investments [--env <file>]` prepares a database whose accounts are older than
 * Investments (F07, BR-F07-30): it writes every missing daily price, then gives a portfolio to
 * each account without one. Run it once for each database, after `db:migrate`. Running it again
 * changes nothing.
 */
import { pathToFileURL } from "node:url";
import { systemPool } from "../../src/server/db/pools";
import {
	type FilledInvestments,
	fillInvestments,
} from "../../src/server/system/portfolios";
import { connectAsOwner } from "./owner-client";

/** What the command prints once it is done. */
export function filledText({ prices, portfolios }: FilledInvestments): string {
	if (prices === 0 && portfolios === 0)
		return "Nothing to write: every price and portfolio is there.";
	const count = (value: number, one: string) =>
		`${value.toLocaleString("en")} ${one}${value === 1 ? "" : "s"}`;
	return `Wrote ${count(prices, "price")} and ${count(portfolios, "portfolio")}.`;
}

async function main(): Promise<void> {
	const { client } = await connectAsOwner("Filling investments in");
	try {
		console.log(filledText(await fillInvestments(client, new Date())));
	} finally {
		await Promise.all([client.end(), systemPool().end()]);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	});
}
