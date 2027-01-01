import "server-only";
import { ORIGIN_DATE } from "@/lib/investments/ranges";
import { daysAfter, shiftDays } from "@/lib/time";
import type { CatalogAsset } from "./catalog";
import { roundedDivision } from "./money";
import { seededRandom } from "./random";

/** The lowest price there is, a millionth of a US dollar (BR-F07-01). */
const FLOOR = BigInt(100);
const MILLION = 1_000_000;
/** The most a day may add or take, in parts per million. */
const LARGEST_MOVE = 500_000;

/** What an asset's price does on `date`, in parts per million: its drift plus three even draws
 * from −volatility to +volatility, whose sum is close to a normal step (BR-F07-01). The day has
 * a generator of its own, so no day depends on another's draws. */
export function dailyReturn(
	asset: Pick<CatalogAsset, "key" | "drift" | "volatility">,
	date: string,
): number {
	const random = seededRandom(`price:${asset.key}:${date}`);
	const draw = () => (random() % (2 * asset.volatility + 1)) - asset.volatility;
	const move = asset.drift + draw() + draw() + draw();
	return Math.max(-LARGEST_MOVE, Math.min(LARGEST_MOVE, move));
}

/** The price after a day that moves `previous` by `move` parts per million. */
export function movedPrice(previous: bigint, move: number): bigint {
	const next = roundedDivision(previous * BigInt(MILLION + move), BigInt(MILLION));
	return next < FLOOR ? FLOOR : next;
}

/** An asset's price on `date` from its price the day before (BR-F07-01). */
export function nextPrice(
	asset: CatalogAsset,
	date: string,
	previous: bigint,
): bigint {
	return movedPrice(previous, dailyReturn(asset, date));
}

const dayIndex = daysAfter(ORIGIN_DATE);

// Per process: the days from the origin on, and each asset's prices on them. They never change,
// so they are worked out once and only ever grow.
const days: string[] = [ORIGIN_DATE];
const walks = new Map<string, bigint[]>();

function dayAt(index: number): string {
	while (days.length <= index) days.push(shiftDays(days.at(-1)!, 1));
	return days[index]!;
}

/** Every date from `from` to `to`, both counted, oldest first; none when `from` is later. `from`
 * is the origin or later. They come from the list above: a page asks for thousands of days at a
 * time, and stepping each one through a date library would take most of the request. */
export function datesIn(from: string, to: string): string[] {
	const [start, end] = [dayIndex(from), dayIndex(to)];
	if (start < 0)
		throw new RangeError(`There are no prices before ${ORIGIN_DATE}.`);
	if (end < start) return [];
	dayAt(end);
	return days.slice(start, end + 1);
}

/** A catalog asset's price on `date`, worked out from the origin without reading a table. It
 * equals the stored one (AC-F07-02), so the portfolio generator can size a trade before any
 * price is stored (BR-F07-04). `date` is the origin or later. */
export function priceOn(asset: CatalogAsset, date: string): bigint {
	const index = dayIndex(date);
	if (index < 0)
		throw new RangeError(`There are no prices before ${ORIGIN_DATE}.`);
	let walk = walks.get(asset.key);
	if (!walk) walks.set(asset.key, (walk = [asset.originPrice]));
	while (walk.length <= index)
		walk.push(nextPrice(asset, dayAt(walk.length), walk.at(-1)!));
	return walk[index]!;
}

export type DatedPrice = { date: string; basePrice: bigint };

/** The prices of the days after `last`, through `through`: what catch-up still has to store
 * (BR-F07-02). Without a `last`, they start with the origin's. */
export function pricesAfter(
	asset: CatalogAsset,
	last: DatedPrice | null,
	through: string,
): DatedPrice[] {
	const prices: DatedPrice[] = [];
	const end = dayIndex(through);
	let previous = last?.basePrice ?? asset.originPrice;
	let index = last === null ? 0 : dayIndex(last.date) + 1;
	for (; index <= end; index++) {
		const date = dayAt(index);
		if (index > 0) previous = nextPrice(asset, date, previous);
		prices.push({ date, basePrice: previous });
	}
	return prices;
}
