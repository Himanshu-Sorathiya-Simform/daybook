# F07 Investments

17 Oct 2026 · @Himanshu

Every user gets a sample investment portfolio when onboarding completes. It holds 7 mock assets across stocks, ETFs, crypto and mutual funds, bought and sold over the two years before onboarding. Its prices are simulated: a deterministic random walk per asset, extended every day to today. Nothing is live market data.

The Investments page answers one question first: how much of this is growth, and how much did I put in? It shows:

- **Value** against the **money put in**, day by day;
- **Growth:** how much the value changed over a period, without counting money put in or taken out;
- **Time-weighted return:** how the investments themselves performed;
- **What moved it:** each holding's part of the growth;
- **All gains:** what is still invested, and what selling has already brought in;
- **Compare:** the same money, on the same days, in a steady fund or in the market;
- **Holdings:** by type, as a table, and one at a time with its price history;
- **Buys and sells**, by month.

The portfolio is read-only; it exists so the dashboard and charts have real time series and cash flows to work with.

| Item       | Value                                                                                                                                                                                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Milestone  | M3. Offline reading arrives with P1 (M5)                                                                                                                                                                                                                                                 |
| Plan       | Free and Premium; no capability codes                                                                                                                                                                                                                                                    |
| Depends on | [F02](F02-onboarding-profile-settings.md) (onboarding seeds the portfolio; currency), [P2](../platform/P2-data-access-and-security.md) (system module, daily pass, request clock), [F15](F15-demo-and-seed-data.md) (scenario accounts, the golden loader); F08 and F09 show its figures |
| Decisions  | D-05, D-34, D-58, D-104 to D-107, D-272 to D-278, D-291, D-292, D-295, D-580, D-629, D-640, D-717 to D-731                                                                                                                                                                               |

## 1. User stories

- As a user, I want to see a realistic portfolio's value and growth without connecting a real account, so that the dashboard shows what an investment view looks like.
- As a user, I want the change over a period to exclude money I put in, so that a new purchase does not look like growth.
- As a user, I want to know how the investments themselves performed, separately from when money went in.
- As a user, I want to see my value beside the money I put in, so that I can tell growth from my own deposits.
- As a user, I want to know which holdings made the growth, and which lost.
- As a user, I want to know if I did better than putting the same money in one steady fund, so that I can judge the portfolio.
- As a user, I want to see what I hold, what I paid, and my gain or loss on each holding.
- As a user, I want one holding's price history with my buys and sells on it.
- As a user, I want the gains I have already taken by selling counted too.
- As a user, I want my allocation across stocks, ETFs, crypto and mutual funds.
- As a user, I want it clearly labelled as simulated.

## 2. Scope

| In                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Stretch (M8) | Out                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The mock asset catalog; deterministic daily prices and their catch-up; the per-user seeded portfolio of dated buys and sells; the golden fixture asset; value, money put in, period change, time-weighted return, unrealized and realized gain, contributions, allocation and per-holding figures; the value-over-time series and its months; compare; one holding with its price history; the list of buys and sells; the Investments page with trailing and custom ranges; offline reading | None         | User-added holdings or trades, and practice trading (D-105, round 1 I1); live market data (D-05); tax lots; dividends; XIRR (D-58); a separate page per asset; real tickers or company names; exchange rates (D-107) |

## 3. Concepts and fields

**Asset** (reference data. Migrations write the catalog; only the golden loader writes the fixture asset. The runtime role reads both)

| Field            | Meaning                                                                                                                       | Example                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `key`            | Stable identifier, never changed: the lowercase symbol for catalog assets                                                     | `mix`                                                   |
| `symbol`, `name` | Fictional; never a real company or coin                                                                                       | `MIX`, Mock Index ETF                                   |
| `type`           | `stock`, `etf`, `crypto`, `mutual_fund`                                                                                       | `etf`                                                   |
| `quantityScale`  | Decimal places allowed in quantities                                                                                          | 0 for stocks and ETFs, 3 for mutual funds, 8 for crypto |
| `originPrice`    | The base price on the origin date, 2020-01-01. For the fixture asset, its first price                                         | `10000000000` (100.00 USD)                              |
| `position`       | Order within its type, 1 to 6: the order of the catalog table below. The generator's picks use it. The fixture asset has none | `1`                                                     |
| `fixture`        | True only for the golden test asset (BR-F07-17). Price catch-up and the generator skip it                                     | `false`                                                 |

**Price** (reference data, written only by the system module): `(assetKey, date, basePrice)`.

- **`date`:** a UTC calendar date.
- **`basePrice`:** an integer number of 10⁻⁸ USD, stored as `bigint`. The fine unit keeps a cheap coin's price exact.

**Money from units** (D-107, D-274, MON-9). The money value of a number of units of an asset at a price is

`round(units × basePrice × num × 10^e ÷ (den × 10^8))` minor units,

where num/den is the currency's factor below and `e` is its exponent.

- **One step:** it is computed on the whole quantity and rounded once, half away from zero (MON-7).
- **Arithmetic:** BigInt in the pure functions of `server/investments/figures`, never SQL `numeric` or floating point. SQL only loads trades and prices (BR-F07-16), so every figure is computed one way.
- **Where it applies:** every value, trade flow and cost.
- **Per-unit figures:** a unit price is the same formula for one unit, and an average cost per unit is the cost ÷ the units held, rounded half away from zero (MON-7). Both are for display only. One that rounds to 0 shows as less than one minor unit, for example "< £0.01".

| Currency | Factor (num/den) |
| -------- | ---------------- |
| USD      | 1/1              |
| INR      | 83/1             |
| EUR      | 9/10             |
| GBP      | 4/5              |
| JPY      | 150/1            |
| KWD      | 3/10             |

**Trade** (private; the portfolio is its trades)

| Field           | Meaning          | Rules                                                                                                                                 |
| --------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `user_id` | P2               |                                                                                                                                       |
| `assetKey`      | The asset        | References the catalog                                                                                                                |
| `tradeDate`     | When it happened | Before the onboarding date (BR-F07-05)                                                                                                |
| `side`          | `buy` or `sell`  |                                                                                                                                       |
| `quantity`      | Units            | Positive decimal, at most the asset's `quantityScale` places, which the generator keeps; the table allows 8; a string in JSON (MON-9) |

Trades hold **no money**. Money always comes from a trade's units and a price in the user's current currency. A currency change therefore re-prices the whole portfolio automatically (D-275). A trade happens at the close of its date (golden): its flow is its quantity valued at that date's price.

**The catalog** (D-106, D-272): 24 fictional assets, 6 per type. Origin prices are in USD.

| Type        | Assets (symbol, origin price)                                                                                                                                                           | Daily drift and volatility                                             |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| stock       | Northwind Tech (NWT, 182.00), Contoso Retail (CTR, 64.50), Fabrikam Energy (FBE, 41.20), Tailspin Air (TSA, 23.80), Litware Health (LWH, 118.00), Adventure Works (ADW, 77.40)          | Drift +250 ppm, volatility 15,000 ppm                                  |
| etf         | Mock Index ETF (MIX, 100.00), Global Bond ETF (GBE, 52.00), Green Energy ETF (GEE, 34.60), Tech Leaders ETF (TLE, 145.00), Dividend ETF (DVE, 61.30), Emerging Markets ETF (EME, 28.90) | Drift +200 ppm, volatility 9,000 ppm                                   |
| crypto      | Aurum Coin (AUC, 42,000.00), Nimbus Token (NBT, 2,600.00), Lumen Coin (LMC, 140.00), Quartz (QTZ, 22.00), Pebble (PBL, 1.20), Zephyr (ZPH, 0.08)                                        | Drift +1,000 ppm, volatility 30,000 ppm                                |
| mutual_fund | Steady Growth Fund (SGF, 24.00), Balanced Advantage Fund (BAF, 18.50), Liquid Fund (LQF, 10.00), Small Cap Fund (SCF, 31.20), Index Fund 500 (IF5, 56.00), Tax Saver Fund (TSF, 12.70)  | Drift +220 ppm, volatility 7,000 ppm (LQF: drift +150, volatility 300) |

On its median path a price grows by about drift − volatility² ÷ 2 a day. In ppm that is:

- stocks +138, about 5% a year;
- ETFs +160, about 6%;
- crypto +550, about 22%;
- funds +196, about 7%;
- the Liquid Fund +150, about 6%.

So no type drifts towards zero.

## 4. Business rules

**Prices (D-105, JOB-3)**

- **BR-F07-01** Prices exist for every catalog asset and every UTC calendar date from the origin date, 2020-01-01, through today's UTC date, weekends included (D-273). Each day's price follows from the previous day's with integer arithmetic only. Any machine therefore produces the same series.
    1. **Generator:** xoshiro128\*\* is seeded with the first 16 bytes of SHA-256 of `price:<assetKey>:<date>`, read as four little-endian 32-bit words, s0 to s3. If all four are 0, s0 becomes 1. Each day's draws are therefore independent of every other day's.
    2. **Daily return** in parts per million: r = drift + Σ (xᵢ mod (2V + 1) − V) for i = 1 to 3, where xᵢ are three 32-bit draws and V is the volatility. The sum of three uniform draws approximates a normal step with standard deviation V. r is clamped to the range −500,000 to +500,000.
    3. **Price:** `basePrice(d) = max(100, round(basePrice(d − 1) × (1,000,000 + r) ÷ 1,000,000))`, rounded half away from zero with BigInt, with the origin date's price equal to `originPrice`.
        - **The floor:** 100 is one millionth of a USD, far below any catalog path.
        - **Never stuck:** at the floor, any r of 5,000 ppm or more still moves the price.

    The step and the pure price function live in `server/investments/prices`. Price catch-up, the portfolio generator and tests all use it.

- **BR-F07-02** Price catch-up is part of the system module's global daily pass (P2, BR-P2-27), which the route wrapper starts on a server process's first request of each UTC day.
    - **What it writes:** prices from each catalog asset's last stored date to today's UTC date, from `ctx.now`. Fixture assets are skipped.
    - **Idempotent:** it inserts with `ON CONFLICT (asset_key, date) DO NOTHING`, so a repeated or concurrent run changes nothing.
    - **First run:** on an empty table it fills from the origin, about 2,500 days × 24 assets. `db:seed` (F15) and `db:investments` (BR-F07-30) run it ahead of time.
- **BR-F07-03** Valuation on a local date D uses each asset's latest price dated on or before D.
    - **East of UTC:** early in the morning, a user therefore sees yesterday's close until the next UTC date's price exists.
    - **No price at all:** an asset with no price on or before D is worth 0. Only the fixture asset can lack one, and only on dates before any units of it are held.

**The seeded portfolio (D-104, D-276)**

- **BR-F07-04** Onboarding seeds the portfolio inside its own write transaction, in the user's context (F02, BR-F02-08).
    - **No table reads:** the generator sizes each trade with the pure price function (BR-F07-01), which gives the same prices as the stored table.
    - **Scenario accounts:** seeded through the system module with the same generator (F15).
    - **Deterministic:** the generator is xoshiro128\*\*, seeded as in BR-F07-01 from SHA-256 of `portfolio:<userId>`, or `portfolio:<email>` for scenario accounts (for example `portfolio:stress@daybook.test`). Each user gets a different but stable portfolio.
    - **Prices are stored first:** every trade is dated before O, and O − 1 is never after today's UTC date. The wrapper runs the daily pass before the onboarding handler when it is due (P2, BR-P2-27). Each trade's price is therefore stored before any figure is read, unless that pass failed.
    - **If the pass failed:** figures use the latest earlier price until a later pass writes the missing days (BR-F07-03). The trades themselves never change.
- **BR-F07-05** The generator works from three dates, in the profile time zone:
    - **O:** the onboarding date;
    - **S:** the first day of the month 24 months before O's month;
    - **L:** O − 1, the last date a trade can have.

    **Draws.**
    - **`draw(n)`:** the generator's next 32-bit output, modulo n.
    - **"A date between X and Y":** X plus `draw(days from X to Y + 1)` days.
    - **Month arithmetic:** date-fns, which clamps month ends.

    The draws run in this order, so the seed fixes the result:

    | Step | Holding                                  | Draws and trades                                                                                                                                                                                                         | Amount per buy (USD, before quantity rounding) |
    | ---- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
    | 1    | All                                      | Pick 2 stocks, 2 ETFs, 1 crypto and 2 mutual funds, in that type order. Within a type, the first pick is `draw(6)` into its 6 assets in `position` order, and the second is `draw(5)` into the 5 left, in the same order |                                                |
    | 2    | Each stock, then each ETF, in pick order | A count `3 + draw(3)`, then for each buy a date between S and L and an amount                                                                                                                                            | `300 + draw(1201)`                             |
    | 3    | The crypto                               | 4 buys, each a date between S and L and an amount                                                                                                                                                                        | `100 + draw(301)`                              |
    | 4    | The crypto                               | 1 sell of 3/10 of the units held. Its date falls between the later of (the day after its last buy) and (O − 6 months), and L                                                                                             |                                                |
    | 5    | The first stock                          | 1 sell of 1/2 of the units held. Its date falls between the later of (the day after its last buy) and (O − 9 months), and L                                                                                              |                                                |
    | 6    | Each mutual fund                         | No draws: a buy on the 5th of every month from S's month, for each 5th on or before L (a monthly SIP), so 24 or 25 buys                                                                                                  | 150                                            |
    - **Quantity per buy:** `floor(amount × 10^8 × 10^scale ÷ basePrice(date))` smallest units (10^−scale each), at least 1. `basePrice(date)` is that date's price.
    - **Quantity per sell:** `floor(units held × share)` in smallest units, with integers.
    - **Skipped sells:** a sell whose date range is empty (its asset's last buy falls on L) draws nothing and is skipped, and the next step's draws follow. A sell whose quantity is 0 is also skipped, after its date draw.
    - **Order:** each sell is dated after every buy of its asset, so it never sells more than is held.
    - **Count:** 64 to 76 trades.
    - **Currency independence:** amounts are in USD before rounding, and quantities depend only on base prices, so the portfolio is the same in every currency.

- **BR-F07-06** The portfolio is read-only, and practice trading is not offered. No endpoint creates, edits or deletes a trade. Reset my data keeps it (F01, D-191), and a currency change keeps it unchanged (D-275).

**Figures (D-58, D-277)**

For a period from date A to date B (inclusive, local dates), with every percentage in tenths of a percent, rounded once, half away from zero:

- **BR-F07-07** **Value at D** = Σ over assets of the money from units (section 3), for the units held at the close of D at price(D). Each holding is rounded once. "Units held at the close of D" includes trades dated D.
- **BR-F07-08** **Net flows** in the period = Σ buys − Σ sells over trades dated A to B. Each trade is the money from its quantity at its date's price, rounded once.
- **BR-F07-09** **Change over the period** = value at the close of B − value at the close of the day before A − net flows. It is the growth that is not new money.
    - **Its percentage:** change ÷ start value, in tenths of a percent.
    - **Where it shows:** only at the foot of View as table, because money added during the range raises it. Return is the one percentage the page leads with (D-717).
    - **No start value:** when the start value is 0, the percentage is `null`, shown "—" (MON-8). That is always so for `all`, which starts on the first trade date, and for a range that starts before the first trade.
- **BR-F07-10** **Cost basis and unrealized gain** use average cost.
    - **A buy:** adds its flow (BR-F07-08) to the asset's cost.
    - **A sell:** removes `round(cost × quantity sold ÷ units held)`, rounded half away from zero.
    - **Unrealized gain at D:** value at D − remaining cost.
    - **Its percentage:** gain ÷ cost, in tenths of a percent, or "—" when the cost is 0.
- **BR-F07-11** **Time-weighted return** (D-34, D-58) for the period splits it at every date with a trade. Each trade happens at the close of its date.
    1. **Sub-periods:** each runs from the close of one split point (after its trades, or the day before A) to the close of the next (before its trades), or to the close of B.
    2. **Factors:** each sub-period's factor is end value ÷ start value. Sub-periods with a start value of 0 are skipped.
    3. **Return:** the product of the factors, minus 1.

    The product is computed exactly with BigInt fractions and rounded once to tenths of a percent, half away from zero. It is "—" when no sub-period has a start value (MON-8).

- **BR-F07-12** **Allocation** at D is each type's share of value, in tenths of a percent. Types with zero value are left out. The four types use fixed colors and always run in one order: stocks, ETFs, mutual funds, crypto.
- **BR-F07-13** **Per holding** at D: units, unit price, average cost per unit, cost basis, value, unrealized gain and its percentage, and the share of the portfolio. Sold-out holdings are not listed. Holdings run from the largest value to the smallest, ties by asset key.
- **BR-F07-14** **The value series** for a range gives one point per local date from A to B: the value at that date's close, and the money put in by then (BR-F07-19). The series holds every day, and the page draws every day up to 1,000 points; a longer one is drawn with LTTB sampling, as F09's lines are (BR-F09-18).
- **BR-F07-19** **Money put in** by D = Σ buys − Σ sells over every trade dated on or before D, each trade valued as in BR-F07-08. Growth since the start = value at D − money put in by D.
- **BR-F07-20** **Bought and sold** in a range are Σ buys and Σ sells dated A to B, so net flows = bought − sold. The page's line always adds up, to the minor unit: start value + bought − sold + change = value at B.
- **BR-F07-21** **Realized gain** at D (D-718): for each sell dated on or before D, its flow minus the cost it removed (BR-F07-10), added up. Unrealized gain + realized gain = value at D − money put in by D, exactly. The answer also gives it for each holding.
- **BR-F07-22** **Since yesterday** (D-719) = value at B − value at the close of B − 1 − net flows on B. It is given only when B is today, and is `null` otherwise. A new day's prices exist from midnight UTC (BR-F07-03), so east of UTC it is 0 from local midnight until then: in India, until 5:30 am.
- **BR-F07-23** **Contributions** (D-719): BR-F07-09's change for each asset on its own, for every asset held or traded in the range. They run by signed amount, the largest gain first and the largest loss last, ties by asset key, with zeros left out, and add up to the portfolio's change exactly.
- **BR-F07-24** **Compare** (D-720) answers what the same money, on the same days, would be worth in one catalog asset: `lqf` (Liquid Fund, steady) or `mix` (Mock Index ETF, the market).
    - **A buy** adds `floor(flow × den × 10^16 ÷ (basePrice × num × 10^e))` units of 10⁻⁸ of that asset, at its price on the trade's date. The flow is the trade's money in the user's currency, and num, den and e are section 3's.
    - **A sell** removes the units worth its flow, by the same formula, and never more than are left, so units stop at 0.
    - **The value** at D is `round(units × basePrice × num × 10^e ÷ (den × 10^16))`.
    - Every trade since the first counts, whatever the range, so the last point compares the whole portfolio.
- **BR-F07-25** **The months** of a range (D-723), for View as table: each calendar month the range touches, oldest first, cut to the range, with what was bought, what was sold, the change and the value at its last day. Bought, sold and change add up to the range's own figures, and the last month's value is the range's.
- **BR-F07-26** **Buys and sells** (D-722) are every trade dated on or before B, grouped by month, newest first. Within a day they run by asset key, then id.
    - **Not paged:** a portfolio has at most 76 trades and never gains one, so they come in one answer (root API-7).
    - **Monthly:** a mutual fund's buy is a monthly buy, since the generator buys funds in no other way (BR-F07-05, step 6). It is read from the asset's type, not stored.
    - **Each month** carries what was bought and sold, and also what was bought without the monthly buys, for when those are hidden.
- **BR-F07-27** **One holding** (D-721), for a range: its figures at B (BR-F07-13, BR-F07-21), its own change over the range (BR-F07-23), its unit price on every date from the user's first trade in it to B, each from the latest price on or before that date (BR-F07-03), and its trades up to B, newest first.
    - An asset the user has never traded, or an unknown key, answers 404.
    - One not held at B answers with `holding: null`, and with no prices when the range ends before its first trade.
- **BR-F07-28** **The price line** beside a holding (D-726) is its base price on up to 41 dates spread evenly over the range: date `i` of 0 to 40 is A plus `round(i × days ÷ 40)`, where days is B − A. A range of 40 days or fewer gives one price a day. They are base prices, not money, because a cheap coin's price in minor units moves in visible steps. They only draw a shape and are never shown as an amount. Each date takes the latest price on or before it (BR-F07-03); one with none, which only the fixture asset can have, is left out.
- **BR-F07-29** **An account without a portfolio** (D-727) is one with no trades. Every figure is 0, or `null` where section 4 shows "—", every list is empty, `firstTradeDate` and `asOfPriceDate` are `null`, and `all` starts today. The dashboard's `investments` is `null` (F08, BR-F08-15), as it is for every account in a month before 2020, which has no prices (D-731).
- **BR-F07-30** **`pnpm db:investments [--env <file>]`** (D-728) prepares a database whose accounts are older than this feature. It runs through the system module and is safe to run again. The owner's connection only reads the emails, which the system role may not; every write is the system role's (P2, section 3):
    1. It runs price catch-up. A database whose daily pass has already run today would otherwise have no prices until the next UTC day.
    2. For every profile without trades it runs the generator, with O the date the profile was created, in the profile's time zone. It skips accounts whose email ends in `@daybook.test`: those are `db:seed`'s, which seeds them from their email or gives them the fixture (F15, BR-F15-22).

    It prints how many prices and portfolios it wrote.

- **BR-F07-31** **What the browser may compute** (D-729). It may add or subtract two amounts the server sent, as whole minor units: "ahead of Liquid Fund by", "Growth by then". It never multiplies, divides or rounds an amount it shows, and never works out a figure from trades or prices. Placing points on a chart is drawing, not a figure.

**The page**

- **BR-F07-15** `/investments` takes either a trailing `range` or a custom `from` and `to`, as dates in the profile time zone (D-278), and `open`, the key of the holding in the panel (BR-F07-34). The page passes them to the endpoints as they are, or `range=1y` when the URL has neither, and the server resolves a range with `lib/investments/ranges`. Trailing ranges end at B = today. Month and year steps use date-fns, which clamps month ends.

    | Range          | First day A                                    | Example, today 2027-03-31       |
    | -------------- | ---------------------------------------------- | ------------------------------- |
    | `1m`           | The day after `subMonths(today, 1)`            | 2027-03-01                      |
    | `3m`           | The day after `subMonths(today, 3)`            | 2027-01-01                      |
    | `6m`           | The day after `subMonths(today, 6)`            | 2026-10-01                      |
    | `ytd`          | 1 January of today's year                      | 2027-01-01                      |
    | `1y` (default) | The day after `subYears(today, 1)`             | 2026-04-01                      |
    | `all`          | The first trade date                           |                                 |
    | Custom         | `from`; B is `to`, or today when `to` is later | `from=2026-10-01&to=2026-10-31` |

    The start value of a trailing range is therefore the close one period before today.
    - **Invalid input:** it is dropped with the FIL-5 notice, and the default applies. Invalid means an unknown `range`, a malformed date, only one of `from` and `to`, `from` after B, `from` before the origin (2020-01-01), or `range` together with dates.
    - **A custom range:** shows its dates in place of the range buttons, for example "1 Oct – 31 Oct 2026", with Clear dates, which goes back to `1y`.
    - **In the URL:** the default range has no parameter.

    The page shows, top to bottom:
    1. **The title,** "Investments", with a "Simulated" badge, the range buttons and Dates. Below 768 px the buttons sit under the chart, and Dates is an icon button.
    2. **The value:** "Value today", or "Value on 31 Oct 2026"; the amount; the change, as "+₹2,39,026.31 growth in the last year", and without the word "growth" when it is negative; Return, named with the range; and Since yesterday when B is today.
    3. **The chart** (BR-F07-32), or View as table: the months newest first, with Added, Taken out, Growth and Value at end, a total row, and the change percentage in a sentence below.
    4. **Compare with** (BR-F07-24): Nothing, "Liquid Fund, steady" or "Mock Index ETF, the market". With one chosen, a sentence says who is ahead and by how much. The choice is remembered on the device as `daybook.investments.compare`, also in the cookie `daybook_compare_investments`, so the server can send the right series (D-629).
    5. **The line that adds up** (BR-F07-20): the start value and its date, You added, You took out, It grew or It fell, Value. A start value of 0 is left out.
    6. **Holdings** (BR-F07-33).

    **Beside them,** docked from 1180 px and in the page's flow below that: What moved it (BR-F07-23), All your gains (still invested, already taken from sells, and both since the first trade's date), "Reading these numbers", and the notice "This is a sample portfolio. Prices are simulated, not real market data." The notice is always on the page.

    Red marks results below zero only. A gain stays in ink with a plus sign.

- **BR-F07-32** **The chart** (D-717, D-730) draws the value as a solid line, the money put in as a dashed step line, and the space between them shaded. With Compare on, that asset is one more line.
    - **Marks:** each trade is a small triangle on a line under the chart, up for a buy and down for a sell, with monthly buys lighter.
    - **Reading a day:** pointing, dragging or the arrow keys pick a day, and the value above the chart changes to it: its date, value, what was put in by then, the growth by then or the compared value, and that day's buys and sells. Left and Right move a day, with Shift a week, Page Up and Page Down 30 days, Home and End to the ends; Escape, leaving the chart or lifting the finger goes back. It uses the series already loaded and sends no request.
    - **A short range:** when nothing is compared, every value of the range is above the highest money put in of the range, and the values' own spread is under 45% of the distance from the lowest value down to that amount, the scale moves in on the value. The dashed line and the shading are hidden, and a sentence says so and names the money put in.
    - **No data zoom:** the ranges and Dates cover it, so F09's zoom rule (BR-F09-18) does not apply here.
    - **Changing range:** the old chart stays until the new data arrives, then moves to it over 260 ms, at once with reduced motion. A range that fails keeps the old one with a message and Retry.
    - **Before the first trade:** a range that ends before it shows no chart, table, Compare or line that adds up, but "You had no investments in these dates." with the first buy's date and Show the last year.
- **BR-F07-33** **Holdings at B,** headed "Holdings on 31 Oct 2026" when B is before today, in one of three views:
    - **By type** (the default): one bar split by type (BR-F07-12), then each type with its share and value and its holdings under it: name, units at the unit price, price line, value, gain, and gain on cost. A total row closes it.
    - **Table:** a TanStack Table (D-171), sortable: Holding, Type, Units, Average cost, Price, You paid, Value, Gain, On cost, Share. It opens sorted by value, largest first. The total row equals the summary.
    - **Buys and sells** (BR-F07-26): the 4 newest months, then 6 more at a time with Show earlier months. "Hide monthly buys" shows when there are any, and the month totals follow it.
- **BR-F07-34** **The panel** shows one holding (BR-F07-27): its type, name, units and share; its value and gain; its price since the first buy, read by day as the chart is, with the average cost as a dashed line and a mark on each buy and sell that is not monthly; its growth in the range, what was paid, and what selling has brought in when that is not 0; and its trades, 5 at first.
    - **Where:** docked from 1180 px in place of BR-F07-15's side column, otherwise a drawer over a scrim, and a full-width sheet below 768 px, as F06's is (BR-F06-23).
    - **Opening:** a holding's row, a line of What moved it or a trade selects its asset. In the docked panel, selecting it again clears it.
    - **Deep link:** `/investments?open=nwt` selects it. A key that is unknown or not held at B selects nothing, and the parameter is removed.
- **BR-F07-35** **Dates** opens "Choose dates", a sheet on phones: From and To, between 2020-01-01 and today, with quick choices for last month and last year. Show these dates applies them; a To before From says why it cannot.
- **BR-F07-36** **Keyboard on the page,** outside text fields, dialogs and the chart, and without modifier keys (NFR-13): Up and Down move the selection through the holdings, or below 1180 px only the focus, as F06's do (BR-F06-39); Escape clears it; N opens a new Transaction (F03).
- **BR-F07-16** Every figure is computed on the server in one read transaction (D-34). The client never computes one, apart from BR-F07-31.
    - **Loading:** `loadPortfolio` reads the trades and the prices they need, in two statements: each asset's prices in the range, its last one before the range, and its price at each trade's date; with Compare, that asset's too. For one holding it is that asset's prices from its first trade to B.
    - **`all`:** its first day comes from the trades, so the range is resolved between the two statements.
    - **Computing:** pure functions in `server/investments/figures` compute every figure from those rows with BigInt.
- **BR-F07-17** **The golden fixture** (TST-2, D-291). The golden loader (F15, BR-F15-26) writes these through the system module:
    - the asset `golden-mix`: symbol MIX, name "Mock Index ETF (golden)", type `etf`, `quantityScale` 0, `fixture` true, and `originPrice` equal to its first price;
    - its three prices (section 5) and no others;
    - golden's two trades, in place of a generated portfolio.

    Price catch-up and the generator skip fixture assets. The fixture therefore keeps exactly those prices and never appears in another portfolio.

- **BR-F07-18** **Freshness.** An investment query on the client goes stale when both of these hold:
    - the UTC date is later than its `asOfPriceDate`;
    - its range ends after `asOfPriceDate`.

    That covers every investment query, and the dashboard's data. An answer whose `asOfPriceDate` is `null` does not go stale this way. A stale query refetches on mount and when the window regains focus, so an open page picks up a new day's prices without a reload. A past month or range never goes stale this way.

## 5. Calculations

**Golden** ([03-golden-dataset.md, Investments](../03-golden-dataset.md#investments)). Golden holds only the fixture (BR-F07-17). With the real INR factor of 83/1, its base prices give exactly 100.00, 110.00 and 99.00 per unit:

| Date       | `basePrice` (10⁻⁸ USD) | One unit in INR                                               | Trade        |
| ---------- | ---------------------- | ------------------------------------------------------------- | ------------ |
| 2026-09-30 | 120,481,928            | `round(120,481,928 × 83 × 100 ÷ 10^8)` = 10,000 paise, 100.00 | Buy 10 units |
| 2026-10-15 | 132,530,120            | 11,000 paise, 110.00                                          | Buy 10 units |
| 2026-10-31 | 119,277,108            | 9,900 paise, 99.00                                            | none         |

Whole holdings round to the same figures. Ten units on 30 Sep are `round(100,000.00024)` = 100,000 paise, and twenty on 31 Oct are `round(197,999.99928)` = 198,000 paise. Between price dates the latest earlier price applies (BR-F07-03). The daily value is therefore:

- 1,000.00 from 30 Sep to 14 Oct;
- 2,200.00 from 15 to 30 Oct;
- 1,980.00 from 31 Oct on.

| Figure, October (A = 1 Oct, B = 31 Oct)           | Value                                                                           | Rule      |
| ------------------------------------------------- | ------------------------------------------------------------------------------- | --------- |
| Value at start (close of 30 Sep, after its buy)   | 1,000.00                                                                        | BR-F07-07 |
| Net flows (only 15 Oct falls in the period)       | +1,100.00                                                                       | BR-F07-08 |
| Value at end (close of 31 Oct, 20 units at 99.00) | 1,980.00                                                                        | BR-F07-07 |
| Change over the period                            | 1,980.00 − 1,000.00 − 1,100.00 = −120.00 (−12.0% of the start value)            | BR-F07-09 |
| Cost basis                                        | 1,000.00 + 1,100.00 = 2,100.00                                                  | BR-F07-10 |
| Unrealized gain                                   | −120.00, −5.7%                                                                  | BR-F07-10 |
| Time-weighted return                              | 1,100.00 ÷ 1,000.00 = 1.10; 1,980.00 ÷ 2,200.00 = 0.90; 1.10 × 0.90 − 1 = −1.0% | BR-F07-11 |
| Allocation                                        | ETF 100.0%                                                                      | BR-F07-12 |

The gain on cost (−5.7%) and the time-weighted return (−1.0%) differ on purpose: the second buy landed before a fall.

The figures the page adds, on the same data:

| Figure                           | October                                        | 2 November                                                 | Rule      |
| -------------------------------- | ---------------------------------------------- | ---------------------------------------------------------- | --------- |
| The line that adds up            | 1,000.00 + 1,100.00 − 0.00 − 120.00 = 1,980.00 | 1,980.00 + 0.00 − 0.00 + 0.00 = 1,980.00 (from 1 November) | BR-F07-20 |
| Money put in by the end          | 2,100.00                                       | 2,100.00                                                   | BR-F07-19 |
| Realized gain                    | 0.00, so −120.00 since 30 Sep in all           | 0.00                                                       | BR-F07-21 |
| Since yesterday                  | −220.00 when today is 31 Oct, otherwise `null` | 0.00                                                       | BR-F07-22 |
| Contributions                    | Mock Index ETF (golden) −120.00                | none                                                       | BR-F07-23 |
| The same money in Liquid Fund    | 2,109.14, so 129.14 behind                     | 2,110.15                                                   | BR-F07-24 |
| The same money in Mock Index ETF | 2,074.50, so 94.50 behind                      | 2,048.45                                                   | BR-F07-24 |

**Selling.** Buying 10 at 100.00 and 10 at 110.00 costs 2,100.00. Selling 5 at 120.00 brings in 600.00 and removes `round(2,100.00 × 5 ÷ 20)` = 525.00 of cost, so the realized gain is 75.00 and 1,575.00 of cost stays for 15 units.

**One price step.**

- A stock at basePrice 18,200,000,000 (182.00 USD), with draws giving r = +12,000 ppm, moves to `round(18,200,000,000 × 1,012,000 ÷ 1,000,000)` = 18,418,400,000.
- One unit for an INR user is `round(18,418,400,000 × 83 × 100 ÷ 10^8)` = `round(1,528,727.2)` = 1,528,727 paise, or ₹15,287.27.

**Currency independence.** 7.5 units of a mutual fund priced at 24.00 USD (basePrice 2,400,000,000) are worth:

- `round(7.5 × 2,400,000,000 × 83 × 100 ÷ 10^8)` = 1,494,000 paise, or ₹14,940.00, to an INR user;
- `round(7.5 × 2,400,000,000 × 9 × 100 ÷ (10 × 10^8))` = 16,200 cents, or €162.00, to an EUR user.

Same units, different currency, no rebuild.

**A cheap coin.** 5,000 Zephyr at basePrice 3,000,000 (0.03 USD), for a GBP user:

- **The holding:** `round(5,000 × 3,000,000 × 4 × 100 ÷ (5 × 10^8))` = 12,000 pence, or £120.00.
- **The unit price:** shows as £0.02, from 2.4p rounded.
- **Never multiplied:** the holding is never valued as 5,000 × £0.02 = £100.00.

## 6. Screens and states

**`/investments`.** BR-F07-15.

| State            | What the user sees                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Loading          | The frame with skeletons at their real size: value, chart, holdings                                                                                                      |
| Empty            | No portfolio (BR-F07-29): "No investments yet." with "Your sample portfolio isn't ready yet." A range before the first trade: BR-F07-32                                  |
| Error            | "Investments could not be loaded." with Retry. A range that fails keeps the last one, with "That range could not be loaded. You're still seeing the last one." and Retry |
| Offline (M5)     | The last viewed range from cache with "as of"; other ranges: "You're offline. This range isn't saved on this device."                                                    |
| Pending          | n/a (read-only)                                                                                                                                                          |
| Locked (Premium) | n/a                                                                                                                                                                      |
| Read-only        | Always; there are no write actions                                                                                                                                       |

## 7. Flows

**7.1 Onboarding seeds the portfolio.**

1. `POST /api/profile` succeeds (F02, BR-F02-08).
2. In the same transaction, BR-F07-05 writes 64 to 76 trades: 24 or 25 monthly buys per fund, plus the stock, ETF and crypto trades.
3. The first `/investments` visit shows two years of history.

**7.2 Daily prices.**

1. A server process's first request on a new UTC day runs the daily pass (P2, BR-P2-27), which appends one price per catalog asset.
2. The value series gains one point, and Since yesterday starts from it.
3. Open pages refetch once the UTC date passes their `asOfPriceDate` (BR-F07-18).

**7.3 Change the range.**

1. Selecting `3m` updates the URL, and the summary and chart refetch for 3 months.
2. Allocation and the holdings' values are at today for every trailing range, so they stay as they are; the price lines and the growth of the open holding follow the range.
3. The previous range stays cached for offline use (from M5).

**7.4 Currency change before finance data (F02).** The trades stay unchanged. The next request values them in the new currency.

**7.5 From the dashboard.** The October investments widget opens `/investments?from=2026-10-01&to=2026-10-31`, which shows the same change and return as the widget (F08).

**7.6 Look at one holding.**

1. Selecting Northwind Tech in What moved it opens it in the panel and adds `open=nwt` to the URL.
2. Changing the range keeps it open, and its growth follows the range. A range that ends before it was bought closes it.
3. If its request fails, the panel says "This holding could not be loaded." with Retry, and the page stays.

**7.7 An account older than this feature.**

1. Until `pnpm db:investments` runs, the page and the dashboard's widget read "No investments yet."
2. After it, the account has the portfolio it would have been given on the day its profile was made.

## 8. Validation and messages

| Situation                                                        | Message shown                                                                                                                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Badge, beside the title                                          | Simulated                                                                                                                                                                                                    |
| Notice, always on the page                                       | This is a sample portfolio. Prices are simulated, not real market data.                                                                                                                                      |
| Invalid `range`, `from` or `to`                                  | Some filters in this link weren't valid and were removed.                                                                                                                                                    |
| Custom range label                                               | 1 Oct – 31 Oct 2026                                                                                                                                                                                          |
| Custom range holdings heading                                    | Holdings on 31 Oct 2026                                                                                                                                                                                      |
| No change percentage or time-weighted return (no starting value) | — (with the tooltip "Not enough history in this range.", also written under the value)                                                                                                                       |
| Range names                                                      | in the last month / in the last 3 months / in the last 6 months / this year / in the last year / since 5 Sep 2024 / from 1 Oct to 31 Oct 2026                                                                |
| Reading a day                                                    | Put in by then / Growth by then / No buys or sells / Bought Lumen Coin, Sold Adventure Works                                                                                                                 |
| Zoomed chart                                                     | Zoomed in to show the movement. You've put in ₹17,46,454.90, which is below this view.                                                                                                                       |
| Compare                                                          | You're ₹2,01,762.47 ahead of Liquid Fund. / You're ₹129.14 behind Liquid Fund. / You're level with Liquid Fund. Then: The same money, on the same days since 5 Sep 2024, would be worth ₹17,02,664.64 there. |
| Foot of View as table                                            | Growth as a share of the starting value: +21.7%. Adding money during the range raises this figure; Return leaves that out.                                                                                   |
| Range before the first trade                                     | You had no investments in these dates. Your first buy was on 5 Sep 2024. (Show the last year)                                                                                                                |
| Nothing in What moved it                                         | Nothing moved in this range.                                                                                                                                                                                 |
| Reading these numbers                                            | Growth leaves out money you added or took out. Return is how the investments did, whatever you put in and when.                                                                                              |
| To before From                                                   | Choose a date on or after the start.                                                                                                                                                                         |
| Range failure                                                    | That range could not be loaded. You're still seeing the last one.                                                                                                                                            |
| Holding failure                                                  | This holding could not be loaded.                                                                                                                                                                            |
| No portfolio                                                     | No investments yet. / Your sample portfolio isn't ready yet.                                                                                                                                                 |
| Per-unit figure below one minor unit                             | < £0.01 (in the user's currency)                                                                                                                                                                             |
| Load failure                                                     | Investments could not be loaded.                                                                                                                                                                             |

## 9. Plan gating

None. Investments are free (root 2).

## 10. Offline behavior

Read-only, from M5 (P1). The last viewed range's summary, series and holdings are persisted (root 7.3) and shown with "as of", so its chart, table and reading a day all work. Other ranges, buys and sells and the panel need a connection. There are no writes.

## 11. Server surface

| Endpoint                        | Method | Input                                               | Output                                                                                                                                                                                                                                                                                                                                                 | Errors                           |
| ------------------------------- | ------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| `/api/investments/summary`      | GET    | The dates                                           | `{ from, to, valueMinor, startValueMinor, boughtMinor, soldMinor, netFlowsMinor, changeMinor, changeTenths, twrTenths, costMinor, gainMinor, gainTenths, realizedMinor, investedMinor, dayChangeMinor, allocation: [{ type, valueMinor, shareTenths }], contributions: [{ assetKey, changeMinor }], firstTradeDate, assets, currency, asOfPriceDate }` | 400, 401, 403 `profile_required` |
| `/api/investments/series`       | GET    | The dates, and `compare` (`lqf` or `mix`), optional | `{ from, to, points: [{ date, valueMinor, investedMinor, compareMinor? }], months: [{ month, boughtMinor, soldMinor, changeMinor, valueMinor }], trades: [trade], assets, currency, asOfPriceDate }`                                                                                                                                                   | 400, 401, 403                    |
| `/api/investments/holdings`     | GET    | The dates                                           | `{ from, to, items: [holding with priceLine], currency, asOfPriceDate }`                                                                                                                                                                                                                                                                               | 400, 401, 403                    |
| `/api/investments/assets/[key]` | GET    | The dates                                           | `{ from, to, asset, holding, changeMinor, prices: [{ date, priceMinor }], trades: [trade], currency, asOfPriceDate }`                                                                                                                                                                                                                                  | 400, 401, 403, 404               |
| `/api/investments/trades`       | GET    | The dates, of which only the end counts             | `{ to, months: [{ month, boughtMinor, boughtWithoutMonthlyMinor, soldMinor, trades: [trade] }], assets, currency, asOfPriceDate }`                                                                                                                                                                                                                     | 400, 401, 403                    |

- **The dates** are the same for every endpoint: `range`, or `from` and `to` (D-724).
- **`assets`** (D-725) names every asset the answer mentions: `[{ key, symbol, name, type }]`.
- **A holding:** `{ assetKey, symbol, name, type, quantity, priceMinor, avgCostMinor, costMinor, valueMinor, gainMinor, gainTenths, realizedMinor, shareTenths }`.
- **`priceLine`:** the base prices alone, as integers, oldest first.
- **A trade:** `{ id, date, assetKey, side, quantity, flowMinor, monthly }`.
- **Transactions:** each endpoint is a read in one repeatable-read transaction (P2).
- **Input:** `range` resolves on the server as in BR-F07-15, so `all` starts on the first trade date. With dates:
    - a `to` after today counts as today;
    - a `from` before the origin counts as the origin;
    - a `from` after the resulting `to` gets 400 `bad_request`.

    A request with neither form, or with both, gets 400 `bad_request`, and so does any other `compare`.

- **Output:** the resolved `from` and `to`. `investedMinor` is the money put in by `to`.
- **Nullable fields:** `changeTenths`, `gainTenths` and `twrTenths` are `null` where section 4 shows "—", and `dayChangeMinor` when `to` is not today.
- **`asOfPriceDate`:** the latest stored price date, on or before `to`, among the assets the answer values.

**Shared functions.** F08's widget (for the dashboard month), F09's charts and these endpoints use them.

- `loadPortfolio(tx, ctx, dates, { compare, asset })` takes a range or `from` and `to`, reads the trades and the prices they need in two statements, and returns them with the resolved `from` and `to`.
- `portfolioFigures(data, { from, to })` is pure and returns the summary.
- `portfolioSeries(data, { from, to })` is pure and returns the daily points, the months and the trades.

**Modules**

- `lib/investments`: the asset types and their order, the answers' types, the messages and range resolution (BR-F07-15), safe in the browser.
- `server/investments/catalog`: the 24 assets, with their drift and volatility.
- `server/investments/prices`: the price step and the pure price function (BR-F07-01).
- `server/investments/generate`: the pure generator (BR-F07-05).
- `server/investments/figures`: the pure figure functions (BR-F07-07 to BR-F07-14, BR-F07-19 to BR-F07-28).
- `server/dal/investments`: `loadPortfolio`, the reads behind each endpoint, and the seeding at onboarding.
- `server/system/prices`: price catch-up, a step of the daily pass.
- `server/system/portfolios`: the portfolios of accounts older than this feature (BR-F07-30).

**Tables.** `app.assets` and `app.asset_prices` are reference data; `app.investment_trades` is private (P2, section 3). The migration writes the catalog. Drift and volatility stay in code, where only the generator reads them.

## 12. Cross-feature effects

- **F02:** onboarding seeds the portfolio. A currency change needs no rebuild (D-275).
- **F08:** the investment growth widget shows the dashboard month's change and time-weighted return, and links here with that month's `from` and `to`.
- **F09:** charts portfolio value and allocation, with this feature's type colors and order. Its Allocation chart stays a donut.
- **F15:** seeds scenario portfolios with the same generator, runs price catch-up in `db:seed`, and loads the golden fixture.
- **F11:** reports leave investments out (D-121).
- **F01:** reset keeps the portfolio; account deletion cascades trades.

## 13. Edge cases

- **A trade on the period's first day:** the start value is the close of the day before, and the trade is a flow inside the period.
- **A period before the first trade:** start value 0, so the change percentage and the time-weighted return are "—", and the change is 0.
- **A range that starts before the first trade and ends after it:** start value 0, so the change is everything since the first trade, the start is left out of the line that adds up, and the return starts at the first trade.
- **Nothing is ever sold out:** a generated sell is half or 3/10 of what is held, so every asset the page lists can be opened at B.
- **A trade on B:** it is in the money put in, the units and the flows of B, so it never looks like growth in Since yesterday.
- **A cheap coin:** values come from units and the base price with one rounding (section 3). A unit price of 0 or 2 minor units therefore never distorts a holding, and the floor of 100 keeps the price moving.
- **Onboarding on the 1st to the 5th of a month:** that month's 5th is not before O, so each fund has 24 buys.
- **A sell with no room:** when an asset's last buy falls on L, its sell is skipped.
- **The daily pass has not run yet today (UTC):** valuation uses yesterday's price (BR-F07-03), and `asOfPriceDate` shows it.
- **The daily pass failed:** trades dated after the latest stored price are valued at that price until a later pass writes the missing days. The trades do not change.
- **A user moves time zone:** local dates map to UTC price dates by BR-F07-03; history does not change.
- **Two server processes run the daily pass at once:** the marker row makes one of them do nothing (P2, BR-P2-27).
- **The golden account:** its portfolio is the fixture (BR-F07-17), not a generated one.

## 14. Acceptance criteria

- **AC-F07-01** (integration) With the golden fixture and the INR factor 83, October's summary returns every value in section 5's table. The daily series is 1,000.00, 2,200.00 and 1,980.00 on the dates given there.
- **AC-F07-02** (unit) The price generator is deterministic.
    - **Reference vector:** xoshiro128\*\* seeded with words 1, 2, 3, 4 gives 11520, 0, 5927040, 70819200.
    - **Test vector:** Northwind Tech (`nwt`) is 18,379,088,000 on 2020-01-02 (r = +9,840 ppm) and 18,556,280,787 on 2020-01-03 (r = +9,641 ppm).
    - **Agreement:** two runs from the origin give identical series, and for every catalog asset the pure function equals the prices catch-up stores.
    - **No floating point:** no module in `server/investments` uses `Math.exp`, `Math.log`, `Math.pow` or floating-point division, and price and money arithmetic uses BigInt.
- **AC-F07-03** (integration) Price catch-up run twice on the same UTC day inserts each catalog asset's price once and writes no price for the fixture asset.
- **AC-F07-04** (unit) The portfolio generator is checked for onboarding dates on the 1st, the 5th, the 6th and the last day of a month. For each, it:
    - gives the same trades for the same seed;
    - dates every trade before O;
    - places every sell after its asset's buys, never selling more units than are held;
    - writes no zero quantity;
    - gives each fund 24 buys when O is on or before the 5th of its month, and 25 otherwise.
- **AC-F07-05** (integration) Two users onboarded on the same day get different portfolios. One user's portfolio is identical in INR and USD by units, and each value is BR-F07-07's with that currency's factor.
- **AC-F07-06** (unit) Time-weighted return and change percentage:
    - the golden fixture's time-weighted return is −1.0%;
    - for a single buy with no later trade, the return equals the price change;
    - a range before any trade gives `twrTenths` and `changeTenths` of `null`;
    - every `all` range gives `changeTenths` of `null`.
- **AC-F07-07** (unit) Average cost: buying 10 at 100.00 and 10 at 110.00, then selling 5, leaves a cost of 1,575.00 for 15 units.
- **AC-F07-08** (integration) The holdings table's totals equal the summary's value, cost and gain for the same date.
- **AC-F07-09** (integration) A currency change on an account with only the portfolio leaves every trade unchanged (F02, AC-F02-10).
- **AC-F07-10** (accessibility) The page passes axe with no serious or critical violations. The chart is read by keyboard and offers View as table, and every holdings view, the panel and Choose dates work by keyboard alone.
- **AC-F07-11** (unit) A cheap coin:
    - 5,000 Zephyr at basePrice 3,000,000 are worth £120.00 to a GBP user (section 5);
    - its unit price shows as £0.02;
    - from a price at the floor of 100, a day with r = +5,000 ppm moves it to 101.
- **AC-F07-12** (unit) Ranges on 2027-03-31 give the first days in BR-F07-15's table. A custom `to` after today counts as today. On the page, `range` together with dates, one date alone, a bad date, a `from` after `to` and an unknown range are each dropped with the FIL-5 notice, and the page asks for `range=1y`.
- **AC-F07-13** (integration) Endpoint input:
    - `range=all` returns `from` equal to the first trade date;
    - `from=2019-06-01` counts as 2020-01-01;
    - a request with neither form, or both, gets 400.
- **AC-F07-14** (unit) Freshness: with `asOfPriceDate` 2026-11-02, an October query never goes stale; a query ending 2026-11-03 goes stale once the UTC date is 2026-11-03.
- **AC-F07-15** (unit) The sums that always hold, on generated portfolios in all six currencies and over many ranges:
    - start value + bought − sold + change = value;
    - contributions add up to the change;
    - unrealized gain + realized gain = value − money put in;
    - the months' bought, sold and change add up to the range's;
    - the holdings' value, cost and gain add up to the summary's, and the types' values to the value.
- **AC-F07-16** (unit) Realized gain: section 5's selling example gives 75.00, and a sell below cost gives a negative one.
- **AC-F07-17** (unit) Compare: golden gives section 5's figures for both assets; a sell removes units worth its flow; units are cut, never rounded up, at 8 places.
- **AC-F07-18** (integration) Since yesterday on golden is −220.00 when today is 31 October and 0.00 on 2 November. A range that ends before today gives `null`.
- **AC-F07-19** (integration) The months from 2026-09-01 to 2026-11-02 on golden: September bought 1,000.00, change 0.00, value 1,000.00; October 1,100.00, −120.00, 1,980.00; November 0.00, 0.00, 1,980.00.
- **AC-F07-20** (integration) Buys and sells: every trade up to the end date and none after it, newest first; a month with monthly and other buys carries both totals; funds' buys are `monthly` and no other trade is.
- **AC-F07-21** (integration) One holding: its figures equal its row in the holdings; its prices run from the first trade to the end; an unknown key and an asset the user never traded both answer 404; a range that ends before its first trade gives `holding: null` and no prices.
- **AC-F07-22** (unit) The price line: 41 prices over a year, one a day for a month, one for a single day, and the first and last are the range's ends.
- **AC-F07-23** (integration) An account without trades gets BR-F07-29's answer from each endpoint, 404 for an asset, and `investments: null` on the dashboard.
- **AC-F07-24** (integration) `db:investments` fills the prices when today's daily pass has already run, gives every profile without trades the portfolio of its creation date, leaves other portfolios alone, and changes nothing on a second run.
- **AC-F07-25** (integration) Onboarding: a new profile and its 64 to 76 trades commit together; a failure in the seeding leaves neither; two requests at once give one profile and one portfolio.
- **AC-F07-26** (client integration) Reading a day: each key of BR-F07-32 moves as stated and stops at the ends; the value above the chart follows; leaving the chart brings the range's end back; no request is sent.
- **AC-F07-27** (client integration) The chart moves in on the value in a short range, with its sentence, and does not when Compare is on.
- **AC-F07-28** (client integration) A failed range keeps the last one with Retry; a range before the first trade shows its message and Show the last year.
- **AC-F07-29** (client integration) Holdings: by type in the fixed order, the table's sort on every column, and buys and sells with monthly buys hidden change the month totals.
- **AC-F07-30** (E2E) `/investments?open=<key>` opens the panel; a range change keeps it; an unknown key is removed from the URL.
- **AC-F07-31** (performance) Changing the range, sorting the table and selecting a holding each stay within INP 200 ms (root 11.1, D-580).
- **AC-F07-32** (client integration) Compare asks for the series with that asset, names who is ahead and by how much, and is remembered on the device: a reload is drawn with it at once. The Simulated badge and the notice show in every state that shows figures.
- **AC-F07-33** (client integration) Choose dates: a To before From shows its message and changes nothing; the quick choices fill both dates; Show these dates puts `from` and `to` in the URL and removes `range`.
- **AC-F07-34** (client integration) Up and Down move through the holdings in the order shown and stop at the ends, Escape clears the selection, N opens a new Transaction, and none of them acts in a text field, a dialog or the chart.
- **AC-F07-35** (unit) Order: holdings by value, contributions by signed amount, each with ties by asset key; two trades of one asset on one day keep the same order in every answer.
- **AC-F07-36** (unit) An asset with no price on a date takes its latest earlier one in the value, the price line and one holding's prices, and is worth 0 when it has none.

## 15. Illustrations

Illustrative, `GET /api/investments/summary?from=2026-10-01&to=2026-10-31` with the golden fixture:

```json
{
	"from": "2026-10-01",
	"to": "2026-10-31",
	"valueMinor": 198000,
	"startValueMinor": 100000,
	"boughtMinor": 110000,
	"soldMinor": 0,
	"netFlowsMinor": 110000,
	"changeMinor": -12000,
	"changeTenths": -120,
	"costMinor": 210000,
	"gainMinor": -12000,
	"gainTenths": -57,
	"realizedMinor": 0,
	"investedMinor": 210000,
	"dayChangeMinor": null,
	"twrTenths": -10,
	"allocation": [{ "type": "etf", "valueMinor": 198000, "shareTenths": 1000 }],
	"contributions": [{ "assetKey": "golden-mix", "changeMinor": -12000 }],
	"firstTradeDate": "2026-09-30",
	"assets": [
		{
			"key": "golden-mix",
			"symbol": "MIX",
			"name": "Mock Index ETF (golden)",
			"type": "etf"
		}
	],
	"currency": "INR",
	"asOfPriceDate": "2026-10-31"
}
```

Illustrative, the page:

```text
Investments [Simulated]                    [1M] [3M] [6M] [YTD] [1Y] [All] [Dates]
Value today                                Return in the last year   Since yesterday
₹19,04,427.11                              +17.3%                    +₹1,733.23
+₹2,39,026.31 growth in the last year
[ solid: value · dashed: money you put in · shaded: growth since you started ]
[ ▲ buys ▼ sells, monthly buys lighter ]
Compare with [Nothing]                                               View as table
On 2 Nov 2025     You added        You took out      It grew          Value
₹11,02,243.34     +₹7,22,390.47    −₹1,59,233.01     +₹2,39,026.31    ₹19,04,427.11

Holdings                                       [By type] [Table] [Buys and sells]
[ Stocks 30.0% | ETFs 31.5% | Mutual funds 32.5% | Crypto 5.9% ]
Stocks 30.0%                                              ₹5,72,178.67
  Northwind Tech   12 units at ₹36,776.37                 ₹4,41,316.43   +₹1,65,655.50   +60.1%
```
