# F03 Transactions

16 Oct 2026 · @Himanshu

Transactions are the ledger every other number comes from: income, expenses, refunds, and money moved into or out of Goals.

- **Entry:** a Transaction is added from anywhere in a few seconds, in a dialog or bottom sheet.
- **Changes:** it can be edited, duplicated, or deleted with Undo.
- **The list:** found again in an infinite list whose filters live in the URL. A header shows Count, In, Out and To Goals for exactly the rows the filter selects.
- **The panel:** beside the list, a summary of what the filter selects, or the selected Transaction with its payee's recent history and its actions.
- **Pending changes:** changes not yet confirmed show as pending and never enter confirmed totals.

| Item       | Value                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Milestone  | M1, with parts in M2 and M5 (section 2)                                                                                                                                                                                                                                                                                                                                         |
| Plan       | Free and Premium. Bulk delete is Stretch (`transactions.bulkDelete`)                                                                                                                                                                                                                                                                                                            |
| Depends on | [F02](F02-onboarding-profile-settings.md) (profile, locale, today), [P2](../platform/P2-data-access-and-security.md), [P4](../platform/P4-capabilities.md); F05 (charges, tombstones), F06 (Goal states), P1 (write queue, sync panel), F15 (demo rows)                                                                                                                         |
| Decisions  | D-20 to D-24, D-32, D-35 to D-40, D-77, D-78, D-80 to D-89, D-102, D-171, D-176, D-185, D-213, D-218 to D-231, D-236 to D-239, D-241, D-255, D-270, D-445 to D-460, D-462 to D-470, D-473 to D-490, D-493 to D-501, D-520 to D-559, D-580 to D-582, D-584 to D-588, D-606 to D-608, D-614, D-620, D-621, D-623, D-624, D-678, D-681, D-688, D-690, D-696, D-702, D-713 to D-715 |

## 1. User stories

- As a user on my phone, I want to add an expense in a few seconds, so that I record it before I forget.
- As a user, I want to record income, refunds, and money moved into and out of Goals in the same place.
- As a user, I want to fix a Transaction, or duplicate one I repeat, without retyping it.
- As a user, I want to delete a Transaction and undo it if I tapped by mistake.
- As a user, I want to filter by date, type, category, Goal, amount, source and text, and share or bookmark the result as a link.
- As a user, I want the list header to tell me how much came in, went out and went to Goals for exactly what I filtered.
- As a user, I want to find a Transaction by typing part of the payee, the description, the note or the exact amount.
- As a user who is offline, I want to keep adding and editing, and see clearly what has not synced yet.

## 2. Scope

| In                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Stretch (M8)                                                | Out                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The entry dialog (create, edit, duplicate); the infinite list; filters in the URL; sort; header totals; payee suggestions; delete with Undo; deep links; pending, rejected and conflict display; how Subscription charges and demo rows behave in the list; the server rules for Goal Transactions; keyboard shortcuts; grouping by day, category or payee with group totals; the summary breakdowns; filter counts; the amount histogram; payee history and search; saved views; the panel with the summary or the selected Transaction; quick amount ranges | Bulk delete with one Undo (D-85, `transactions.bulkDelete`) | Import (D-86); attachments and receipts; split Transactions (D-22); tags (D-23); accounts and transfers (D-24); multi-currency; recurring income (D-72); linking a refund to its original expense; changing a charge's date; export (F01, Stretch) |

**Milestones (D-241).** Each acceptance criterion names its milestone when it is not M1.

- **M1** builds income, expense and refund, the list, filters, totals, payee suggestions, edit, duplicate, delete with Undo and deep links. Writes are online only:
    - **Offline:** Save is disabled, with "You are offline. Connect to save."
    - **A failed save:** keeps the dialog open with the error.
    - **No pending rows** appear yet.
- **M2** adds Goal Transactions with F06 (BR-F03-13 to BR-F03-15, BR-F03-50, BR-F03-51) and charges with F05 (BR-F03-16, BR-F03-17).
- **M5** adds P1's write queue: pending, rejected and conflicting rows, offline writes, and the queued delete (BR-F03-26).

## 3. Concepts and fields

**Transaction**

| Field                     | Meaning                                  | Required                | Rules                                                                                                                              | Example                |
| ------------------------- | ---------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `id`                      | UUIDv7                                   | Yes                     | Client-generated for creates (ID-1)                                                                                                | `0192f0c4-…`           |
| `type`                    | TXN-1                                    | Yes                     | Changes per BR-F03-02                                                                                                              | `expense`              |
| `amountMinor`             | Positive integer, minor units            | Yes                     | MON-1, MON-5; BR-F03-03                                                                                                            | `185000`               |
| `occurredAt`              | UTC instant                              | Yes                     | Minute precision; BR-F03-06 to BR-F03-11                                                                                           | `2026-09-03T07:50:00Z` |
| `occurredOn`              | Local date fixed at entry                | Yes                     | TIME-2; BR-F03-10                                                                                                                  | `2026-09-03`           |
| `category`                | Category key                             | Income, expense, refund | TXN-3                                                                                                                              | `food`                 |
| `goalId`                  | Goal                                     | Goal types              | TXN-3; BR-F03-13                                                                                                                   |                        |
| `payee`                   | Counterparty                             | Income, expense, refund | TXN-4; 1 to 80                                                                                                                     | `Swiggy`               |
| `description`             | Short text under the payee               | No                      | Up to 120                                                                                                                          | `Monthly groceries`    |
| `note`                    | Longer text                              | No                      | Up to 500; line breaks allowed                                                                                                     |                        |
| `source`                  | `manual` or `subscription`               | System                  | TXN-8; never sent by the client                                                                                                    | `manual`               |
| `demo`                    | Loaded as demo data                      | System                  | TXN-8; F15                                                                                                                         | `false`                |
| `subscriptionId`, `dueOn` | The charge's Subscription and due date   | System                  | Charges only (F05)                                                                                                                 |                        |
| `edited`                  | Changed by the user since it was created | System                  | Linked charges only (BR-F03-16): set true by the user's first edit and never reset. F05 never reprices or deletes an edited charge | `false`                |
| `version`                 | P2                                       | System                  | API-4                                                                                                                              | `1`                    |
| `createdAt`               | When it was first recorded               | Yes, on create          | Client-set, at most 5 minutes after `ctx.now` (TIME-7). The recording date is this instant in the profile zone                     |                        |
| `updatedAt`               | P2                                       | System                  |                                                                                                                                    |                        |

Requests also carry `currency` (BR-F03-05). Responses add `goal: { id, name, icon, color }` to Goal Transactions and `subscription: { id, name }` to linked charges, so the list needs no extra lookups.

**Rules by type**

| Type                | Category from              | Goal     | Payee    | Header column        | Amount shown |
| ------------------- | -------------------------- | -------- | -------- | -------------------- | ------------ |
| `income`            | Income categories (CAT-3)  | No       | Required | In                   | +85,000.00   |
| `expense`           | Expense categories (CAT-2) | No       | Required | Out, added           | −1,850.00    |
| `refund`            | Expense categories         | No       | Required | Out, subtracted      | +1,500.00    |
| `goal_contribution` | None                       | Required | None     | To Goals, added      | −5,000.00    |
| `goal_withdrawal`   | None                       | Required | None     | To Goals, subtracted | +1,000.00    |

A plus sign means money becomes free to spend: income, a refund, money back from a Goal. A minus sign means it stops being free (D-231). Positive amounts also use the positive color token, but the sign always carries the meaning, never the color alone.

**Filter object.** Root section 6.9, plus three interface parameters that are not filters and never enter query keys (D-229, D-454):

| Parameter   | Effect                                                         |
| ----------- | -------------------------------------------------------------- |
| `txn=<id>`  | Selects that Transaction and shows it in the panel (BR-F03-53) |
| `new=1`     | Opens an empty entry dialog                                    |
| `view=<id>` | Marks that saved view as the one selected (BR-F03-65)          |

**List parameters.** `sort` and `dir` (BR-F03-40) and `group` (BR-F03-55) shape the list but select no rows. The summary, the filter counts and the amount histogram ignore them, valid or not.

**Date presets (D-227).** Each preset writes explicit dates into the URL. Examples are for today, 2026-11-02. The key names the preset in filter counts (BR-F03-59).

| Preset             | Key              | `from` to `to`                         | Example                  |
| ------------------ | ---------------- | -------------------------------------- | ------------------------ |
| All time (default) | `all`            | No dates                               |                          |
| This month         | `this_month`     | First to last day of the current month | 2026-11-01 to 2026-11-30 |
| Last month         | `last_month`     | The previous calendar month            | 2026-10-01 to 2026-10-31 |
| Last 3 months      | `last_3_months`  | The current month and the two before   | 2026-09-01 to 2026-11-30 |
| Year to date       | `year_to_date`   | 1 January to today                     | 2026-01-01 to 2026-11-02 |
| Last 12 months     | `last_12_months` | The current month and the 11 before    | 2025-12-01 to 2026-11-30 |
| Custom             | `custom`         | Any inclusive range                    |                          |

**Saved view** (D-452)

| Field                    | Meaning                       | Rules                                                 | Example                                      |
| ------------------------ | ----------------------------- | ----------------------------------------------------- | -------------------------------------------- |
| `id`                     | UUIDv7                        | Client-generated (ID-1)                               | `0192f0c4-…`                                 |
| `name`                   | What the view is called       | 1 to 40; BR-F03-63                                    | `Food last month`                            |
| `filter`                 | The filter, stored normalized | BR-F03-64                                             | `{ "range": "last_month", "cat": ["food"] }` |
| `sort`, `dir`, `group`   | The list parameters           | BR-F03-40, BR-F03-55; `group=day` needs the date sort | `date`, `desc`, `day`                        |
| `version`                | P2                            | API-4                                                 | `1`                                          |
| `createdAt`, `updatedAt` | P2                            | System                                                |                                              |

A view's `filter` holds the filter object's fields with these differences from the URL:

- **Dates:** `range`, a preset key other than `all` and `custom`, or `from` and `to` for a custom range, or neither for all time. Never both.
- **Amounts:** `minMinor` and `maxMinor`, integers in minor units (MON-1), instead of the URL's major units.
- **Lists:** `type` and `cat` are arrays, sorted and deduplicated.

**Cursor.** Opaque base64url JSON holding the sort, the direction (`dir`), the group, the direction of travel (next or previous), and the boundary row's sort key and id. Under category or payee grouping it also holds the boundary row's group key and the order fingerprint (BR-F03-57). A cursor used with a different sort, direction or group, or one that fails to decode, gets 400 `bad_request` naming `cursor` (D-474). `nextCursor` is null on the last page; `prevCursor` is null on the first page and on a page reached without a cursor.

## 4. Business rules

**Types and fields**

- **BR-F03-01** The type decides which fields are required and which are forbidden (table above; TXN-1 to TXN-4). A forbidden field, such as a payee on a Goal Transaction, is refused with 422 `validation_failed`, never silently dropped. Goal Transactions take a note but no description (D-462). The shared create and edit schemas check these rules, and the server runs them again on the merged row of an edit (D-463).
- **BR-F03-02** An edit may change the type only within a group (D-222): `income`, `expense` and `refund`; or `goal_contribution` and `goal_withdrawal`.
    - **Between income and expense or refund:** a category from the other list is needed, so the dialog clears the category.
    - **Between expense and refund:** the category is kept.
    - **Through a Goal type, on a new Transaction:** the category is judged by the type before the Goal one, so Expense, To Goal, Refund keeps it and Expense, To Goal, Income clears it.
    - **Across the two groups:** never allowed; the user deletes the row and adds a new one.

**Amounts**

- **BR-F03-03** `amountMinor` is an integer from 1 to the MON-5 maximum for the profile currency:

    | Currency           | Maximum `amountMinor` | Shown as        |
    | ------------------ | --------------------- | --------------- |
    | INR, USD, EUR, GBP | 99,999,999,999        | 999,999,999.99  |
    | JPY                | 999,999,999           | 999,999,999     |
    | KWD                | 999,999,999,999       | 999,999,999.999 |

- **BR-F03-04** The amount field takes major units in the user's own format (F02, BR-F02-18; D-214, D-230):
    - **The signs:** the decimal sign is the `decimal` part of `Intl.NumberFormat(numberLocale, { style: 'currency', currency }).formatToParts(…)`, with two decimals forced so that JPY has one too. The grouping signs are the `group` parts of that formatter and of the plain-number formatter; Austria has two. A space group accepts U+0020, U+00A0 and U+202F alike, and `'` and `’` count as the same sign.
    - **Accepted characters:** digits, the decimal sign once, and the grouping signs.
    - **Grouping:** a grouping sign is accepted only inside a valid grouping of the whole-number part: thousands (`12.345,50` in `de-DE`), or Indian (`1,23,456.50` in `hi-IN`) where the user's format groups that way. One amount uses one grouping sign throughout (D-459), and a grouping starts at a digit above 0, so `0,001` is refused as the other mark and not read as 1.00 (D-501).
    - **The other mark:** `.` or `,`, whichever is not the decimal sign, is refused outside a valid grouping, with a message naming the right sign. A German user's `12.50` is therefore never read as 1,250. For JPY, which has no decimals, the same mistake shows the decimals message instead.
    - **Decimals:** at most the currency's exponent (none for JPY, three for KWD).
    - **Conversion:** to `amountMinor` by string arithmetic, never through a float. A lint rule on the parser's module refuses float operations (D-460).
    - **On blur:** the field is re-formatted with grouping.
    - **Phone keyboard:** `inputmode="decimal"`, or `numeric` for JPY.
- **BR-F03-05** Every Transaction write (create, edit or delete) first reads the profile with `SELECT currency ... FOR KEY SHARE` in its write transaction (D-213).
    - **The currency check:** every create, and every edit that sends `amountMinor`, carries `currency`. It must equal the profile currency; a mismatch gets 422 `currency_mismatch`.
    - **Why the lock:** it serializes with a currency change (F02, BR-F02-15) and with demo load and removal (F15, BR-F15-04, BR-F15-11), and it does not block the catch-up update of `last_catch_up_on`.

**Dates and times**

- **BR-F03-06** The form has a date and a time (hours and minutes) in the profile time zone.
    - **`occurredAt`:** that local date and time converted to UTC from the zone's offsets (`tzOffset` from `@date-fns/tz`), never from the machine's own zone, seconds set to zero (D-496).
    - **`occurredOn`:** the chosen date.
    - **Daylight saving (D-221):** a local time that does not exist (in a spring-forward gap) moves forward by the gap, so 02:30 becomes 03:30. A local time that occurs twice takes the earlier instant.
- **BR-F03-07** A new Transaction defaults to type expense, today's date, the current time rounded down to the minute, and no category (D-89).
- **BR-F03-08** The entry window (TIME-7) for a user-entered date runs from the recording date minus 10 days to the recording date, inclusive: 11 dates.
    - **In the browser:** the recording date of a new Transaction is today, from the device clock in the profile zone, and the date picker offers only those 11 dates.
    - **On the server:** the recording date is `createdAt` in the profile zone. A date outside the window gets 422 `date_out_of_window`.
- **BR-F03-09** `occurredAt` is never in the future (D-221).
    - **On create:** `occurredAt` is at most `createdAt` plus 5 minutes, and at most `ctx.now` (the request clock, P2, BR-P2-43) plus 5 minutes (D-494).
    - **On edit:** `occurredAt` is at most `ctx.now` (the request clock, P2, BR-P2-43) plus 5 minutes.
    - **In the form:** on today's date, a time later than now, to the minute in the profile time zone, gets "The time can't be in the future." (D-540).
    - **Refusal:** 422 `validation_failed` on `occurredAt`.
- **BR-F03-10** The server checks that `occurredOn` fits `occurredAt` (TIME-2, D-220). It must lie between the UTC date of `occurredAt` minus 12 hours and the UTC date of `occurredAt` plus 14 hours, the full range of real UTC offsets. Otherwise 422 `validation_failed` on `occurredOn`. The check does not use the current profile zone, so a time-zone change between an offline write and its sync cannot reject a correct row.
- **BR-F03-11** Date and time are editable only on rows whose source is `manual` and whose `demo` is false (D-221). On those rows:
    - **Changing the date:** re-checks the window against the original recording date (`createdAt` in the current profile zone).
    - **Changing only the time:** re-checks BR-F03-09 only.
    - **Keeping `occurredOn`:** no window check.
    - **What the fields show (D-238):** the date field shows the stored `occurredOn`, and the time field shows `occurredAt` in the profile zone. After a time-zone change the two can disagree; for example, row 26 reads 1 November with 12:00 pm in `America/Los_Angeles`. A new time is combined with the date shown. When only the time changes, the stored `occurredOn` is kept.

    Charges show "Auto" instead of a time (TIME-6).

**Text**

- **BR-F03-12** Payee, description and note follow root 6.7 (D-230):
    - trimmed and normalized to NFC;
    - control characters (U+0000 to U+001F and U+007F to U+009F) are refused, except that the note keeps line feeds, with CRLF normalized to LF; U+2028 and U+2029 are refused in the payee and description, and a note keeps them;
    - a lone surrogate is refused, and text of only whitespace and invisible characters, such as the zero-width space, counts as empty (D-498);
    - lengths count Unicode code points (`[...text].length` in the browser, `char_length` in Postgres);
    - an empty description or note is stored as null;
    - the payee keeps the case typed.

**Goal Transactions**

- **BR-F03-13** `goalId` must be one of the user's Goals. The composite foreign key (P2, BR-P2-06) turns any other id into 422 `parent_missing`.
    - **What the Goal accepts** follows its state (F06, BR-F06-11; D-29, D-678): an active, unlocked Goal takes every write; a completed or archived one takes only a new withdrawal; a locked one takes nothing here. Anything else, an edit or delete of an existing row included, is refused with 422 `goal_read_only` and `details: { goalId, state, locked }`.
    - **Moving between Goals:** an edit that moves a Transaction from one Goal to another needs both Goals active and unlocked.
    - **Demo Transactions stay with demo Goals (D-237):** a demo Transaction cannot move to a non-demo Goal (422 `validation_failed` on `goalId`, "Demo Transactions can only move between demo Goals."). Removing demo data therefore never changes the user's own Goals (F15).
- **BR-F03-14** A Goal's confirmed progress never goes below zero (D-223). Inside the write transaction, the handler does three things:
    1. Locks the Goal rows involved with `SELECT ... FOR UPDATE`, in id order when there are two.
    2. Computes each Goal's progress after the change.
    3. Refuses with 422 `validation_failed` on `amountMinor` if any would be negative.

    Two concurrent withdrawals therefore cannot both pass.

- **BR-F03-15** A contribution larger than all-time unallocated savings shows a warning in the dialog and is still allowed (D-102). The figure comes from F06's Goals summary. Golden: more than 89,363.00 warns; exactly 89,363.00 does not. On an edit only what it adds to Goals counts, by a change of amount or type, since the saved row is already in that figure (D-702); an edit that adds nothing never warns, even when unallocated savings are negative. Raising a contribution of 5,000.00 to 95,000.00 adds 90,000.00 and warns; a withdrawal turned into a contribution adds both amounts.

**Charges and demo rows**

- **BR-F03-16** A charge is a row whose source is `subscription`. Its editable fields are amount, category, payee, description and note (D-224); its type, date and time are fixed. Any accepted edit of a linked charge sets `edited` (D-270, D-606), even one that resends stored values, in the update's own statement, so a later Subscription change leaves it alone (F05, BR-F05-10 to BR-F05-14, BR-F05-26, BR-F05-29, BR-F05-30 and BR-F05-34). The dialog shows "Auto from Netflix", named from the row's `subscription.name` and linking to `/subscriptions?open=<id>` (D-586), or "From a deleted Subscription" when it is no longer linked (D-96).
- **BR-F03-17** Deleting a charge still linked to its Subscription runs three steps in one transaction (D-93, D-236):
    1. Lock the Subscription with `SELECT ... FOR UPDATE`.
    2. Delete the charge.
    3. Write the tombstone (`subscriptionId`, `dueOn`), which also raises the Subscription's version (D-607).

    Catch-up takes the same lock before it computes missing due dates (JOB-2, F05). A delete and a catch-up run therefore cannot interleave and recreate the charge.
    - **An unlinked charge:** a charge whose Subscription was deleted is deleted without a tombstone or lock.
    - **The charge is already gone (404):** a charge delete carries the cached `{ subscriptionId, dueOn }` as a hint, the one exception to BR-F03-19. If that Subscription still exists and the date is one of its due dates with no charge on it, the handler writes the tombstone, commits, and answers 204, so the delete counts as done (D-239, D-608). A date that already has its tombstone counts as done too; any other case is 404. A skip is therefore never lost when an end date removed the charge first and was later moved back.
    - **The Subscription is deleted meanwhile:** if the Subscription is gone when step 1 locks it, the handler re-reads the charge. Now unlinked, it is deleted without a tombstone. If it is gone too (F05, BR-F05-14 deleted it), the delete counts as done.

- **BR-F03-18** Demo rows are edited and deleted like other rows, apart from BR-F03-11 (date and time) and BR-F03-13 (no move to a non-demo Goal), and stay demo rows after an edit (F15).
- **BR-F03-19** The API never accepts `source`, `demo`, `edited`, `subscriptionId`, `dueOn`, `version` or `updatedAt` from the client, refusing each by name (a charge delete's hint is the one exception, BR-F03-17), and never accepts `createdAt` on an edit, so the window's anchor cannot move. Every create through this API has source `manual` and `demo` false.

**Creating**

- **BR-F03-20** `POST /api/transactions` carries the client id and an `Idempotency-Key`, and returns 201 with the row. An id that already exists for this user returns 200 with the existing row (API-5). The id is looked up right after the profile lock, before the currency, date and Goal checks, so a retry still gets its row after any of them has changed (D-493).
- **BR-F03-21** Save closes the dialog, shows "Transaction saved." and selects the new row when the filter shows it (BR-F03-73). "Save and add another" keeps the type, date and time, clears every other field, and focuses Amount.
- **BR-F03-22** If the new row does not match the current filter, the toast says "Saved. It's hidden by your filters." with Show, which clears the filters.

**Editing**

- **BR-F03-23** `PATCH /api/transactions/[id]` sends only the changed fields, with `If-Match`. When the date or the time changes, `occurredAt` and `occurredOn` are sent together; otherwise neither is sent. An edit with no field is refused (D-463), so Save with nothing changed closes the dialog and sends nothing (D-552). The server validates the merged row against every rule here. A confirmed edit closes the dialog and shows "Changes saved."
- **BR-F03-24** A 409 `version_conflict` opens the conflict view (OFF-7, BR-F03-78). Both versions appear side by side, with differences highlighted, and two actions:
    - **Keep mine:** resends the change against the current version.
    - **Keep theirs:** discards the change.

    Online saves and queued replays use the same view.

- **BR-F03-78** The conflict view (BR-P1-26, D-553) is a dialog titled "This Transaction changed on another device", with "Your version and the saved one are side by side, with the differences marked."
    - **Field descriptors:** Type, Amount, Payee, Category, Date, Time, Description and Note, in the dialog's order; the Goal in place of Payee, Category and Description on a Goal Transaction (D-713). Each shows as the panel words it: the amount unsigned in the profile's format, the date in F02's list day format, the time in the profile zone or "Auto" on a charge, and "None" for empty text.
    - **Columns:** "Field", "Yours" (the change over the row as the user opened it) and "Saved now" (`details.current`). A field that reads differently is tinted and marked "Differs".
    - **What Keep mine saves:** a line naming the fields the user changed, "Keep mine saves your change to Description and keeps the rest as it is saved now." ("your changes to Amount and Note" for more than one).
    - **Keep mine** resends the change at the saved version under a new idempotency key: another 409 shows the newer version, and any other refusal closes the view and shows in the dialog (flow 7.3). **Keep theirs** sends nothing, shows the saved row everywhere and closes the dialog. Closing the view without a choice goes back to the dialog with what was typed.
    - **For a delete (D-557):** the lead reads "It changed after you deleted it. Delete it anyway, or keep it as it is saved now.", the user's column is "When you deleted it" (the row as it was deleted), and the actions are "Delete anyway" and "Keep it" (BR-F03-26). There is no Keep mine line.
- **BR-F03-25** A 404 on an edit shows "This Transaction was deleted on another device." and the row leaves the list. A 404 on a delete counts as done, with no message (D-239).

**Deleting**

- **BR-F03-26** Delete first asks "Delete this Transaction?" in a confirm that shows the row as the list does (avatar, title, category with any description, day and time, signed amount) and says "It leaves your list now. You can undo for 5 seconds.", with Cancel, which has focus, and Delete (D-84). Delete removes the row from the screen at once and shows "Transaction deleted." with Undo for 5 seconds. The `DELETE` request, with `If-Match`, is sent when the 5 seconds end.
    - **From M5 (D-228, D-364):** the delete enters the write queue at once with a 5-second hold, so closing the tab does not cancel it, and nothing sends it early. Undo removes the item while it is still unsent. The toast closes when the item is sent, because the app closes it by its id even while the pointer is over it (P1, BR-P1-16; D-407).
    - **Before M5:** a timer in the tab holds the delete, so moving to another page keeps it, and closing the tab within the 5 seconds cancels it. The row stays out of every list once the server confirms, and its group's figures change when the lists reload (D-556).
    - **During the 5 seconds:** from M5 the deletion counts as a pending delete in the header (BR-F03-42). Before M5 the header changes once the delete is confirmed.
    - **409 after the window:** the conflict view opens (BR-F03-24, BR-F03-78). "Delete anyway" (Keep mine) deletes against the current version; "Keep it" (Keep theirs), or closing the view, brings the row back as it is saved now, selected (D-556).
    - **Other refusals after the window** (`goal_read_only`, the Goal floor):
        - **From M5:** the row reappears in place with "Not saved" and the reason, and its sync-panel item offers Retry and Discard (OFF-7; P1, BR-P1-25).
        - **Before M5:** the row reappears with a toast giving the reason.
    - **Network failure before M5:** the row reappears with "Couldn't delete. Check your connection and try again." Offline, the delete is still tried when the 5 seconds end, so it fails at once in this way rather than waiting (D-556).
    - **Queue order (from M5):** later items wait behind a held delete, for at most 5 seconds, so replay keeps creation order (OFF-5).
- **BR-F03-27** Deleting a row whose create is still queued: when the delete's hold ends, if the create was never sent, both are removed with every other queued item for the row, and no request is made. Once the create has been sent, the delete is sent after it (OFF-5; P1, BR-P1-15).

**Duplicate**

- **BR-F03-28** Duplicate, from the panel or the `D` key, opens the dialog as a new Transaction titled "Duplicate Transaction":
    - it copies the type, amount, category or Goal, payee, description and note;
    - date and time are now, and the id is new;
    - duplicating a charge or a demo row creates a manual, non-demo row.

    Duplicate is hidden for Transactions of a read-only Goal.

**List and order**

- **BR-F03-29** Order (D-218):
    - **Date sort:** `occurredOn`, then `occurredAt`, then `id`, all in the chosen direction (newest first by default).
    - **Amount sort:** `amountMinor`, then `occurredOn`, `occurredAt` and `id` in the same direction.

    Under category or payee grouping, rows order first by their group (BR-F03-55), then as above.

    Day groups therefore never interleave, even after a time-zone change. Cursors stay stable when rows are inserted (API-7), except under category or payee grouping, where a reorder ends them (BR-F03-57).

- **BR-F03-30** Pages hold 50 rows. The list behaves like this (D-36, D-171):
    - it keeps at most 5 pages in memory (`maxPages`) and reloads pages trimmed from the top through `prevCursor`, when the top of the list scrolls into view or from a "Load earlier" button above the first loaded row; when a press on it brings the first page, focus moves to that page's first row, as for Load more (D-535, D-581);
    - it is a React Aria GridList, not virtualized: 5 pages are 250 rows at most, so the browser lays them out, keeps group headers sticky, and holds the rows in view when pages are trimmed or reloaded;
    - scrolling near the end loads the next page, from a watcher of its own on the end of the list, because React Aria's load-more row watches the page's scroller, which here is the whole document (D-585). The watcher fires when the end of the list is within 1,000 px below the screen (D-620), so the rows are usually there before the user reaches them and no one has to press anything;
    - a visible Load more button after the last row does the same for keyboard and assistive-technology users (NFR-5), shows the only loading spinner while a page loads (D-585), and hides when there is no next page; when a press on it brings the last page, focus moves to that page's first row, so it is not lost with the button (D-535);
    - each load, from below or from above, announces "Loaded 50 more Transactions" in a polite live region, with the page's own count for a shorter last page ("Loaded 1 more Transaction") (D-530).
- **BR-F03-76** The page renders on the server with its first-screen reads prefetched for the URL's filter and hydrated (root 7.3, STATE-5): the first page of the list, the summary with `by=category,payee` (BR-F03-71), and the saved views.
    - **Filter counts and the histogram** load when their control opens (D-523), and only while it is open, kept fresh for 30 seconds (D-546).
    - **Payee suggestions** load once a logged-in page has rendered, so the first entry dialog has them at once.
- **BR-F03-31** Day grouping (BR-F03-55) shows sticky day headers by `occurredOn` (D-522): "Today"; "Yesterday · " followed by that day in the F02 day format ("Yesterday · Sun, 1 Nov"); or the F02 day format ("Sat, 31 Oct"; "Fri, 31 Oct, 2025" outside the current year). Every other grouping shows the day on each row instead, before the time: "Today · 11:40 am", or "Sat, 31 Oct · 11:50 pm" in the F02 day format (so yesterday reads "Sun, 1 Nov · 12:30 am"). A charge shows its day alone.
- **BR-F03-32** A row shows five things (D-528):
    - **Avatar:** the payee's initials (D-86), taken from the letters and digits of the payee: the first character of each of the first two words, or the first two characters of a single word, uppercase. With none, the category icon. Goal rows show the Goal's icon and color.
    - **Title:** the payee. Goal rows read "To Vacation" or "From Vacation".
    - **Subtitle:** a dot in the category's color (CAT-4), then the category label, then " · " and the description when there is one, then " · " and the time: "Food · Monthly groceries · 7:00 pm". Goal rows show the time alone.
    - **Time:** or "Auto" for charges; outside day grouping, the day and the time (BR-F03-31).
    - **Amount and badges:** the signed amount (D-231), then any badge: "Pending sync" or "Not saved".
    - **A row can be pressed**, so it shows a pointer and a hover fill, and the selected fill wins over the hover (D-624).

**Grouping**

- **BR-F03-55** `group` sets how the list is grouped: `day`, `category`, `payee` or `none` (D-445).
    - **Default:** `day` under the date sort, `none` under the amount sort. Choosing the amount sort while grouped by day switches to `none`.
    - **Day needs the date sort:** `group=day` with `sort=amount` is invalid (BR-F03-34).
    - **Day order:** day groups follow the rows' own order (BR-F03-29), so another day never splits a day group.
    - **Category and payee order:** groups run by weight, largest first, then by key. Weight is In + |Out| + |To Goals| of the group over the whole filter (TXN-5). Rows inside a group follow the chosen sort and direction; the direction never reverses the group order.
    - **Group keys:** the `occurredOn` date; the category key; or the payee lowercased with Postgres `lower()`, labeled with the payee of the group's last row in the date order of BR-F03-29. Under category and payee grouping, Goal rows group by `goal:<goalId>`, labeled with the Goal's name.
- **BR-F03-56** Group totals come with each page (D-445), so a header never depends on how many rows are loaded.
    - **The entries:** each page carries `groups`, one entry for every group with a row on that page: `key`, `label`, `count`, `inMinor`, `outMinor` and `toGoalsMinor`, over the whole filter's confirmed rows (TXN-6).
    - **`label`:** the display name of a payee or Goal group; null for day and category groups, which the client names itself.
    - **Sticky:** every group header, day, category or payee, stays at the top of the window while its rows scroll under it (D-532).
    - **No grouping:** with `group=none`, `groups` is empty.
    - **The header (D-522):** a group header shows its label and, at its end, its figures that are not zero, joined by " · ": "In ₹85,000.00 · Out ₹18,000.00". A positive To Goals reads "To Goals ₹2,000.00" and a negative one "From Goals +₹1,000.00"; a negative Out keeps its minus sign (TXN-7). Category and payee headers start the figures with the count, "4 · Out ₹6,220.00". A Goal group's label is the Goal's name with " (Goal)", "Vacation (Goal)". A group that spans two pages uses the entry of the page fetched last.
- **BR-F03-57** Under category or payee grouping, a write anywhere can reorder groups between two page loads (D-446).
    - **The fingerprint:** each page carries `order`: the first 16 hexadecimal characters of the SHA-256 of the filter's group keys, in their current order, joined by U+001F. A filter with no rows hashes the empty string, `e3b0c44298fc1c14` (D-474). It is null under day and no grouping, whose order never moves.
    - **The cursor:** next and previous cursors carry the fingerprint of the page they came from. If the order has changed since, the server answers with no items, no cursors and the new `order`.
    - **The client:** it keeps the `order` of the first page it loaded, apart from the pages, so trimming by `maxPages` never loses it. When a later page's `order` differs, it reloads the list from the first page and keeps the new `order`.

**Filters**

- **BR-F03-33** The committed filter lives in the URL (FIL-4) and is normalized before use:
    - parameters in a fixed order: `from`, `to`, `type`, `cat`, `goal`, `sub`, `src`, `min`, `max`, `q`, `sort`, `dir`, `group`;
    - lists sorted alphabetically and deduplicated, with literal commas;
    - amounts written with the currency's full decimals, such as `min=500.00`, `min=500` for JPY and `min=1.250` for KWD;
    - Goal and Subscription ids in lowercase, and `q` trimmed and in NFC (root 6.7);
    - defaults omitted (`sort=date`, `dir=desc`, the sort's default `group`, no dates for all time).

    The normalized object is the query key, so equivalent URLs share one cache entry. The same reader serves the page and the API: a page drops invalid parameters with the notice below, and an API route answers 400 `bad_request` naming them (D-457).

- **BR-F03-34** An invalid parameter is dropped and the page says "Some filters in this link weren't valid and were removed." (FIL-5), in a banner above the header totals with Dismiss, until it is dismissed or the filter changes (D-531). Invalid means any of:
    - an unknown type or category;
    - a malformed date, or one that does not exist, such as 2026-02-30;
    - `from` after `to` (both dropped), or only one of them (that one dropped);
    - `min` above `max` (both dropped);
    - an amount that does not parse in major units with `.`, has grouping signs, has more decimals than the currency allows, is zero, or exceeds MON-5;
    - a parameter given more than once;
    - a non-numeric `q` under 3 characters, any `q` over 100, or a `q` with control characters;
    - a `goal` or `sub` that is not a UUID;
    - an unknown `sort` or `dir`;
    - an unknown `group`, or `group=day` with `sort=amount`.

    A well-formed Goal or Subscription id that is not the user's simply matches no rows. An empty value, such as `cat=`, counts as absent and gives no notice, and names other than the filter and list parameters are ignored (D-458).

- **BR-F03-35** Text search (FIL-3):
    - **Text:** `q` matches the expression `coalesce(payee, '') || U+001F || coalesce(description, '') || U+001F || coalesce(note, '')`, case-insensitively as Postgres's `lower()` folds case (D-497), as a substring, over the user's own rows (FIL-3, D-48). Stored text never holds U+001F (BR-F03-12), and `q` may not contain control characters, so a match never spans two fields. `%`, `_` and `\` in `q` match literally.
    - **Numbers:** a numeric `q` also matches `amountMinor` exactly. A numeric `q` is one that the amount field would accept (BR-F03-04): digits, commas only in a valid thousands or Indian grouping, one `.`, and no more decimals than the currency allows.
    - **Short numbers:** a numeric `q` under 3 characters matches amounts only.

    Golden checks D, G and H.

- **BR-F03-36** `min` and `max` are inclusive bounds on `amountMinor`, given in major units with `.` (root 6.9). They apply to every type.
- **BR-F03-37** A category filter excludes Goal rows (FIL-6), and the filter control says so: "Category filters hide Goal Transactions." A Goal filter shows only that Goal's rows. A Subscription filter (`sub`, D-255) shows only that Subscription's charges; F05's View charges opens it, and its chip reads "Netflix charges".
- **BR-F03-38** The text box commits its draft 300 ms after typing stops (FIL-4). Enter, or clearing the box, commits at once. A draft with a control character, which a paste can bring, is not sent and says "Remove unsupported characters." (section 8). Typed Min and Max, and Custom's From and To, commit the same way and also at once when focus leaves the pair, and when the control closes or Show is pressed within the wait, so a typed value is never dropped; going from one box of the pair to the other waits (D-543, D-584).
- **BR-F03-39** Where filters appear (D-523):
    - **Desktop (768 px and wider):** the search box, then menus for Date, Type, Category, Amount and More, and the Group · Sort menu. Each change commits at once; no menu has a Done or Apply, and Escape, a press outside or the trigger closes it. The Date menu also closes when a preset or All time is chosen; Custom range keeps it open for its dates (D-587). A visit to a menu, or typing in the search box until it loses focus, is one history entry: the first change adds it and later ones replace it (D-547).
        - **Date:** the presets with their counts (BR-F03-59). Custom adds From and To date fields that commit 300 ms after typing stops, a two-month range calendar with future days disabled that moves a month at a time and sets the range once both ends are chosen (D-538, D-543), "<n> days · <m> Transactions" with the header's count.
        - **Type:** each type with its count.
        - **Category:** the expense categories, then the income categories under "Income", each with its count, and the line "Category filters hide Goal Transactions." (BR-F03-37).
        - **Amount:** "<n> Transactions" with the header's count; the histogram's bars (BR-F03-60), those inside the chosen range highlighted; a slider with two thumbs that stop on the histogram's edges and commits when a thumb is released, the lower thumb writing its edge as `min` (none at the first edge) and the upper thumb 1 minor unit below its edge as `max` (none at the last edge), the two thumbs staying at least one edge apart and a release that leaves the range as it was committing nothing (D-539); Min and Max fields in the user's format (BR-F03-04) that commit 300 ms after typing stops; the quick ranges (BR-F03-74); and Clear.
        - **More:** Source: "Any source", "Added by you" and "Subscription charges", each with its count.
        - **Group · Sort:** labeled with both, such as "Day · Newest first". It lists Day ("with day totals"), Category, Payee and "No grouping", then the four sorts (BR-F03-40), and stays open after each choice (D-529):
            - Newest first is `sort=date&dir=desc`, Oldest first `sort=date&dir=asc`, Largest first `sort=amount&dir=desc`, Smallest first `sort=amount&dir=asc`.
            - A sort change keeps a chosen grouping, except Day under an amount sort, which becomes no grouping; a grouping left at its sort's default follows the new sort's default (BR-F03-55), so "Day · Newest first" to Largest first reads "No grouping · Largest first", and back. Only a grouping that differs from its sort's default stays in the URL, so No grouping chosen under Newest first stays (`group=none`), while under an amount sort it is the default and a change back to Newest first reads "Day · Newest first".
            - Choosing Day under an amount sort switches to the date sort in the same direction: Largest first becomes Newest first, Smallest first Oldest first.
    - **Phones:** "Filters" with the number of active chips, such as "Filters (2)", opens a sheet: chips for the date presets and Custom range, Type and Category, then the amount block, then Source. Custom range shows From and To over a one-month range calendar, which set the draft's dates (D-523).
        - Changes stay a draft until "Show <n> Transactions" applies them, with one URL change. `n` comes from the summary of the draft, and the amount block's histogram from the draft, both 300 ms after its last change; at zero the button reads "No matches". Until the summary answers it reads "Show Transactions" with a spinner and waits; offline, or when the summary request fails while online, it reads "Show Transactions" and applies at once (D-545, D-588).
        - "Clear all" clears the draft's dates, types, categories, amount and source, and Date reads All time again; the search, a Goal and a Subscription stay (D-544). A custom range from a link opens on Custom range.
        - The Category chips carry the line "Category filters hide Goal Transactions." (BR-F03-37).
        - The Group · Sort menu stays beside the search box.
    - **Everywhere:** active filters show as removable chips, each named "Remove <label>" for assistive technology, with Clear all. A chip's label is:
        - a date preset's name, or "5 Oct to 20 Oct" for a custom range (F02 short date);
        - a type's or a category's label;
        - "₹1,000 to ₹2,500", "From ₹1,000" or "Up to ₹2,500" for amounts, in the user's format, with decimals only when the amount has a fractional part, never a quick range's name, so one URL reads the same before and after the histogram loads (D-614);
        - a source's label; "Netflix charges" for `sub`, the name read from `GET /api/subscriptions` while a `sub` filter is on, and "Subscription charges" while that read loads or fails or when the id is not in it, as for a deleted Subscription; the Goal's name for `goal`, read from `GET /api/goals` while a `goal` filter is on, and "Goal" while that read loads or fails or when the id is not in it (D-541);
        - the search text in quotes, “swiggy”.
    - **The search box:** the placeholder "Search payee, note or amount" and a `/` key hint. Esc clears the draft and leaves the box.
- **BR-F03-40** Sort options are Newest first (the default), Oldest first, Largest first and Smallest first.

**Header totals**

- **BR-F03-41** The header shows Count, In, Out and To Goals for the committed filter (D-82), from `/api/transactions/summary`. That endpoint uses the same filter-to-SQL function as the list (FIL-2) and counts confirmed rows only (TXN-6). Negative figures show a minus sign (TXN-7).
- **BR-F03-42** Pending changes that match the filter add an annotation beside each figure they move:
    - **The figures:** "+300.00 pending" or "−300.00 pending" for money, "+1 pending" for the count.
    - **The deltas:** a pending create adds its row; a pending edit adds the difference between old and new; a pending delete subtracts its row.
    - **Lifetime:** the annotation stays until the summary refetches after the sync (OFF-6).
- **BR-F03-43** Matching pending rows to the filter uses one shared module, `matchesFilter(row, filter)`. It mirrors the SQL predicate rule for rule, folds case as Postgres does (D-497) and builds the same search string as BR-F03-35. The golden list checks run against both. It is used only for pending rows, never for confirmed figures.
- **BR-F03-58** The summary also gives a date span and, on request, breakdowns (D-447).
    - **The date span:** `firstOn` and `lastOn`, the earliest and latest `occurredOn` of the filter's confirmed rows, or null when there are none. These come from `rollup`'s `bounds`.
    - **Breakdowns:** `by` takes a comma list of `category` and `payee`, and the answer gains `byCategory`, `byPayee` or both. An empty `by`, an unknown value or a repeated value gets 400 `bad_request`.
    - **Each breakdown:** at most 6 groups whose Out is above zero, ordered by Out, largest first, then by key. Each has `key`, `label`, `count` (its expense and refund rows) and `outMinor`.
    - **Its rows:** the filter's expense and refund rows. A `type` filter narrows them to the expense and refund types it holds, which may be none (D-480).
    - **Keys and labels:** as BR-F03-55 and BR-F03-56. A payee group's label is the payee of its newest expense or refund row, since only those rows enter a breakdown, so it can differ from the label the list gives the same group. Income and Goal rows never enter a breakdown.

**Filter counts and the amount histogram**

- **BR-F03-59** `GET /api/transactions/facets` counts the filter's confirmed rows per option of four fields, so each filter control shows what picking an option gives (D-448).
    - **`type`:** every TXN-1 type.
    - **`category`:** every key in CAT-2 and CAT-3. Goal rows have no category, so no category key counts them.
    - **`date`:** every preset key of section 3 except `custom`, with dates from today in the profile zone (TIME-5).
    - **`source`:** `manual` and `subscription`.
    - **Each field ignores its own filter.** The type counts apply every filter except `type`, and so on. Every option appears, zero counts included.
    - **No counts** for `goal`, `sub`, `min`, `max` or `q`. The amount control reads the histogram instead.
    - **One statement**, through the filter-to-SQL module (FIL-2).
- **BR-F03-60** `GET /api/transactions/amount-histogram` buckets the amounts of the confirmed rows that match every filter except `min` and `max` (D-449). It returns `{ edges, counts, currency }`.
    - **The series:** 100, 125, 160, 200, 250, 315, 400, 500, 630 and 800, each times a power of ten, keeping only whole numbers of minor units. So the series runs 1, 2, 4, 5, 8, 10, 16, 20 and on.
    - **The edges:** the first edge is the largest series value at or below the smallest amount. The last is the smallest series value above the largest amount.
    - **Thinning:** if that gives more than 40 buckets, the series becomes 100, 160, 250, 400 and 630; if still more than 40, it becomes 100, 200 and 500.
    - **The counts:** bucket `i` counts amounts from `edges[i]`, inclusive, up to `edges[i + 1]`, exclusive. `counts` therefore has one entry fewer than `edges`.
    - **No rows:** both arrays are empty.
    - **Integers only:** edges and comparisons never use a float (MON-1).
- **BR-F03-74** The Amount control offers up to 4 quick ranges, worked out on the device from the histogram's answer, so they follow every other filter (D-524).
    - **Quartile edges:** for k = 1, 2 and 3, the first edge `edges[i]` with i ≥ 1 for which 4 × (`counts[0]` + … + `counts[i − 1]`) ≥ k × the row count. Equal edges merge into one.
    - **The ranges:** below the first quartile edge, between each pair of quartile edges, and from the last one up. Each runs from its lower edge, inclusive, to 1 minor unit below the next edge; the first has no lower bound and the last no upper bound. A range that holds no rows is dropped.
    - **Labels:** "Under ₹400", "₹400 to ₹800" and "₹2,500 and over", in the user's format, with decimals only when the amount has a fractional part.
    - **None** show with fewer than 4 rows, or with fewer than 2 ranges left.
    - **Choosing one** sets its bounds as `min` and `max`, clearing the one it lacks, and commits, or on phones changes the draft. The quick range equal to the current `min` and `max` shows pressed.
    - **Integers only:** every comparison is in minor units (MON-1).

**Payee suggestions**

- **BR-F03-44** `GET /api/payees` returns up to 200 payees used in the last 365 days, by `occurredOn`: from today minus 364 days to today, both inclusive (D-481).
    - grouped case-insensitively and shown in their most recent spelling;
    - ordered by count, then by last use, then by key in code point order;
    - each with its last type and last category, and `lastExpense`: its newest expense in those 365 days (by `occurredOn`, then `occurredAt`, then id) as `{ amountMinor, category }`, or `null` when it has none (D-451). F05's Add uses it (BR-F05-24).

    The answer carries `currency` (API-6) and `categories`: every category used by an income, expense or refund row in those 365 days, with its row count, ordered by count, then by key (D-451). The entry dialog orders its category choices by it.

    The answer is persisted for offline use (STATE-3).

- **BR-F03-45** The payee field filters that list on the device (D-225). From the first character it suggests up to 8 payees that start with the typed text, or that have a word starting with it, case-insensitively as Postgres folds case (D-497).
    - **The list:** focused while empty, it shows "Recent and frequent", the first 5 payees of BR-F03-44's order; while typing, "Matches". Each suggestion shows its avatar (BR-F03-32), the payee, its last category's label and the payee's own count, "Food · 4 times". When no suggestion equals the typed text, compared as `lower()` compares, a last option reads "Use “Swigg” as a new payee". The list ends with the hint "Up and down to choose · Enter to select · Esc to close".
    - **Filling in the category (D-89, D-225):** choosing a suggestion fills the payee and, when that payee's last category is valid for the current type, sets the category, replacing one already chosen, with the hint "From your last Swiggy Transaction" under the category. Otherwise the category is left as it is.
    - **The hint goes** when the user picks a category by hand, or when a type change clears the category (BR-F03-02).
- **BR-F03-61** `GET /api/payees?q=` searches the same 365 days on the server, for payees beyond the 200 on the device (D-451).
    - **Matching:** as BR-F03-45: the payee starts with `q`, or has a word starting with it, case-insensitively. A word starts after a space. `%`, `_` and `\` in `q` match literally. One shared function, `payeeMatches`, states the rule for the device, and the server's SQL mirrors it (D-481).
    - **The answer:** at most 8 payees, in BR-F03-44's order and item shape, without `categories`.
    - **`q`:** 1 to 80 characters after BR-F03-12's trimming, without control characters; otherwise 400 `bad_request`.
    - **When:** online only, when the device list gives fewer than 8 suggestions, 300 ms after typing stops (as FIL-4).
    - **Merging:** device suggestions come first, then server ones whose `lower()` payee is not already listed, up to 8 in all.
- **BR-F03-62** `GET /api/payees/history?payee=<payee>&months=<n>` describes one payee's recent rows (D-450).
    - **The rows:** income, expense and refund rows whose `lower()` payee equals `lower(payee)`, as BR-F03-55 groups them, and whose `occurredOn` runs from today minus `n` calendar months to today, both inclusive, with today in the profile zone (TIME-5). A month end clamps as date-fns `subMonths` does: 2026-05-31 minus 3 months is 2026-02-28.
    - **The answer:** `{ count, inMinor, outMinor, usualDay, currency }`. `inMinor` is Σ income; `outMinor` is Σ expense − Σ refund (TXN-5).
    - **`usualDay`:** the median day of the month of those rows' `occurredOn`, taking the lower middle value for an even count. Null with fewer than 2 rows.
    - **`months`:** `1` to `12`, written as digits with no leading zero, default 3. An empty or repeated `months` gets 400 (D-482).
    - **`payee`:** 1 to 80 characters after BR-F03-12's trimming, without control characters. Otherwise, or with a bad `months`, 400 `bad_request`. A payee with no rows answers a count of 0, zero sums and a null `usualDay`.

**Pending, rejected and conflicting rows**

- **BR-F03-46** Pending rows (D-226):
    - **Creates:** those that match the filter appear in a "Waiting to sync" group above the first page, newest first, whatever the sort.
    - **Edits:** shown in place, with the new values and "Pending sync".
    - **Deletes:** hidden.
- **BR-F03-47** Rejected or conflicting rows show "Not saved" with the reason. Selecting one opens its item in the sync panel (OFF-7). A rejected create stays in the waiting group with "Not saved".

**The dialog**

- **BR-F03-48** The entry dialog is a bottom sheet on phones, below 768 px (D-512, D-525).
    - **Titles:** "New Transaction", "Edit Transaction" or "Duplicate Transaction".
    - **Fields, in order:** Type (Expense, Income, Refund, To Goal, From Goal), Amount (focused), Payee or Goal, Category (not for Goal types), Date and time, Description (not for Goal types), Note (behind "Add a note" until used).
    - **Type on an edit:** the other group's types show disabled (BR-F03-02). A caption explains it: "To change this into a Goal Transaction, delete it and add a new one.", or on a Goal Transaction "A Goal Transaction can switch between To Goal and From Goal."
    - **Type on a new Transaction:** between a Goal type and another, the fields that no longer apply are hidden and never sent. What they held is kept while the dialog is open, and shows again if the type goes back.
    - **A charge** shows no Type control. In its place: "Auto from Netflix. Its type, date and time are fixed; editing it stops the Subscription from changing this charge.", with "Netflix" linking to the Subscription, or "From a deleted Subscription. Its type, date and time are fixed." when it is unlinked (BR-F03-16).
    - **Hints:** Description "Shown under the payee in your list."; Note "Only shown in the details. Line breaks are fine."
    - **Counters:** the payee's from 61 characters ("61 / 80"), the description's from 91 ("91 / 120"), and the note's always ("0 / 500").
    - **Buttons:** Save; "Save and add another" on a create or a duplicate; Cancel on desktop only, where the footer also shows "Ctrl Enter to save" ("⌘ Enter to save" on macOS); and on an edit, Delete, which opens the confirm over the dialog: Cancel goes back to the dialog with what was typed, and Delete closes the dialog without the discard question and deletes with Undo (BR-F03-26, D-556). Duplicate lives in the panel (BR-F03-72).
    - **Opened from:** the header's Add, the phone's Add tab, the palette (F13), the `N` shortcut, `new=1`, empty states, and the panel's Edit and Duplicate. One dialog serves every logged-in page; on the Transactions page the page answers a create with BR-F03-21 and BR-F03-22, and elsewhere a create shows "Transaction saved." (D-548).
- **BR-F03-49** Closing with unsaved changes asks "Discard changes?", explains "What you've typed here won't be saved.", and offers Discard and Keep editing. A link in the dialog, a charge's Subscription or "Create a Goal first", closes it and leaves without asking, unless it opens in a new tab (D-715).
- **BR-F03-50** Read-only parts:
    - A charge's fixed fields show as text.
    - A Transaction of a read-only Goal opens read-only with the reason, for example "Vacation is completed, so its Transactions can't be changed." A Transaction carries its Goal's name but not its state or lock, so these come from `GET /api/goals` (D-696). While that read loads or fails, the Transaction's actions stay, and the server decides.
    - A Transaction whose Goal turns out to be read-only while its edit is open, from that read or a refused save, makes the dialog read-only: the reason at the top, every field disabled, and Close, which takes focus, as the only button. Closing it never asks (D-715).
    - After a refusal about a Goal, on a save or a delete, the Goals are read again.
- **BR-F03-51** The Goal picker lists active, unlocked Goals with their progress, in F06's order (BR-F06-35). For From Goal it lists those with money in them, then completed and archived Goals with money in them. With no Goal to list: "Create a Goal first" with a link to `/goals`.
    - **Each choice** shows the Goal's icon, "Vacation · 16.7%" and, for To Goal, "₹6,250.00 a month to make March" for a `monthly` Goal (F06, BR-F06-16), else "₹90,000.00 to go" or "Target reached"; for From Goal, "₹5,000.00 in it".
    - **On an edit** the Transaction's own Goal is always listed, and the others only when the Transaction can move there: completed and archived Goals are left out (BR-F03-13), and for a demo Transaction the user's own Goals (D-237, D-714).
    - **A chosen Goal the type does not list,** such as an empty one after From Goal, counts as none chosen, and shows again if the type goes back. An edit that keeps its Goal is never refused by the form.
    - **While the Goals load,** a skeleton; when they fail, "Goals could not be loaded." with Retry, which is left out offline.
- **BR-F03-75** The dialog's choices (D-525):
    - **Category:** tiles with each category's icon and label. They show the type's 7 most used categories, ordered by `/api/payees`'s `categories` (BR-F03-44) and then by CAT order, plus the chosen category when it is not among them. "+ N more" adds the rest after the 7, in CAT order, where a category chosen stays put, and "Show fewer" hides them again (D-550).
    - **Date:** a button reading "Today, 2 Nov", "Yesterday, 1 Nov", or the F02 day format, which opens a calendar where only the window's dates are enabled (BR-F03-08, BR-F03-11).
        - On a create, the field's hint is "Today or one of the 10 days before." and the calendar's note "You can choose today or one of the 10 days before. Arrow keys move, Enter picks."
        - On an edit, the calendar's note names the row's own window: "You can choose a date from 6 Oct to 16 Oct. Arrow keys move, Enter picks." The calendar enables that window and the stored date, which after a time zone change can sit a day outside it, and the field has no hint (D-555).
    - **Time:** a time field in the profile's hour cycle (F02, BR-F02-19). A time later than now on today gets "The time can't be in the future." (BR-F03-09, D-540), and an emptied one "Enter a time." (D-549).
    - **A charge or a demo row** shows its date as text in F02's list day format, "Mon, 5 Oct", also for today and yesterday (BR-F03-11, D-555). A charge shows "Auto" in place of the time (BR-F03-16), and a demo row its time as text.
- **BR-F03-77** The dialog's behavior (D-551):
    - **Unsaved changes** are any field that differs from where it started, the date and time included. After "Save and add another", the kept type, date and time are the new start.
    - **The date window** and the default date and time are taken when the dialog opens. Save checks the date against today's window and the time against now, so a dialog left open past midnight refuses a date that has left the window with "Choose today or one of the 10 days before."
    - **The amount** is re-formatted with grouping on blur when it reads as a number (BR-F03-04).
    - **The payee's list** opens on focus. Choosing "Use “X” as a new payee" keeps the text and leaves the category as it is.
    - **A refusal's field messages** move focus to the first field with one.
    - **The footer** shows Cancel and the save hint from 768 px, where the dialog stops being a bottom sheet. The hint reads "⌘ Enter to save" on macOS.

**Keyboard**

- **BR-F03-52** Shortcuts run through TanStack Hotkeys (D-171) and do nothing while a text field has focus, except Ctrl or Cmd+Enter in the dialog. Dialogs, held keys and the single-key switch follow NFR-13. The list has no type-to-find, so a letter on a focused row is only ever a shortcut; the search box finds a payee (D-536). Enter, `E`, `D` and Delete do nothing on a Transaction of a read-only Goal (BR-F03-50).

    | Key                 | Where              | Does                                                                                                    |
    | ------------------- | ------------------ | ------------------------------------------------------------------------------------------------------- |
    | `N`                 | Any logged-in page | Opens a new Transaction                                                                                 |
    | `/`                 | Transactions       | Focuses the search box                                                                                  |
    | Ctrl or Cmd+Enter   | Dialog             | Saves                                                                                                   |
    | Esc                 | Dialog             | Closes, with BR-F03-49                                                                                  |
    | Arrow keys          | List               | Select the next or previous row, and the panel follows (GridList); below 1180 px they only move (D-554) |
    | Enter or `E`        | List or panel      | Opens the selected row in the edit dialog                                                               |
    | Delete or Backspace | List or panel      | Deletes the selected row, after the confirm, with Undo (BR-F03-26)                                      |
    | `D`                 | List or panel      | Duplicates the selected row                                                                             |
    | Esc                 | List or panel      | Clears the selection and closes the drawer                                                              |

**Deep links**

- **BR-F03-53** `txn=<id>` selects that Transaction (BR-F03-73) and shows it in the panel, which is the drawer below 1180 px (D-229).
    - **A row outside the loaded pages** is loaded alone through `GET /api/transactions/[id]`.
    - **A 404** for a row the page has not shown shows "We couldn't find that Transaction." and removes `txn` by replacing the URL; a row it has shown follows BR-F03-73 (D-554).
    - **A failed load** shows "This Transaction could not be loaded." in the panel with Retry (D-554).
    - **`new=1`** opens an empty entry dialog, and closing it removes the parameter by replacing the URL.

**The panel**

- **BR-F03-70** The panel sits beside the list (D-520).
    - **From 1180 px wide:** the page has two columns, the list and a sticky panel 320 to 400 px wide, always shown. The panel is never taller than the screen: its frame stays put, its content scrolls inside it with the thin scrollbar, and its header, "Transaction" with Close details, stays pinned while it does (D-621).
    - **Below 1180 px, phones included:** the panel shows only while a row is selected, as a drawer from the right edge, at most 420 px wide and full width on phones, over a scrim. Close, Esc or a press on the scrim clears the selection.
    - **No row menu:** a row has no ⋯ menu. Edit, Duplicate and Delete live in the panel at every width.
    - **Loading:** skeleton lines until its data arrives.
- **BR-F03-71** With no row selected, the panel shows the summary of the committed filter. While it loads, the panel shows its fixed words, "This list", "Out by category", "Top payees by Out" and the hint, with bars where the figures go, in the same rows, so nothing moves when it arrives.
    - **The request:** the header totals (BR-F03-41) and the panel share one summary request, with `by=category,payee` (BR-F03-58).
    - **The heading:** "This list", then "14 Transactions" ("1 Transaction" for one), then the span from `firstOn` to `lastOn` in the F02 short date format, "1 Oct to 31 Oct" (a year shows outside the current year, as that format adds it), or the one date when they are equal, left out when there are no rows.
    - **"Out by category":** each `byCategory` entry as its category tag, a bar in the category's color whose length is its Out against the largest, and its Out. Each category is a button that toggles it in the Category filter (D-623): the committed categories gain it, or lose it when they already hold it, with a history entry, and a category the filter holds reads as pressed. The whole row presses it.
    - **"Top payees by Out":** the first 4 `byPayee` entries, each with its avatar, label, count and Out.
    - **Empty parts** are left out. The panel ends with the hint "Select a Transaction to see it here. Up and down arrows move, Enter opens."
- **BR-F03-72** With a row selected, the panel shows it.
    - **While it loads or fails alone:** "Transaction" and Close ("Close details") stay above the skeleton lines or the failure line with Retry (D-582).
    - **The top:** "Transaction" and Close ("Close details"); the avatar (BR-F03-32), the title and the description; the signed amount (D-231) with its badge, if any.
    - **Details:** Type; Category, or for Goal rows the Goal, linking to `/goals?open=<id>` (D-696); Date, F02's list day header options with `year: 'numeric'` always, then " · " and the time, "Mon, 19 Oct, 2026 · 10:15 pm" in `en-IN`, whose own pattern puts a comma before the year (D-555), or " · Auto" for a charge; Source, "Demo data" for any demo row, else "Added by you", "Auto from Netflix" linking to the Subscription as BR-F03-16 says (D-586), or "From a deleted Subscription"; Note, or "None".
    - **Payee history:** for income, expense and refund rows, "Swiggy in the last 3 months" from `/api/payees/history?months=3` (BR-F03-62), reading "4 Transactions · ₹3,290.00 · usually around the 3rd".
        - The amount is `outMinor` on an expense or refund row and `inMinor` on an income row.
        - The usual day, an English ordinal, shows only when `usualDay` is not null.
        - The box is left out with a count of 0, offline, or when the request fails.
    - **Actions:** Edit, Duplicate and Delete, then the hint "E to edit · D to duplicate · Delete to delete · Esc to close". Edit and Duplicate open the dialog (BR-F03-48, BR-F03-28); Delete deletes with Undo (BR-F03-26). A Transaction of a read-only Goal shows the reason (BR-F03-50) in place of Edit, Duplicate and Delete.
- **BR-F03-73** One row at a time can be selected (D-521).
    - **Selecting:** by pointer, by tap, or by the arrow keys in the list. A selected row is highlighted and shown in the panel, and a press on it again keeps it selected.
    - **Below 1180 px (D-554):** the arrow keys only move between rows, since the drawer takes focus; Enter, Space, a click or a tap selects the row and opens the drawer.
    - **The URL:** selecting writes `txn=<id>`, and clearing it removes `txn`, both by replacing the URL, so no history entry is added.
    - **Clearing:** Esc, Close, the drawer's scrim, or the row's delete.
    - **After a save:** a plain Save of a new Transaction that the filter shows selects it. An edited row stays selected, even when the edit takes it out of the filter, until the selection is cleared.
    - **Across changes:** a filter change, Clear all or applying a view keeps `txn` and the panel. The arrow keys move from the focused row in the list; a selected row outside the list keeps the panel until another row is selected.
    - **A row that leaves the loaded pages** after a refetch is loaded alone (BR-F03-53). A 404 then shows "This Transaction was deleted on another device." and clears the selection (BR-F03-25).
    - **Undo** of a delete brings the row back selected, and so does "Keep it" in the conflict view (D-556). A delete confirmed from the keyboard moves focus to the next row, or the one before when it was the last, and selects nothing.
    - **Pending, rejected and conflicting rows (M5):** a pending row shows in the panel with "Pending sync" and no payee history, and a pending create writes no `txn`, since the server has no row for it yet. Selecting a rejected or conflicting row opens its sync-panel item instead (BR-F03-47).

**Saved views**

- **BR-F03-63** Each user keeps up to 20 saved views beside one built-in view (D-452).
    - **All Transactions:** built in and defined in code: all time, newest first, grouped by day. It always comes first, is never stored, and can't be renamed, updated or deleted.
    - **The limit:** a 21st create gets 422 `limit_reached`. A create takes a per-user transaction-level advisory lock before it counts, so two creates at once can never pass 20.
    - **Names:** BR-F03-12's text rules, 1 to 40 characters. Unique per user by `lower()`, backed by a unique index, and never "All Transactions" in any case. A taken name gets 422 `validation_failed` on `name`, also when two writes race for it.
    - **Create check order:** first the existing id (API-5), so a retried create returns 200 with its view even at 20 views or with a name now taken; then the shape and the currency (BR-F03-64), the id's time (BR-P2-20), the limit and the name. At the limit the id is read again after the lock, since the request that held it may have created this view (D-495).
    - **Order:** All Transactions, then saved views by `createdAt`, then `id`. Views can't be reordered.
    - **Online only:** every write (create, update, rename, delete) needs a connection and never enters the write queue (P1). Offline, these controls are disabled with "You are offline. Connect to save."
- **BR-F03-64** The server checks a view's `filter`, `sort`, `dir` and `group` by BR-F03-34's rules, but refuses instead of dropping: 422 `validation_failed`, with the field path, such as `filter.cat` (D-452).
    - **The keys:** `range` (a preset key), `from` and `to` (dates), `type` (an array of TXN-1 types), `cat` (an array of category keys), `goal` and `sub` (one UUID each), `src` (`manual` or `subscription`), `minMinor` and `maxMinor` (integers from 1 to the MON-5 maximum, `minMinor` at most `maxMinor`) and `q` (BR-F03-34's rules). Any other key is refused.
    - **Dates:** `range` together with `from` or `to`, or a `range` of `all` or `custom`, is refused, and so is `from` after `to` or only one of them.
    - **Lists:** stored sorted and deduplicated; an empty list is stored as absent.
    - **Currency:** a write whose `filter` holds `minMinor` or `maxMinor` carries `currency` and reads the profile `FOR KEY SHARE` first, as BR-F03-05 does. A mismatch gets 422 `currency_mismatch`. A currency change removes both bounds from every view (F02, BR-F02-15).
    - **Ids that later disappear:** a Goal or Subscription id stays in the view, which then matches no rows for it (BR-F03-34).
- **BR-F03-65** Choosing a view applies it (D-453, D-454).
    - **The URL:** its `filter`, `sort`, `dir` and `group` replace the URL's, with a new history entry, and `view=<id>` marks it selected. A `range` becomes that preset's explicit dates for today in the profile zone (TIME-5, D-227), so "Last month" always shows the month before the current one.
    - **No `view`:** All Transactions is selected.
    - **An unknown `view`:** once the views list has loaded, an id that is not in it is removed by replacing the URL, without a notice, and All Transactions is selected. Until the list loads, the id stays.
    - **Queries:** the list, header and counts follow the URL's filter alone. `view` never enters a query key.
- **BR-F03-66** The selected view is edited when the URL's normalized filter, `sort`, `dir` or `group` differs from the view's, with its `range` resolved for today (D-454).
    - **The bar (D-526, D-558):** the views show as pills, All Transactions first, and the selected one is filled. The pills are one Tab stop, moved through with the arrow keys. Pressing the selected pill while it is edited applies its view again, and otherwise does nothing.
    - **The label:** "Food last month · edited".
    - **All Transactions edited:** offers "Save as view" and "Revert", which applies All Transactions again.
    - **A saved view edited:** offers "Update view" and "Revert" (D-454). Revert applies the view again (BR-F03-65).
    - **Nothing edited:** a "+ Save view" button shows the hint "Change a filter, then save it as a view." as a toast and saves nothing.
    - **Why a write is disabled (D-558):** offline or at 20 views, one line under the bar gives the reason, and the disabled button reads it as its description.
- **BR-F03-67** "Save as view" creates a view from the URL and selects it, with "Saved as a new view." (D-453).
    - **Dates:** dates equal to a preset's dates for today in the profile zone are saved as that preset's `range`; other dates as `from` and `to`; all time as neither.
    - **The name:** the active filter chips' labels, in the chips' order (BR-F03-39), joined by ", ", such as "Last month, Food", or "My view" with no chip. If that name is taken, compared as Postgres's `lower()` compares it, which is how the unique index does (D-497), " 2", " 3" and so on are added, taking the first free one. A chip label that is blank is no chip, and with none left the name is "My view". The base is cut so the whole name fits 40 characters. If the server still answers 422 on `name`, because the list on the device was stale, the next suffix is tried, under the same id with a new idempotency key, up to 5 names in all; then the server's message shows (D-559).
    - **At 20 views:** the button is disabled with "You have 20 views. Delete one to save another."
- **BR-F03-68** "Update view" saves the URL's filter, `sort`, `dir` and `group` into the selected view with BR-F03-67's date rule, through `PATCH` with `If-Match`, then shows "View updated." A `PATCH` must carry all four of these together or none of them; a partial set, or a body with neither `name` nor the four, gets 422 `validation_failed`.
- **BR-F03-69** A selected saved view has a menu, "View options", with Rename and Delete (D-452, D-558).
    - **Rename:** a dialog, "Rename view", with the name field. Save checks the name by BR-F03-63's rules, against the user's other views too, then on each change; the same name closes it with no request (D-559). Save sends `{ name }` with `If-Match`, then "View renamed."
    - **Delete:** asks "Delete “Food last month”?" with "Your Transactions stay as they are." and Delete or Cancel. `DELETE` with `If-Match`, then "View deleted." The URL keeps its filter and loses `view`, so All Transactions is selected, edited when the filter differs from its defaults.
    - **409 `version_conflict`:** "This view changed on another device. Try again." The views list reloads. In the Rename dialog the line shows in the dialog, which stays open with the name typed, so Save again uses the reloaded version (D-559).
    - **404:** on a rename or update, "This view was deleted on another device." and the views list reloads, which drops the view from the URL (BR-F03-65); the Rename dialog closes. On a delete it counts as done.
    - **No answer:** "Your change wasn't saved. Try again." Every view write is sent even offline, so it fails at once instead of waiting (D-559).

**Bulk delete (Stretch)**

- **BR-F03-54** With `transactions.bulkDelete` on, the list gains a Select mode, which replaces the single selection while it is on and clears `txn`. Up to 100 loaded rows can be selected, and "Delete 12" deletes them with one Undo.
    - **The request:** one `POST /api/transactions/bulk-delete` with `{ items: [{ id, version }] }`, which is all or nothing.
    - **A version mismatch:** any mismatch returns 409 `version_conflict` listing the ids, and nothing is deleted.
    - **Per row:** BR-F03-13, BR-F03-14 and BR-F03-17 apply to each row. The handler first collects every Goal and Subscription involved, then locks them in SRV-7 order (Goals, then Subscriptions, each in id order), and only then deletes the rows.

## 5. Calculations

**Header totals** (TXN-5, over confirmed rows that match the filter)

```text
Count     = number of rows
In        = Σ income
Out       = Σ expense − Σ refund
To Goals  = Σ goal_contribution − Σ goal_withdrawal
```

Every check in [03-golden-dataset.md, Transactions list checks](../03-golden-dataset.md#transactions-list-checks) must hold. For example:

- **Check A**, `from=2026-10-01&to=2026-10-31`, gives 14 rows, In 85,000.00, Out 31,168.00 and To Goals 7,000.00.
- **Check I** gives Out 18,420.00, with the pending P1 shown as "+300.00 pending" beside Out.

**Amount parsing** (locale per F02)

| Typed         | Profile (`numberLocale`, currency) | `amountMinor`                            |
| ------------- | ---------------------------------- | ---------------------------------------- |
| `1,240.50`    | IN (`hi-IN-u-nu-latn`, INR)        | 124050                                   |
| `1240.5`      | IN                                 | 124050                                   |
| `1,23,456.50` | IN                                 | 12345650                                 |
| `1.234,50`    | DE (`de-DE-u-nu-latn`, EUR)        | 123450                                   |
| `12,5`        | DE                                 | 1250                                     |
| `12.50`       | DE                                 | refused: Use , for decimals, like 12,50. |
| `12,50`       | US (`en-US-u-nu-latn`, USD)        | refused: Use . for decimals, like 12.50. |
| `1240`        | JP (`ja-JP-u-nu-latn`, JPY)        | 1240                                     |
| `1240.5`      | JP                                 | refused: no decimals                     |
| `1.25`        | KW (`en-KW-u-nu-latn`, KWD)        | 1250                                     |
| `0.004`       | KW                                 | 4                                        |

**Entry window.** Recorded on 2026-10-16, the allowed dates are 2026-10-06 to 2026-10-16. An edit two months later can still move the date only within that range.

**`occurredOn` check** (BR-F03-10). Row 26 has `occurredAt` 2026-10-31T19:00:00Z.

- Minus 12 hours is 07:00 UTC on 31 October; plus 14 hours is 09:00 UTC on 1 November.
- So 2026-10-31 and 2026-11-01 are both accepted, and the stored 2026-11-01 passes.

**Goal floor** (BR-F03-14)

- Vacation's progress is 5,000.00, so a 6,000.00 withdrawal is refused: "You can take out at most 5,000.00 from Vacation."
- Deleting row 9 (a 3,000.00 contribution) is allowed: progress goes from 5,000.00 to 2,000.00.
- Then deleting row 22 as well would leave −1,000.00, so it is refused.

**Order.** The golden order checks hold:

- Newest first gives P1 (in the waiting group), then #26, #27, #25, #24.
- October by amount, largest first, starts with #13 and #12, as listed in the golden file.

**Group order** (BR-F03-55). Check A grouped by category, by weight:

| Group          | Weight    | Why                           |
| -------------- | --------- | ----------------------------- |
| salary         | 85,000.00 | In                            |
| housing        | 18,000.00 | Out                           |
| food           | 6,220.00  | Out                           |
| Emergency fund | 5,000.00  | To Goals                      |
| shopping       | 3,000.00  | Out: 4,500.00 − 1,500.00      |
| entertainment  | 2,148.00  | Out                           |
| Vacation       | 2,000.00  | To Goals: 3,000.00 − 1,000.00 |
| transportation | 1,800.00  | Out                           |

At M1, before Goal Transactions, the same order holds without the two Goal groups.

**Group totals** (BR-F03-56). Check A, oldest first, with `limit=1`: the page holds only #12, and its one group entry is `2026-10-01` with count 2, In 85,000.00 and Out 18,000.00, because #13 shares the day.

**Summary breakdowns** (BR-F03-58). Check A with `by=category,payee`:

- **Span:** `firstOn` 2026-10-01, `lastOn` 2026-10-31.
- **By category:** housing 18,000.00 (1 row), food 6,220.00 (4), shopping 3,000.00 (2), entertainment 2,148.00 (2), transportation 1,800.00 (1). Salary is income, so it is left out.
- **By payee:** Sunrise Apartments 18,000.00 (1), Croma 3,000.00 (2), BigBasket 2,900.00 (1), Zomato 2,300.00 (1), Indian Oil 1,800.00 (1), Amazon Prime 1,499.00 (1). Swiggy (1,020.00) and Netflix (649.00) fall below the top 6.

**Filter counts** (BR-F03-59). Check B, `from=2026-10-01&to=2026-10-31&cat=food`:

| Field      | Filters applied | Counts                                                                                           |
| ---------- | --------------- | ------------------------------------------------------------------------------------------------ |
| `type`     | October, food   | expense 4; the other four types 0                                                                |
| `category` | October         | food 4, entertainment 2, shopping 2, housing 1, salary 1, transportation 1; every other key 0    |
| `date`     | food            | `all` 7, `this_month` 1, `last_month` 4, `last_3_months` 7, `year_to_date` 7, `last_12_months` 7 |
| `source`   | October, food   | `manual` 4, `subscription` 0                                                                     |

**Amount histogram** (BR-F03-60)

- **Check B:** the amounts are 380.00, 640.00, 2,300.00 and 2,900.00. The edges are 315.00, 400.00, 500.00, 630.00, 800.00, 1,000.00, 1,250.00, 1,600.00, 2,000.00, 2,500.00 and 3,150.00, and the counts are 1, 0, 0, 1, 0, 0, 0, 0, 1, 1.
- **Thinning:** amounts of 1 and 99,999,999,999 minor units give 103 buckets on the full series and 52 on the second, so the third applies: edges 1, 2, 5, 10, 20, 50 and on up to 100,000,000,000, which is 34 edges and 33 buckets.

**Payee history** (BR-F03-62)

| Payee     | `months` | Rows              | `count` | `inMinor`  | `outMinor` | `usualDay`            |
| --------- | -------- | ----------------- | ------- | ---------- | ---------- | --------------------- |
| Swiggy    | 3        | #4, #24, #25, #26 | 4       | 0          | 3,290.00   | 3 (days 1, 3, 19, 31) |
| Swiggy    | 1        | #24, #25, #26     | 3       | 0          | 1,440.00   | 19 (days 1, 19, 31)   |
| Acme Corp | 3        | #2, #13           | 2       | 170,000.00 | 0          | 1                     |

Three months before 2026-11-02 is 2026-08-02, and one month before is 2026-10-02.

**Category counts** (BR-F03-44). All golden income, expense and refund rows fall within 365 days: food 7, entertainment 3, housing 3, shopping 3, salary 2, transportation 2, freelance 1, health 1.

**Labels** (BR-F03-31, BR-F03-56). Today is 2026-11-02, and the profile is golden's (IN, INR).

| Where                              | Group or row                | Label                  | Figures                        |
| ---------------------------------- | --------------------------- | ---------------------- | ------------------------------ |
| Day header, all time               | 2026-11-01 (#26, #27)       | Yesterday · Sun, 1 Nov | Out ₹18,420.00                 |
| Day header, check A                | 2026-10-01 (#12, #13)       | Thu, 1 Oct             | In ₹85,000.00 · Out ₹18,000.00 |
| Day header, check A (M2)           | 2026-10-18 (#23)            | Sun, 18 Oct            | From Goals +₹1,000.00          |
| Category header, check A           | food (#15, #21, #24, #25)   | Food                   | 4 · Out ₹6,220.00              |
| Category header, check A (M2)      | `goal:` Vacation (#22, #23) | Vacation (Goal)        | 2 · To Goals ₹2,000.00         |
| Row under the amount sort, check A | #25                         | Sat, 31 Oct · 11:50 pm | None                           |
| Row under the amount sort, check A | #16, a charge               | Mon, 5 Oct             | None                           |

**Quick amount ranges** (BR-F03-74). Check B's histogram has 4 rows; its edges and counts are in the histogram example above.

| k   | Needs a running count of | Reached at edge | Quartile edge |
| --- | ------------------------ | --------------- | ------------- |
| 1   | 1 (4 × 1 ≥ 1 × 4)        | `edges[1]`      | 400.00        |
| 2   | 2                        | `edges[4]`      | 800.00        |
| 3   | 3                        | `edges[9]`      | 2,500.00      |

So the four ranges are "Under ₹400" (`max=399.99`, #25), "₹400 to ₹800" (`min=400.00&max=799.99`, #24), "₹800 to ₹2,500" (`min=800.00&max=2499.99`, #15) and "₹2,500 and over" (`min=2500.00`, #21), one row each. A single amount, or four rows of 649.00, leave one range, so none show.

**The panel** (BR-F03-71, BR-F03-72)

- **Summary, check A:**
    - the heading reads "14 Transactions" and "1 Oct to 31 Oct", or "11 Transactions" at M1, before Goal rows;
    - "Out by category" lists the summary breakdown of check A above;
    - "Top payees by Out" lists Sunrise Apartments 18,000.00 (1), Croma 3,000.00 (2), BigBasket 2,900.00 (1) and Zomato 2,300.00 (1).
- **Detail, #24:** Expense; Food; "Mon, 19 Oct, 2026 · 10:15 pm"; "Added by you"; Note "None". The history reads "Swiggy in the last 3 months" and "4 Transactions · ₹3,290.00 · usually around the 3rd".
- **Detail, #13:** "2 Transactions · ₹1,70,000.00 · usually around the 1st", the In of Acme Corp in India's grouping.
- **Detail, #11:** "1 Transaction · ₹12,000.00", with no usual day.
- **Detail, #16 at M1:** "Mon, 5 Oct, 2026 · Auto" and "From a deleted Subscription"; the history reads "Netflix in the last 3 months" and "2 Transactions · ₹1,298.00 · usually around the 5th" (#5, #16).

## 6. Screens and states

**`/transactions`**, top to bottom (D-520 to D-526):

- **The title** "Transactions", with "as of 2:05 pm" beside it while offline, in the F02 time format: the time the header's summary last answered (D-533).
- **Saved views:** pills for All Transactions, then the user's views; the selected one's label, menu and edited actions, or "+ Save view" (BR-F03-63 to BR-F03-69).
- **Search box and filter controls:** the desktop menus, or Filters on phones, and the Group · Sort menu (BR-F03-39).
- **Active-filter chips** with Clear all.
- **Header:** Count · In · Out · To Goals, with pending annotations.
- **The "Waiting to sync" group,** when it has rows.
- **The list,** with its group headers (BR-F03-31, BR-F03-56), then Load more.
- **The panel** (BR-F03-70 to BR-F03-73): beside the list from 1180 px wide, otherwise a drawer while a row is selected.

**Entry dialog.** BR-F03-48 to BR-F03-51 and BR-F03-75.

**Conflict view.** BR-F03-24 and BR-F03-78.

| State                         | List                                                                                                                                                                                                                                                                                                                                                                      | Header                                   | Panel                                               | Dialog                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------- | --------------------------------------------------------- |
| Loading                       | Skeleton rows                                                                                                                                                                                                                                                                                                                                                             | Skeleton figures                         | Skeleton lines                                      | Goal picker and payee suggestions use cached data at once |
| Empty, no Transactions at all | "No Transactions yet." with "Add your first Transaction to see your month take shape.", Add Transaction, and Load demo data while the account is empty (F15, BR-F15-01)                                                                                                                                                                                                   | Zeros                                    | "0 Transactions" and the hint                       | n/a                                                       |
| Empty, filtered               | "No Transactions match these filters." with Clear filters                                                                                                                                                                                                                                                                                                                 | Zeros                                    | "0 Transactions" and the hint                       | n/a                                                       |
| Error                         | "Transactions could not be loaded." with "Check your connection, then try again. Your data is safe." and Retry                                                                                                                                                                                                                                                            | "Totals could not be loaded." with Retry | The summary is left out; a selected row still shows | Field messages, or "Your change wasn't saved. Try again." |
| Offline                       | Cached first pages of the default filter. For a filter with nothing cached, one viewed earlier in the session still showing its rows with their as-of time: "You're offline. Filters need a connection." with Clear filters. With nothing cached for the default filter (before M5), the error state (D-534). The search box is disabled with "Search needs a connection" | Cached figures                           | Cached summary; no payee history                    | Works; saving queues the change                           |
| Pending                       | "Waiting to sync" group; "Pending sync" badges                                                                                                                                                                                                                                                                                                                            | Pending annotations                      | A pending row shows "Pending sync"                  | n/a                                                       |
| Locked (Premium)              | n/a                                                                                                                                                                                                                                                                                                                                                                       | n/a                                      | n/a                                                 | n/a                                                       |
| Read-only                     | n/a                                                                                                                                                                                                                                                                                                                                                                       | n/a                                      | The reason instead of Edit (BR-F03-72)              | Charge fields (BR-F03-16); read-only Goals (BR-F03-50)    |

## 7. Flows

**7.1 Add an expense, online**

1. The user presses Add. The dialog opens with type expense, now, and Amount focused.
2. They type `640` and choose Swiggy from the suggestions, which fills in Food with "From your last Swiggy Transaction", then save.
3. From M5, the row appears at once, marked pending until the server confirms, and the header shows "+640.00 pending" beside Out. Before M5, the dialog waits for the response.
4. **201:** the row becomes confirmed, and the queries in section 12 refetch.
5. **422:** the dialog reopens with each field's message.
6. **Network failure:** from M5 the write stays queued and retries (P1). Before M5 the dialog stays open with "Your change wasn't saved. Try again."

**7.2 Add offline (from M5).** As 7.1. The row stays in the waiting group until the network returns and the queue replays it exactly once (P2, BR-P2-18).

**7.3 Edit**

1. The user selects a row, and the panel shows it. They press Edit, Enter or `E`, and the dialog opens with its values.
2. They change the amount and save.
3. `PATCH` with `If-Match`.
4. **200:** done. **409:** the conflict view (7.4). **404:** BR-F03-25. **422 `goal_read_only`:** the dialog becomes read-only with the reason.

**7.4 Conflict**

1. Device A changes row 21 from 2,900.00 to 3,100.00 and syncs; the version becomes 2.
2. Device B, offline, changes the same row's description and replays with `If-Match: "1"`.
3. B gets 409 with version 2 in `details.current`, and the conflict view shows both versions.
4. **Keep mine:** B's description is sent against version 2, keeping A's amount. **Keep theirs:** B's change is discarded.

**7.5 Delete with Undo**

1. The user deletes a row and confirms "Delete this Transaction?". It disappears; the toast shows Undo. Cancel keeps it and sends nothing.
2. **Undo within 5 seconds:** the row returns and no request is sent.
3. **Otherwise:** `DELETE` with `If-Match` is sent or queued.
4. **409:** the conflict view opens (BR-F03-24). **Other refusals:** BR-F03-26. **404:** it was already gone, which counts as done (D-239).

**7.6 Delete a charge**

1. The user deletes the Cult Gym charge for 2026-10-10.
2. One transaction deletes the row and writes the tombstone.
3. The next catch-up never recreates it (golden: the Cult Gym tombstone).

**7.7 Drill down from a chart**

1. A chart element (F09) navigates to, for example, `/transactions?from=2026-10-01&to=2026-10-31&cat=food`.
2. The list and header load for that filter: 4 rows, Out 6,220.00 (golden check B).
3. The figure matches the chart.

**7.8 Search by amount.** Typing `649` commits after 300 ms. The list shows #5 and #16, with Out 1,298.00 (golden check H).

**7.9 A contribution above unallocated savings**

1. The user picks To Goal, then Emergency fund, and types 90,000.
2. The dialog warns: "This is more than your unallocated savings of 89,363.00. You can still save it."
3. Saving works.

**7.10 A withdrawal above progress**

1. The user picks From Goal, then Vacation, and types 6,000.
2. The server returns 422 on the amount: "You can take out at most 5,000.00 from Vacation."

## 8. Validation and messages

A count of one reads in the singular wherever a count appears: "1 Transaction", "Show 1 Transaction", "Food · 1 time", "1 change".

| Field or action                                                               | Rule                                                                            | Message shown                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Amount                                                                        | Required                                                                        | Enter an amount.                                                                                                                                                                                                                                                                                                                           |
| Amount                                                                        | Not a number                                                                    | Enter a number, like 1,240.50. (The example is formatted with the user's `numberLocale`)                                                                                                                                                                                                                                                   |
| Amount                                                                        | The non-decimal mark outside a digit grouping                                   | Use . for decimals, like 12.50. (Comma-decimal locales: Use , for decimals, like 12,50.)                                                                                                                                                                                                                                                   |
| Goal                                                                          | Demo Transaction to a non-demo Goal                                             | Demo Transactions can only move between demo Goals.                                                                                                                                                                                                                                                                                        |
| Delete                                                                        | Network failure before M5                                                       | Couldn't delete. Check your connection and try again.                                                                                                                                                                                                                                                                                      |
| Save                                                                          | Offline before M5                                                               | You are offline. Connect to save.                                                                                                                                                                                                                                                                                                          |
| Amount                                                                        | Above zero                                                                      | Enter an amount above zero.                                                                                                                                                                                                                                                                                                                |
| Amount                                                                        | Too many decimals                                                               | Use at most 2 decimal places. (JPY: Yen amounts have no decimals. KWD: Use at most 3 decimal places.)                                                                                                                                                                                                                                      |
| Amount                                                                        | Above MON-5                                                                     | The largest amount is 999,999,999.99. (Formatted for the currency in the user's format, so 99,99,99,999.99 in India)                                                                                                                                                                                                                       |
| Payee                                                                         | Required (income, expense, refund)                                              | Enter who you paid, or who paid you.                                                                                                                                                                                                                                                                                                       |
| Payee                                                                         | Length                                                                          | Use 80 characters or fewer.                                                                                                                                                                                                                                                                                                                |
| Description                                                                   | Length                                                                          | Use 120 characters or fewer.                                                                                                                                                                                                                                                                                                               |
| Note                                                                          | Length                                                                          | Use 500 characters or fewer.                                                                                                                                                                                                                                                                                                               |
| Any text                                                                      | Control characters                                                              | Remove unsupported characters.                                                                                                                                                                                                                                                                                                             |
| Category                                                                      | Required                                                                        | Choose a category.                                                                                                                                                                                                                                                                                                                         |
| Goal                                                                          | Required                                                                        | Choose a Goal.                                                                                                                                                                                                                                                                                                                             |
| Date                                                                          | `date_out_of_window` on create                                                  | Choose today or one of the 10 days before.                                                                                                                                                                                                                                                                                                 |
| Date                                                                          | `date_out_of_window` on edit                                                    | Choose a date from 6 Oct to 16 Oct. (The row's own window)                                                                                                                                                                                                                                                                                 |
| Time                                                                          | Empty (D-549)                                                                   | Enter a time.                                                                                                                                                                                                                                                                                                                              |
| Time                                                                          | In the future                                                                   | The time can't be in the future.                                                                                                                                                                                                                                                                                                           |
| Recording time                                                                | `createdAt` more than 5 minutes after the request clock (API only, TIME-7)      | The recording time can't be in the future.                                                                                                                                                                                                                                                                                                 |
| Goal                                                                          | `goal_read_only`                                                                | Vacation is completed, so its Transactions can't be changed. (Archived: Vacation is archived, so its Transactions can't be changed. A new contribution: Vacation is completed. Reopen it to add money. / Vacation is archived. Reopen it to add money. Locked: Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.) |
| Withdrawal                                                                    | Above progress                                                                  | You can take out at most 5,000.00 from Vacation.                                                                                                                                                                                                                                                                                           |
| Edit or delete                                                                | Would take a Goal below zero                                                    | This would take Vacation below zero. Change or remove a withdrawal first.                                                                                                                                                                                                                                                                  |
| Contribution                                                                  | Above all-time unallocated (warning, not an error)                              | This is more than your unallocated savings of 89,363.00. You can still save it.                                                                                                                                                                                                                                                            |
| Save                                                                          | `currency_mismatch`                                                             | Not saved: your currency changed after this was made.                                                                                                                                                                                                                                                                                      |
| Edit                                                                          | `not_found`                                                                     | This Transaction was deleted on another device.                                                                                                                                                                                                                                                                                            |
| Search box                                                                    | Under 3 characters, not numeric                                                 | Type at least 3 characters, or an amount. (No request is sent)                                                                                                                                                                                                                                                                             |
| Custom range                                                                  | From after To                                                                   | Choose a From date on or before To. (D-543)                                                                                                                                                                                                                                                                                                |
| Amount filter                                                                 | Min above Max                                                                   | Choose a Min at or below Max. (D-543)                                                                                                                                                                                                                                                                                                      |
| Link                                                                          | Invalid parameters                                                              | Some filters in this link weren't valid and were removed.                                                                                                                                                                                                                                                                                  |
| Save                                                                          | Hidden by the filter                                                            | Saved. It's hidden by your filters.                                                                                                                                                                                                                                                                                                        |
| Deep link                                                                     | `txn` not found                                                                 | We couldn't find that Transaction.                                                                                                                                                                                                                                                                                                         |
| Save                                                                          | Done, on a create                                                               | Transaction saved.                                                                                                                                                                                                                                                                                                                         |
| Save                                                                          | Done, on an edit                                                                | Changes saved.                                                                                                                                                                                                                                                                                                                             |
| Discard changes?                                                              | The confirm's explanation                                                       | What you've typed here won't be saved.                                                                                                                                                                                                                                                                                                     |
| Category                                                                      | Filled in from the payee (hint)                                                 | From your last Swiggy Transaction                                                                                                                                                                                                                                                                                                          |
| Payee                                                                         | The suggestion list's hint                                                      | Up and down to choose · Enter to select · Esc to close                                                                                                                                                                                                                                                                                     |
| Date                                                                          | Field hint on a create                                                          | Today or one of the 10 days before.                                                                                                                                                                                                                                                                                                        |
| Date                                                                          | Calendar note on a create                                                       | You can choose today or one of the 10 days before. Arrow keys move, Enter picks.                                                                                                                                                                                                                                                           |
| Date                                                                          | Calendar note on an edit (the row's own window)                                 | You can choose a date from 6 Oct to 16 Oct. Arrow keys move, Enter picks.                                                                                                                                                                                                                                                                  |
| Description                                                                   | Field hint                                                                      | Shown under the payee in your list.                                                                                                                                                                                                                                                                                                        |
| Note                                                                          | Field hint                                                                      | Only shown in the details. Line breaks are fine.                                                                                                                                                                                                                                                                                           |
| Type                                                                          | An edit of income, expense or refund (caption)                                  | To change this into a Goal Transaction, delete it and add a new one.                                                                                                                                                                                                                                                                       |
| Type                                                                          | An edit of a Goal Transaction (caption)                                         | A Goal Transaction can switch between To Goal and From Goal.                                                                                                                                                                                                                                                                               |
| Charge                                                                        | An edit of a linked charge (notice)                                             | Auto from Netflix. Its type, date and time are fixed; editing it stops the Subscription from changing this charge.                                                                                                                                                                                                                         |
| Charge                                                                        | An edit of an unlinked charge (notice)                                          | From a deleted Subscription. Its type, date and time are fixed.                                                                                                                                                                                                                                                                            |
| Search box                                                                    | Offline (placeholder; the box is disabled)                                      | Search needs a connection                                                                                                                                                                                                                                                                                                                  |
| List                                                                          | Empty, no Transactions at all (body)                                            | Add your first Transaction to see your month take shape.                                                                                                                                                                                                                                                                                   |
| List                                                                          | Error (body)                                                                    | Check your connection, then try again. Your data is safe.                                                                                                                                                                                                                                                                                  |
| Panel                                                                         | Nothing selected (hint)                                                         | Select a Transaction to see it here. Up and down arrows move, Enter opens.                                                                                                                                                                                                                                                                 |
| Panel                                                                         | A row selected (hint)                                                           | E to edit · D to duplicate · Delete to delete · Esc to close                                                                                                                                                                                                                                                                               |
| Panel                                                                         | A selected row failed to load alone                                             | This Transaction could not be loaded.                                                                                                                                                                                                                                                                                                      |
| Conflict view                                                                 | Title and lead (BR-F03-78)                                                      | This Transaction changed on another device · Your version and the saved one are side by side, with the differences marked.                                                                                                                                                                                                                 |
| Conflict view                                                                 | Columns, the difference mark and the actions                                    | Field · Yours · Saved now · Differs · Keep mine · Keep theirs                                                                                                                                                                                                                                                                              |
| Conflict view                                                                 | What Keep mine saves                                                            | Keep mine saves your change to Description and keeps the rest as it is saved now. ("your changes to Amount and Note" for more than one)                                                                                                                                                                                                    |
| Conflict view                                                                 | A delete's lead, column and actions (BR-F03-78)                                 | It changed after you deleted it. Delete it anyway, or keep it as it is saved now. · When you deleted it · Delete anyway · Keep it                                                                                                                                                                                                          |
| Delete                                                                        | The confirm (BR-F03-26)                                                         | Delete this Transaction? · It leaves your list now. You can undo for 5 seconds. · Cancel · Delete                                                                                                                                                                                                                                          |
| Delete                                                                        | Done, with Undo for 5 seconds (BR-F03-26)                                       | Transaction deleted. (action: Undo)                                                                                                                                                                                                                                                                                                        |
| Rename view                                                                   | Dialog title, field and menu (BR-F03-69)                                        | Rename view · Name · View options                                                                                                                                                                                                                                                                                                          |
| Save view                                                                     | Nothing edited (hint)                                                           | Change a filter, then save it as a view.                                                                                                                                                                                                                                                                                                   |
| View name                                                                     | Required                                                                        | Enter a name.                                                                                                                                                                                                                                                                                                                              |
| View name                                                                     | Length                                                                          | Use 40 characters or fewer.                                                                                                                                                                                                                                                                                                                |
| View name                                                                     | Taken, or "All Transactions"                                                    | You already have a view with this name.                                                                                                                                                                                                                                                                                                    |
| Save as view                                                                  | At 20 views (`limit_reached`)                                                   | You have 20 views. Delete one to save another.                                                                                                                                                                                                                                                                                             |
| Any view change                                                               | Offline                                                                         | You are offline. Connect to save.                                                                                                                                                                                                                                                                                                          |
| Any view change                                                               | `version_conflict`                                                              | This view changed on another device. Try again.                                                                                                                                                                                                                                                                                            |
| Rename or update a view                                                       | `not_found`                                                                     | This view was deleted on another device.                                                                                                                                                                                                                                                                                                   |
| Any view change                                                               | No answer                                                                       | Your change wasn't saved. Try again.                                                                                                                                                                                                                                                                                                       |
| Save as view                                                                  | Done                                                                            | Saved as a new view.                                                                                                                                                                                                                                                                                                                       |
| Update, rename or delete a view                                               | Done                                                                            | View updated. View renamed. View deleted.                                                                                                                                                                                                                                                                                                  |
| Payee, category or description                                                | Sent on a Goal Transaction (API only)                                           | Goal Transactions have no payee. (Category: Goal Transactions have no category. Description: Goal Transactions have no description.)                                                                                                                                                                                                       |
| Goal                                                                          | Sent on income, expense or refund (API only)                                    | Only Goal Transactions have a Goal.                                                                                                                                                                                                                                                                                                        |
| `source`, `demo`, `edited`, `subscriptionId`, `dueOn`, `version`, `updatedAt` | Sent by a client (API only)                                                     | Daybook sets this field.                                                                                                                                                                                                                                                                                                                   |
| `createdAt`                                                                   | Sent in an edit (API only)                                                      | The recording time can't change.                                                                                                                                                                                                                                                                                                           |
| `id`                                                                          | Sent in an edit (API only)                                                      | Daybook sets this field.                                                                                                                                                                                                                                                                                                                   |
| Type                                                                          | Changed on a charge (API only, BR-F03-16)                                       | A charge's type can't change.                                                                                                                                                                                                                                                                                                              |
| `occurredAt`, `occurredOn`                                                    | Changed on a charge or a demo row (API only, BR-F03-11)                         | This Transaction's date and time can't change.                                                                                                                                                                                                                                                                                             |
| Type                                                                          | Changed between income, expense or refund and a Goal type (API only, BR-F03-02) | Delete this Transaction and add a new one to change to this type.                                                                                                                                                                                                                                                                          |
| Delete of a charge                                                            | `subscriptionId` or `dueOn` without the other (API only, BR-F03-17)             | Send the Subscription and due date together.                                                                                                                                                                                                                                                                                               |
| `occurredAt`                                                                  | Not in whole minutes (API only)                                                 | Use a time in whole minutes.                                                                                                                                                                                                                                                                                                               |
| `occurredOn`                                                                  | Not a date `occurredAt` has at any real offset (API only, BR-F03-10)            | The date doesn't match the time.                                                                                                                                                                                                                                                                                                           |
| Edit                                                                          | The date or the time alone (API only)                                           | Send the date and time together.                                                                                                                                                                                                                                                                                                           |
| Edit, or a view with amounts                                                  | An amount without its currency (API only)                                       | Send the currency with the amount.                                                                                                                                                                                                                                                                                                         |
| Edit of a Transaction or a view                                               | No field (API only)                                                             | Send at least one change.                                                                                                                                                                                                                                                                                                                  |
| View filter                                                                   | A preset and dates together (API only)                                          | Send a preset or dates, not both.                                                                                                                                                                                                                                                                                                          |
| View filter                                                                   | One date, or `from` after `to` (API only)                                       | Send both dates, the first on or before the second.                                                                                                                                                                                                                                                                                        |
| View filter                                                                   | `minMinor` above `maxMinor` (API only)                                          | The lowest amount can't be above the highest.                                                                                                                                                                                                                                                                                              |
| View                                                                          | Part of the filter, sort, direction and group (API only)                        | Send the filter, sort, direction and group together.                                                                                                                                                                                                                                                                                       |
| View                                                                          | Day grouping with the amount sort (API only)                                    | Day grouping needs the date sort.                                                                                                                                                                                                                                                                                                          |

## 9. Plan gating

None for the core. Goal Transactions are not capped; the Goals cap applies to Goals themselves (F06). Bulk delete checks `transactions.bulkDelete` (Stretch); with it off, `POST /api/transactions/bulk-delete` returns 403 `feature_off`.

## 10. Offline behavior

- **Readable offline:** the first 2 pages and the summary of the default filter (all time, newest first), payee suggestions, the saved views and the Goals list. All are persisted per STATE-3 and shown with their "as of" time.
- **Writable offline:** creates, edits and deletes of every type queue in the write queue (OFF-4, P1).
    - **Offline entry:** the dialog uses the device clock in the profile zone for today and the window (F02).
    - **On the screen:** pending rows show per BR-F03-46, and header figures are annotated, never changed (TXN-6).
- **Replay outcomes:**
    - 409 `version_conflict` opens the conflict view;
    - `goal_read_only`, `date_out_of_window`, `currency_mismatch`, `parent_missing` and `validation_failed` mark the item rejected, with the message from section 8;
    - 404 on a delete counts as done (D-239).
- **Needs a connection:** a filter or search not already cached shows the offline state, and the search box is disabled with the placeholder "Search needs a connection". Filter counts, the amount histogram, payee history and payee search are never persisted, so offline their controls show no counts, no histogram, no history and device suggestions only.

## 11. Server surface

| Endpoint                                  | Method | Input                                                                                                                  | Output                                                                                                                                                                                     | Errors                                                                                                                                   | Idempotency and versioning                |
| ----------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `/api/transactions`                       | GET    | Filter parameters (root 6.9), `sort`, `dir`, `group`, `limit` (default 50, maximum 100), `cursor`                      | `{ items, nextCursor, prevCursor, currency, groups, order }` (BR-F03-56, BR-F03-57)                                                                                                        | 400, 401, 403 `profile_required`                                                                                                         | Read; repeatable read (P2)                |
| `/api/transactions/summary`               | GET    | Filter parameters; `by`, a comma list of `category` and `payee`                                                        | `{ count, incomeMinor, spendingMinor, toGoalsMinor, currency, firstOn, lastOn }`, plus `byCategory` and `byPayee` when asked (BR-F03-58)                                                   | 400, 401, 403                                                                                                                            | Read; same filter function as the list    |
| `/api/transactions/facets`                | GET    | Filter parameters                                                                                                      | `{ type, category, date, source }`, each an object of option to count (BR-F03-59)                                                                                                          | 400, 401, 403                                                                                                                            | Read; same filter function as the list    |
| `/api/transactions/amount-histogram`      | GET    | Filter parameters; `min` and `max` are ignored                                                                         | `{ edges, counts, currency }` (BR-F03-60)                                                                                                                                                  | 400, 401, 403                                                                                                                            | Read; same filter function as the list    |
| `/api/transactions/[id]`                  | GET    | none                                                                                                                   | The row, with `currency` (D-479)                                                                                                                                                           | 401, 403, 404 (also for an id that is not a UUID, D-479)                                                                                 | Read                                      |
| `/api/transactions`                       | POST   | `{ id, type, amountMinor, currency, occurredAt, occurredOn, createdAt, category or goalId, payee, description, note }` | 201 with the row and `currency`, or 200 with the existing row and `currency` (D-485)                                                                                                       | 400, 401, 403, 409 `id_conflict`, 422 `validation_failed`, `date_out_of_window`, `parent_missing`, `goal_read_only`, `currency_mismatch` | `Idempotency-Key` required                |
| `/api/transactions/[id]`                  | PATCH  | Changed fields; `currency` when `amountMinor` is sent                                                                  | 200 with the row and `currency` (D-485)                                                                                                                                                    | 400, 401, 403, 404, 409 `version_conflict`, 422 as for POST                                                                              | `Idempotency-Key` and `If-Match` required |
| `/api/transactions/[id]`                  | DELETE | `{}`; for a charge, `{ subscriptionId, dueOn }` as a hint (BR-F03-17)                                                  | 204                                                                                                                                                                                        | 400, 401, 403, 404, 409 `version_conflict`, 422 `goal_read_only`, or `validation_failed` for the Goal floor or a malformed hint (D-487)  | `Idempotency-Key` and `If-Match` required |
| `/api/payees`                             | GET    | none, or `q` (BR-F03-61)                                                                                               | `{ items: [{ payee, count, lastUsedOn, lastType, lastCategory, lastExpense }], categories: [{ key, count }], currency }`, at most 200 items; with `q`, at most 8 items and no `categories` | 400, 401, 403                                                                                                                            | Read                                      |
| `/api/payees/history`                     | GET    | `payee`, `months` (1 to 12, default 3)                                                                                 | `{ count, inMinor, outMinor, usualDay, currency }` (BR-F03-62)                                                                                                                             | 400, 401, 403                                                                                                                            | Read                                      |
| `/api/transactions/bulk-delete` (Stretch) | POST   | `{ items: [{ id, version }] }`, 1 to 100                                                                               | 200 `{ deleted }`                                                                                                                                                                          | 401, 403 `feature_off`, 409 `version_conflict` with `details.ids`, 422                                                                   | `Idempotency-Key` required                |
| `/api/transaction-views`                  | GET    | none                                                                                                                   | `{ items, currency }`, at most 20, in BR-F03-63's order                                                                                                                                    | 401, 403                                                                                                                                 | Read                                      |
| `/api/transaction-views`                  | POST   | `{ id, name, filter, sort, dir, group }`; `currency` with amounts (BR-F03-64)                                          | 201 with the view and `currency`, or 200 with the existing view and `currency`                                                                                                             | 400, 401, 403, 409 `id_conflict`, 422 `validation_failed`, `limit_reached`, `currency_mismatch`                                          | `Idempotency-Key` required                |
| `/api/transaction-views/[id]`             | PATCH  | `{ name }`, `{ filter, sort, dir, group }`, or both; `currency` with amounts (BR-F03-64)                               | 200 with the view and `currency`                                                                                                                                                           | 400, 401, 403, 404, 409 `version_conflict`, 422 `validation_failed`, `currency_mismatch`                                                 | `Idempotency-Key` and `If-Match` required |
| `/api/transaction-views/[id]`             | DELETE | `{}`                                                                                                                   | 204                                                                                                                                                                                        | 400, 401, 403, 404, 409 `version_conflict`                                                                                               | `Idempotency-Key` and `If-Match` required |

**Reading the query** (D-478). The list, summary, filter counts and histogram read their filter through the URL reader of BR-F03-33, with the API's policy: every invalid parameter gets one 400 `bad_request`, naming them all in `details.params` in BR-F03-33's fixed order (not the order the request wrote them in), then `limit` and `cursor`, and `by` last on the summary (D-500). `limit` is digits from 1 to 100, with no leading zero. An empty value counts as absent and a repeated name is invalid, as D-458 says; other names are ignored. The cursor is read with the other parameters: one that does not decode, holds an instant in the year 0000 or a group key with a control character, or was made under other list parameters is named last; when `sort`, `dir` or `group` is itself invalid, only its contents are checked (D-490). The summary, filter counts and histogram ignore `sort`, `dir`, `group`, `limit` and `cursor`, valid or not, and the histogram also ignores `min` and `max`.

**Write refusals** (D-483 to D-487). `date_out_of_window` names its field: `occurredOn` with `details: { firstOn, lastOn }`, the row's own window, from which the client writes the edit message; or `createdAt` when the recording time is ahead of the request clock. On an edit the `occurredOn` message names the row's own window, "Choose a date in this Transaction's entry window." (D-499). A future `occurredAt`, more than 5 minutes past `createdAt` or the request clock, is `validation_failed` on `occurredAt` (D-494), and an id whose time is ahead is `validation_failed` on `id` (BR-P2-20). A create's id lookup comes before every check that can change over time, and every answer and 409 carries the currency read under the profile lock (D-493). A `goalId` that is not one of the user's Goals gets `parent_missing` on `goalId`; on any other type the type rules refuse it first (D-483). On an edit, a field sent with its stored value is no change, and only a changed date or time is checked (D-486). A 409 `version_conflict` carries the current row, with `currency`, in `details.current`, as `GET /api/transactions/[id]` answers it. A delete's hint is checked for shape, and writes the tombstone only when its charge is already gone (D-487, D-608).

**Saved-view writes** (D-488, D-489). The handler checks the body against the profile currency's schema, after a create's id lookup, so a retried create answers its view whatever has changed since (BR-F03-63). The limit lock is the per-user advisory lock `hashtextextended(user_id::text || ':transactions.views', 0)`, taken after any profile lock, and the count runs in its own statement after it. A name the unique index refuses, also in a race, gets 422 `validation_failed` on `name` with "You already have a view with this name." A create's id time is checked after the currency; at 20 views the id is read again after the lock (D-495). A `PATCH` or `DELETE` is one versioned statement with no first read, locking the profile only when a `PATCH` sends `currency`; a 409 carries the view with `currency` in `details.current`, and a `DELETE` body must be `{}`.

**Error codes added by this spec**

| Status | Code             | Default message                                | Write queue does |
| ------ | ---------------- | ---------------------------------------------- | ---------------- |
| 422    | `goal_read_only` | This Goal can't be changed right now.          | Reject           |
| 422    | `limit_reached`  | You have 20 views. Delete one to save another. | Reject           |

`currency_mismatch` is a root code (API-9), since F04 to F06 use it too.

**Shared functions** (the filter-to-SQL module, FIL-2)

- **`rollup(tx, ctx, requests)`:** takes one or more `{ filter, by }` requests and answers all of them in one SQL statement (D-293).
    - **`by`:** `total`, `category`, `payee` (BR-F03-55's payee key), `day`, `week` (from the profile's week start), `month` (grouped by `occurredOn`) or `subscription` (charges per Subscription, F11); or `bounds`.
    - **Each group:** count, income, spending (Out), To Goals and net (income minus spending).
    - **Keys** (D-473): the category key; the payee key, labeled as BR-F03-56; the `occurredOn` date; the date of the week's first day; or the month as `YYYY-MM`.
    - **Order** (D-473): category and payee groups by weight, then key, as BR-F03-55; day, week and month groups oldest first.
    - **`bounds`:** the earliest and latest `occurredOn` of the filter's confirmed rows, or none.
    - **Used by:** the summary endpoint, the list's group totals, F08's dashboard and F09's charts.
- **`listTransactions(tx, ctx, filter, { sort, dir, group, limit, cursor })`:** the list query, one statement, including the group order and its fingerprint. F08's Recent Transactions uses it with `limit: 8`.
- **`facetCounts(tx, ctx, filter)`:** the filter counts, one statement (BR-F03-59).
- **`amountHistogram(tx, ctx, filter)`:** the histogram, one statement (BR-F03-60). The statement counts amounts into the full series' buckets; the edges are chosen and the buckets merged in code, with no float (D-476, D-477).
- **`matchesFilter(row, filter)`:** mirrors the SQL predicate for pending rows (BR-F03-43).

**Server-side check order for a write** (locks in SRV-7 order). The handler first reads the row, without a lock, to learn its Goal and Subscription. The row's own lock comes only from the versioned write in step 7, after the Goal and Subscription locks. That write matches only the row as it was first read: an edit, or a delete of a Goal Transaction, whose row has changed since then is 409 `version_conflict`, even when the request names its new version, because its new Goal was neither locked nor judged.

1. Zod shape.
2. Type rules.
3. The profile lock; for a create, the id lookup, where an id the user already has answers 200 with its row (API-5, D-493); then the currency check (BR-F03-05).
4. Dates: future, `occurredOn` fit, window.
5. Goal lock, state and floor (BR-F03-13, BR-F03-14). A Goal that is missing when it is locked gives 422 `parent_missing`. A create looks its id up again once it holds the lock, since a copy of the same create may have committed while it waited: that row is answered (API-5), and the state and floor are not judged.
6. For a linked charge's delete, the Subscription lock (BR-F03-17).
7. The write.
8. The tombstone, for a linked charge's delete.

## 12. Cross-feature effects

After a confirmed write, the client invalidates the following, where M is the month of each affected `occurredOn` (old and new, for an edit that moves the date):

| Query                                                                             | Why                                                                                |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Every Transactions list, summary, filter count and histogram, and the changed row | Rows and totals changed; the row is set from the write's answer (STATE-5)          |
| The whole dashboard prefix, every month (F08, D-295)                              | Comparisons, the 12-month chart and all-time Goal figures read months other than M |
| Budgets for M (F04)                                                               | Category spending changed                                                          |
| Goals (F06)                                                                       | Progress, and all-time unallocated, change with any write                          |
| Analytics (F09)                                                                   | Every chart reads Transactions                                                     |
| Insights, every month (F10, D-337)                                                | Detectors read the same aggregates, with baselines reaching back 3 months          |
| Payees, payee search and payee history                                            | New or renamed payees, and the panel's history                                     |
| Subscriptions list and months (F05)                                               | Only when a charge changed: an edit, or a delete with its tombstone                |
| Profile and demo status (F02, F15)                                                | Only on a create or delete: currency lock and account emptiness                    |

Search (F13) reads the same rows live. Reports (F11) are never cached.

## 13. Edge cases

- **Midnight boundary:** row 26 at 00:30 on 1 November counts in November, not October (root success criterion 2).
- **Offline across midnight:** a Transaction created offline at 23:58 and synced the next day is checked against its own `createdAt`, not the sync time.
- **Time-zone change before sync:** the profile zone changes between an offline create and its sync.
    - The `occurredOn` check passes (BR-F03-10).
    - The recording date, computed in the new zone, can shift by a day. A date at the window's edge may then be rejected with `date_out_of_window`; the sync panel offers Edit.
- **Edit of a queued create:** coalesced into one create (OFF-5).
- **A Goal completed on another device** while a contribution is queued: replay gets `goal_read_only` and the item shows "Not saved: Vacation is completed. Reopen it to add money."
- **A charge whose Subscription was deleted:** it keeps "Auto" and source `subscription`, and is deleted without a tombstone.
- **Amount sort across types:** the amount is the positive magnitude, so income sorts among expenses by size, as in golden October.
- **Category and Goal filters together:** they combine with AND (FIL-1), and a category excludes Goal rows, so the result is empty.
- **A numeric `q` such as `649`:** also matches any payee, description or note containing "649".
- **A payee of only emoji or symbols:** no initials, so the avatar shows the category icon.
- **Very old cursors:** keyset cursors stay valid after rows before them are deleted.
- **The selected row deleted on another device:** the next refetch no longer lists it, so the panel loads it alone, gets 404, shows "This Transaction was deleted on another device." and clears the selection.
- **The selected row edited on another device:** the refetched pages carry its new values, and the panel shows them.
- **Scrolling far down, then back up:** pages trimmed by `maxPages` reload through `prevCursor`.
- **Case folding of non-ASCII letters** can differ slightly between JavaScript and Postgres. This only affects the pending-row match, never confirmed figures.
- **Groups reorder mid-scroll:** under category grouping, an edit on another device lifts food above housing. The next page comes back empty with a new `order`, and the list reloads from the top (BR-F03-57).
- **A category whose refunds exceed its expenses** in the filter: its Out is negative and shows a minus sign (TXN-7), its weight uses the size of that Out, and it is left out of the summary breakdowns, which need Out above zero.
- **One payee, two spellings:** "swiggy" and "Swiggy" form one payee group, labeled in the spelling of the latest row.
- **A payee with `/`, `?`, `#` or `%`:** payee history takes the payee as a query parameter, so any payee the entry form accepts works.
- **A histogram over a single amount:** 640.00 alone gives the edges 630.00 and 800.00 and one bucket counting 1.
- **A "Last month" view in January:** applied on 2027-01-15, it shows 2026-12-01 to 2026-12-31.
- **A custom range equal to a preset:** 1 to 30 November saved on 2026-11-02 is saved as `this_month`, so it moves with the month.
- **A "This month" view at midnight on the 1st:** its `range` now resolves to the new month while the URL keeps the old dates, so it shows edited until it is applied again.
- **The selected view deleted on another device:** the next views fetch no longer has it, so `view` is removed, and All Transactions is selected, edited, over the same rows.
- **A view naming a deleted Goal or Subscription:** it shows no rows until it is updated or deleted.

## 14. Acceptance criteria

- **AC-F03-01** (integration, M2) On the golden dataset, list checks A to I return exactly the listed rows, count, In, Out and To Goals.
- **AC-F03-02** (client integration, M5) With P1 queued, check I's header shows "+300.00 pending" beside Out and "+1 pending" beside Count, and To Goals unannotated. After P1 syncs and the summary refetches, Out reads 18,720.00 with no annotation (golden invariant 5).
- **AC-F03-03** (integration, M2) The golden order checks hold for newest first and for October by amount.
- **AC-F03-04** (integration, M2) Bucketing uses `occurredOn`: October food is 6,220.00, and #1, #12, #26 and #27 fall in their local months.
- **AC-F03-05** (integration) Replaying one create twice with the same key creates one row (golden invariant 4). A new key with the same id returns 200 with the existing row.
- **AC-F03-06** (integration) The date window and future time:
    - Created on 2026-10-16, with `createdAt` equal to `ctx.now`, a date of 2026-10-05 gets `date_out_of_window` and 2026-10-06 passes.
    - An edit two months later to 2026-10-06 passes, and to 2026-10-17 is refused.
    - An `occurredAt` 10 minutes ahead of `ctx.now` is refused.
    - A PATCH that carries `createdAt` is refused.
- **AC-F03-07** (integration) A create with `occurredAt` 2026-10-31T19:00:00Z and `occurredOn` 2026-11-01 passes; with `occurredOn` 2026-11-02 it is refused.
- **AC-F03-08** (unit) Daylight saving: in `America/New_York`, 2026-03-08 02:30 resolves to 03:30 EDT, and 2026-11-01 01:30 resolves to the EDT instant.
- **AC-F03-09** (integration) Type rules:
    - a payee on a `goal_contribution` is refused;
    - an `income` with category `food` is refused;
    - a PATCH from `expense` to `goal_contribution` is refused;
    - a PATCH from `expense` to `refund` keeps the category.
- **AC-F03-10** (integration, M2) Goals:
    - A withdrawal of 6,000.00 from Vacation (progress 5,000.00) is refused.
    - Two concurrent 3,000.00 withdrawals leave exactly one committed.
    - On a completed or an archived Goal, a contribution and an edit or delete of an existing row return `goal_read_only`, and a new withdrawal within its progress succeeds.
    - Moving a contribution to another Goal checks the floor of the first and the state of both.
- **AC-F03-11** (integration, M2) Charges:
    - A charge's amount and category can be changed.
    - Changing its `occurredOn` is refused.
    - Editing it sets `edited`, and a later price change on its Subscription leaves it unchanged (F05).
    - Deleting a linked charge writes a tombstone, and a following catch-up creates nothing for that due date.
- **AC-F03-12** (integration) `source`, `demo`, `edited`, `subscriptionId` and `dueOn` in a POST or PATCH body are refused.
- **AC-F03-13** (integration) A create with `currency: "USD"` for an INR profile returns 422 `currency_mismatch`.
- **AC-F03-14** (unit) Amount parsing matches the table in section 5, including `12.50` refused for a DE profile and `12,50` for a US profile, and no float operation appears in the parser (lint rule on the module).
- **AC-F03-15** (unit) URL normalization:
    - `?cat=food,food&dir=desc&sort=date` normalizes to `?cat=food`;
    - `from=2026-10-31&to=2026-10-01` drops both with the notice;
    - `q=ab` is dropped and `q=12` is kept.
- **AC-F03-16** (integration) `q=50%` matches a description containing "50%" literally and not "500".
- **AC-F03-17** (unit) `matchesFilter` agrees with the SQL filter on every golden list check.
- **AC-F03-18** (client integration, M5) A pending create appears in "Waiting to sync" under every sort.
    - A pending delete hides its row, and Undo within 5 seconds sends no request.
    - From M5, a delete survives a reload within the 5 seconds and is sent.
- **AC-F03-19** (client integration) A 409 on edit opens the conflict view with both versions. Keep mine resends with the current version.
- **AC-F03-20** (client integration) Payee suggestions on golden data:
    - focusing the empty field shows "Recent and frequent" with 5 payees;
    - typing "swi" shows Swiggy under "Matches" with "Food · 4 times", and a last option "Use “swi” as a new payee";
    - with type Expense and Shopping chosen, choosing Swiggy sets Food with "From your last Swiggy Transaction";
    - with type Income, choosing Swiggy fills only the payee and leaves the category empty;
    - picking another category by hand removes the hint.
- **AC-F03-21** (integration) `/api/payees` returns at most 200 entries, groups "swiggy" and "Swiggy" into one, and ignores rows older than 365 days.
- **AC-F03-22** (E2E) On the stress account, scrolling 1,000 rows keeps at most 5 pages loaded, and scrolling back to the top restores the first rows.
- **AC-F03-23** (E2E, M3) Adding a Transaction from the dashboard's Add button updates the dashboard's spending widget after confirmation (root TST-4).
- **AC-F03-24** (accessibility) The list, filters and dialog pass axe with no serious or critical violations. The panel and the drawer pass too. A Transaction can be added, filtered, selected with the arrow keys, opened with Enter, edited, duplicated with `D` and deleted with the keyboard alone, using Load more instead of scrolling.
- **AC-F03-25** (performance) Saving a Transaction and applying a filter each stay within INP 200 ms on the stress account (root 11.1, D-580).
- **AC-F03-26** (integration, Stretch) A bulk delete of 3 rows, one with a stale version, deletes none and returns 409 with that id.
- **AC-F03-27** (integration) On golden's income, expense and refund rows alone, list checks B, C, D, E, G and H hold. The charges load linked to their Subscriptions (D-598).
- **AC-F03-28** (integration, M2) A charge delete and a catch-up run for the same Subscription start together. Afterwards the tombstone exists and no charge exists for that due date.
- **AC-F03-29** (integration, M2) Moving a demo contribution to one of the user's own Goals returns 422 on `goalId`.
- **AC-F03-30** (client integration) A delete refused with 409 after the Undo window opens the conflict view (BR-F03-78), and "Keep it" brings the row back. From M2, a delete refused by the Goal floor brings the row back with its reason.
- **AC-F03-31** (integration) `q=swiggy monthly` does not match a row with payee Swiggy and description "Monthly groceries", because the fields never join into one string.
- **AC-F03-32** (client integration) After golden moves to `America/Los_Angeles`, row 26's dialog shows 1 November and 12:00 pm. Changing only the time keeps `occurredOn` 2026-11-01.
- **AC-F03-33** (unit) Group normalization:
    - `?sort=amount&group=day` drops `group` with the notice and lists with no grouping;
    - `?group=day` normalizes to no `group`, and so does `?sort=amount&group=none`;
    - `?sort=amount&group=payee` keeps both;
    - `?group=week` is dropped with the notice.
- **AC-F03-34** (integration) Group totals: check A, oldest first, with `limit=1` returns only #12 and the group `2026-10-01` with count 2, In 85,000.00 and Out 18,000.00. With `group=none`, `groups` is empty and `order` is null.
- **AC-F03-35** (integration) Category grouping on golden's income, expense and refund rows, check A:
    - the groups run salary, housing, food, shopping, entertainment, transportation;
    - food's rows run #25, #24, #21, #15 newest first;
    - paging with `limit=2` returns every row exactly once, in that order.

    From M2, with Goal rows, the order is section 5's full table.

- **AC-F03-36** (integration) Payee grouping, all time: Swiggy's group has key `swiggy`, label "Swiggy", count 4 and Out 3,290.00. After a create with payee "SWIGGY" dated today, the label reads "SWIGGY" and the count is 5.
- **AC-F03-37** (integration) Order change: check A by category with `limit=2` returns #13 and #12. A new food expense of 20,000.00 on 2026-10-20 lifts food above housing, so the next cursor returns no items, no cursors and a different `order`. Reloading the first page returns #13, then food's newest row.
- **AC-F03-38** (integration) A cursor made under `group=day` and sent with `group=none`, under the date sort and sent with the amount sort, or under `dir=desc` and sent with `dir=asc`, gets 400 `bad_request`.
- **AC-F03-39** (integration) The summary for check A with `by=category,payee` matches section 5's breakdowns and span. Without `by`, the answer has neither breakdown. `by=week` gets 400.
- **AC-F03-40** (integration) Filter counts for check B match section 5's table, and every option appears, zero counts included.
- **AC-F03-41** (integration) The histogram for check B matches section 5. Adding `min=1000.00` to the request changes nothing. A filter with no rows gives two empty arrays. A filter selecting only #24 gives edges 630.00 and 800.00 with counts 1.
- **AC-F03-42** (unit) The edge function, on its own: amounts of 1 and 99,999,999,999 minor units give 34 edges from 1 to 100,000,000,000, in steps 1, 2, 5. An amount equal to a series value is that bucket's first edge.
- **AC-F03-43** (integration) Payee history matches section 5's table. `payee=swiggy` answers the same as `payee=Swiggy`. A payee with no rows answers count 0 and a null `usualDay`. `months=0`, `months=13` and an 81-character payee get 400.
- **AC-F03-44** (integration) Payees:
    - `categories` matches section 5's category counts, and Goal rows add nothing to it;
    - `q=apart` returns Sunrise Apartments, `q=o` returns Indian Oil, and `q=rise` returns nothing, because "rise" starts no word;
    - `q=%` matches only a payee holding a literal `%`;
    - an answer to `q` has no `categories` and at most 8 items;
    - `lastExpense` is 420.00 in food for Swiggy (#26), 649.00 in entertainment for Netflix (#16, a charge), 4,500.00 in shopping for Croma, whose last row is the refund #18, and `null` for Acme Corp, which has only income; every answer carries `currency` INR;
    - an empty `q` gets 400.
- **AC-F03-45** (integration) Creating and listing views: a create returns 201 with version 1, and the same id again returns 200 with the existing view, even after the user reaches 20 views or another view takes the name. The list returns the saved views in creation order with `currency`, and never All Transactions.
- **AC-F03-46** (integration) The limit: with 20 views, a create gets 422 `limit_reached`. With 19, two creates sent at once leave exactly 20 views: one gets 201 and the other `limit_reached`.
- **AC-F03-47** (integration) View names:
    - " Food " is stored as "Food";
    - a second view named "food" gets 422 on `name`, and so does "ALL TRANSACTIONS";
    - a 41-character name, an empty name and a name with a control character each get 422;
    - renaming "Food" to "FOOD" passes.
- **AC-F03-48** (integration) View filters: `range: "custom"`, `range` with `from`, `cat: ["food", "pizza"]`, `minMinor: 0`, `minMinor` above `maxMinor`, an unknown key such as `month`, and `sort: "amount"` with `group: "day"` each get 422 with the field path. `minMinor` sent with `currency: "USD"` for an INR profile gets 422 `currency_mismatch`. `cat: ["shopping", "food", "food"]` is stored as `["food", "shopping"]`.
- **AC-F03-49** (unit) Preset dates in views:
    - on 2026-11-02, saving `from=2026-10-01&to=2026-10-31` stores `range: "last_month"`;
    - applying that view with today 2027-01-15 writes `from=2026-12-01&to=2026-12-31`;
    - saving `from=2026-10-05&to=2026-10-20` stores those dates, and saving no dates stores neither.
- **AC-F03-50** (unit) Edited: a view of `last_month` and `food`, applied on 2026-11-02, is not edited. Adding `type=expense`, or switching to `group=payee`, makes it edited, and Revert clears either.
- **AC-F03-51** (unit) Generated names: the chips Last month and Food, in that order, give "Last month, Food", or "Last month, Food 2" when that is taken. No chips give "My view". A 60-character chip label gives a 40-character name, and its " 2" form also fits in 40.
- **AC-F03-52** (integration) View changes: a `PATCH` of `{ name }` alone passes, and so does one of `filter`, `sort`, `dir` and `group` together. A `PATCH` of `filter` alone, or of `{}`, gets 422. A stale `If-Match` gets 409. A `PATCH` or `DELETE` of a deleted view gets 404.
- **AC-F03-53** (integration) Isolation: user B's list never shows user A's views, and B's `PATCH` and `DELETE` of A's view get 404 (P2).
- **AC-F03-54** (client integration) `view=<id>` for an id that is not the user's is removed from the URL and All Transactions is selected. Offline, Save as view, Update view, Rename and Delete are disabled with "You are offline. Connect to save." With nothing edited, "+ Save view" shows "Change a filter, then save it as a view." and sends no request. An edited saved view offers Update view and Revert, and no Save as view.
- **AC-F03-55** (client integration) View outcomes:
    - Save as view, Update view, Rename and Delete show "Saved as a new view.", "View updated.", "View renamed." and "View deleted.";
    - a 409 on Update view, Rename or Delete shows "This view changed on another device. Try again." and reloads the views list (a create has no version, BR-F03-63);
    - a 404 on Rename or Update view shows "This view was deleted on another device." and reloads the list, and a 404 on Delete removes the view with "View deleted.";
    - a 422 on `name` during Save as view retries with the next suffix.

- **AC-F03-56** (client integration) The panel's layout on golden data at M1:
    - at 1180 px wide with nothing selected, it shows check A's summary as section 5 gives it, "11 Transactions" and "1 Oct to 31 Oct", with 4 top payees;
    - at 1179 px no panel shows until a row is selected, which opens the drawer;
    - Close details, Esc and a press on the scrim each close the drawer and remove `txn`.
- **AC-F03-57** (client integration) The detail panel for #24, #13, #11 and #16 matches section 5. A failed payee-history request leaves the history box out and the rest of the panel in place.
- **AC-F03-58** (client integration) Selection, newest first on golden data:
    - with #26 selected, Down selects #27 and replaces `txn` with its id, adding no history entry;
    - Enter and `E` open "Edit Transaction" for it, and `D` opens "Duplicate Transaction";
    - Esc clears the selection and removes `txn`;
    - `txn=<id>` of a row outside the loaded pages shows it after `GET /api/transactions/[id]`, and an unknown id shows "We couldn't find that Transaction." and loses `txn`;
    - after a plain Save of a new expense dated today, the new row is selected.
- **AC-F03-59** (unit) Quick ranges: check B's histogram gives section 5's four ranges and bounds. Three rows give none, and so do four rows of 649.00. Each range's `max` is 1 minor unit below the next edge. A filter whose bounds equal a quick range reads as plain bounds in the chip, the Amount trigger and a saved view's name: `min=400.00&max=799.99` reads "₹400 to ₹799.99" with or without the histogram (D-614).
- **AC-F03-60** (unit) Labels: on 2026-11-02, every label and every figures text in section 5's labels table reads as shown, each asserted on its own.
- **AC-F03-61** (client integration) The phone sheet at 375 px wide:
    - choosing Last month and Food reads "Show 4 Transactions" once the draft's summary answers, and the URL stays as it was;
    - pressing it writes check B's URL as one history entry;
    - a draft with no rows reads "No matches";
    - Custom range shows From and To over one month; choosing 1 Nov then 2 Nov on the calendar and pressing Show writes `from=2026-11-01&to=2026-11-02`.
- **AC-F03-62** (client integration) The dialog on golden data:
    - Expense shows the tiles Food, Entertainment, Housing, Shopping, Transportation and Health, then Utilities, the first unused expense category in CAT order, then "+ 8 more"; Income shows all 5 income categories and no "+ N more";
    - on 2026-11-02 the date button reads "Today, 2 Nov", and its calendar enables 23 Oct to 2 Nov only;
    - the payee counter appears at 61 characters and the description counter at 91;
    - at 1280 px the footer shows Cancel and "Ctrl Enter to save", and at 375 px neither;
    - an edit shows Delete and no Duplicate;
    - a create ends with "Transaction saved." and an edit with "Changes saved."
- **AC-F03-63** (E2E) Server prefetch: as the golden user, loading `/transactions?from=2026-10-01&to=2026-10-31&cat=food` serves check B's 4 rows and Out ₹6,220.00 in the first HTML, and the browser requests no list, summary or views while the page loads.
- **AC-F03-64** (client integration) Loading more: with 120 rows, scrolling until the end of the list is within 1,000 px below the screen loads the second page with no press, before Load more is visible. Load more shows after the last row while a next page exists, shows one spinner, in the button, while a page loads, loads that page when pressed, and hides on the last page.
- **AC-F03-65** (unit) Calendars on the golden clock in `en-IN`: the entry date's calendar for 2 Nov enables 23 Oct to 2 Nov only, outlines 2 Nov, and with week start Monday starts each week on Monday; the custom range calendar shows October and November, its next arrow is disabled, previous shows September and October, and choosing 20 Oct then 5 Oct reports 5 Oct to 20 Oct (D-537, D-538).
- **AC-F03-66** (unit) The Amount slider over the edges `[0, 100, 500, 1000, 5000, 10000, 100000]` rupees at thumbs 0 and 5: End on the lower thumb stops at 4; a thumb moved and moved back commits once; each thumb reads its edge as money, such as "₹5,000" (D-539).
- **AC-F03-67** (unit) Time fields in the profile's hour cycle: 23:50 reads "11:50 pm" in `en-IN` and "23:50" in `de-DE` (D-537).
- **AC-F03-68** (unit) Filters on the golden clock: typing 12 into Custom's From day commits one range 300 ms after the last key, not one per digit; From after To reads "Choose a From date on or before To." and commits nothing; Min 900 with Max 799.99 reads "Choose a Min at or below Max." and commits nothing; the search box commits "swiggy" 300 ms after typing stops, at once on Enter or clear, and never commits "sw" (D-543, BR-F03-38).
- **AC-F03-69** (client integration) History on golden data: in one visit to the Type menu, ticking Expense then Refund adds one history entry and replaces it, so Back returns to the page before the visit; a second visit adds a second entry; removing a chip adds its own; typing "swiggy", pausing and typing " monthly" in one focus of the search box adds one entry; in one visit to the Group · Sort menu, choosing Category then Largest first adds one entry and replaces it, and a second visit adds a second (D-547).
- **AC-F03-70** (client integration) Adding on golden data on 2026-11-02 (D-548, D-549, D-551): `N` on a page outside Transactions opens "New Transaction" and a Save there says "Transaction saved."; on Transactions with no filter, a plain Save of an expense selects it (`txn=<id>`), and with the filter Type Income it says "Saved. It's hidden by your filters." and Show clears the filters; "Save and add another" keeps Expense, the date and the time, empties the rest and focuses Amount; an emptied time gets "Enter a time."; Escape after changing only the date asks "Discard changes?", and Escape on an untouched dialog closes it.
- **AC-F03-71** (client integration) The conflict view on golden #24 (D-553): an edit to 700.00 meets 409 with `details.current` at version 2 holding 660.00 and the note "Split"; the view shows Amount "₹700.00" beside "₹660.00" marked "Differs" and "Keep mine saves your change to Amount and keeps the rest as it is saved now."; Keep mine sends `{ amountMinor: 70000, currency: "INR" }` with `If-Match: "2"` and a new idempotency key, and "Changes saved." follows; Keep theirs sends nothing and the panel shows 660.00; Escape goes back to the dialog with 700.00 still typed.
- **AC-F03-72** (client integration) Selection details on golden data (D-552, D-554): below 1180 px, with no row selected, Down moves focus to the next row without selecting it, and Enter then selects it and opens the drawer; at 1180 px a second press on the selected row keeps it; a shown row that leaves the pages on a refetch and answers 404 says "This Transaction was deleted on another device."; Save on an edit with nothing changed closes the dialog and sends no request.
- **AC-F03-73** (client integration) Deleting on golden data (D-556): the panel's Delete asks "Delete this Transaction?" showing #24 as the list does, and Cancel keeps it with no request; confirming takes #24 out of the list at once, removes `txn` and shows "Transaction deleted." with Undo; no request is sent for 5 seconds, then `DELETE` with `If-Match: "1"` and the header reloads; Undo instead brings #24 back selected and sends nothing; Delete and Backspace on a selected row ask the same, and once confirmed move focus to the next row, and do nothing in the search box; the edit dialog's Delete asks over the dialog, Cancel returns to it with what was typed, and confirming closes it and deletes with Undo; a delete with no answer brings the row back with "Couldn't delete. Check your connection and try again."
- **AC-F03-74** (client integration) Typed values and the phone sheet (D-584, D-544, BR-F03-37): Min typed as 900 and the Amount menu closed within 300 ms commits `min=900.00`, a Max the same with the Min kept, and typed From and To left within the wait commit their range; leaving both boxes commits at once, and going from Min to Max does not commit the Min alone. On the phone sheet, typing 500 into Min and pressing Show applies `min=500.00`. Clear all on the sheet returns Date to All time, and its Category chips carry "Category filters hide Goal Transactions."
- **AC-F03-75** (client integration) Pages from above and the panel (D-581, D-582, BR-F03-56, BR-F03-72): with 7 pages of 2 rows, Load earlier announces "Loaded 2 more Transactions"; a press on it that brings the first page moves focus to that page's first row, one with pages still above keeps focus on the button, and the top scrolling into view loads the page and leaves focus where it was. A group on two pages takes the totals of the page fetched last, the first page after Load earlier. A selected row that is loading, or failed, shows "Transaction" and Close details.
- **AC-F03-76** (client integration) Small behaviours (D-587, D-588, section 8): choosing a date preset or All time closes the Date menu, while Custom range keeps it open. On the phone sheet, when the summary request fails while online, Show reads "Show Transactions" and applies at once. A search with a control character commits nothing and says "Remove unsupported characters.", and typing again clears the message.
- **AC-F03-77** (client integration) Subscription names on golden: with `sub=<Netflix id>` the chip reads "Netflix charges" once `/api/subscriptions` answers, whatever other filters leave in the list, and "Subscription charges" while it loads, when it fails and for an id it does not hold. #16's panel and edit dialog read "Auto from Netflix", linking to `/subscriptions?open=<Netflix id>`, and still do after the charge's payee is edited to "Netflix India" (D-541, D-586).
- **AC-F03-78** (client integration) The panel's summary and rows (BR-F03-71, BR-F03-70, BR-F03-32): with `from=2026-10-01&to=2026-10-31` and nothing selected, pressing Food under "Out by category" pushes `cat=food` beside the dates, with a history entry, and its chip appears; pressing Shopping then adds it (`cat=food,shopping`); pressing Food again takes it out; a category the filter holds reads as pressed. While the summary loads the panel shows its words with bars, and a row loading alone shows its terms with bars in the detail's layout. A list row shows a pointer and a hover fill.
- **AC-F03-79** (client integration) On golden, To Goal in the dialog lists Vacation, "16.7%" and "₹6,250.00 a month to make March", then Emergency fund with "₹90,000.00 to go". From Goal lists "₹5,000.00 in it" and "₹10,000.00 in it". Payee, Category and Description are hidden and not sent, and come back with what they held when the type goes back to Expense.
- **AC-F03-80** (client integration) The over-saving warning on an edit: raising a contribution of 5,000.00 to 94,363.00 does not warn, and to 94,363.01 does. With negative unallocated savings, a changed note does not warn and 0.01 more does.
- **AC-F03-81** (client integration) A Transaction of a completed, archived or locked Goal shows the reason in place of its actions, and `E`, `D` and Delete do nothing. While `GET /api/goals` loads or fails, the actions show, and a refused write shows the server's message.
- **AC-F03-82** (client integration, unit) On golden, #22 reads "To Vacation, 9:30 am, −₹3,000.00" and #23 "From Vacation, 5:45 pm, +₹1,000.00", each with Vacation's icon and color, in the list, the panel, the delete confirm and the Dashboard's Recent Transactions. The panel's Goal links to `/goals?open=<id>`. A `goal` filter's chip reads "Vacation", and "Goal" while `GET /api/goals` loads or fails and for a deleted Goal; a view saved with it is named "Vacation". The conflict view of a Goal Transaction lists Type, Amount, Goal, Date, Time and Note.
- **AC-F03-83** (client integration, unit) Goal Transactions in the dialog: an edit disables the other group's types with its caption; moving a Transaction to another Goal sends `goalId` alone, and the conflict view names that Goal. An edit's picker lists no completed or archived Goal but its own. A Goal completed elsewhere while its Transaction's edit is open leaves the reason and Close alone, with `Ctrl+Enter` sending nothing; Escape closes it without asking. With no Goals, "Create a Goal first" leads to `/goals` and the dialog closes.

## 15. Illustrations

Illustrative, a create request:

```json
{
	"id": "0192f0c4-7a1e-7c3b-9d2a-5b8e1f0a1c01",
	"type": "expense",
	"amountMinor": 64000,
	"currency": "INR",
	"occurredAt": "2026-10-19T16:45:00Z",
	"occurredOn": "2026-10-19",
	"createdAt": "2026-10-19T16:46:12Z",
	"category": "food",
	"payee": "Swiggy",
	"description": null,
	"note": null
}
```

Illustrative, the first page of check A grouped by payee with `limit=2`, items shortened:

```json
{
	"items": [
		{ "id": "0192…", "payee": "Acme Corp" },
		{ "id": "0192…", "payee": "Sunrise Apartments" }
	],
	"nextCursor": "eyJzb3J0Ijoi…",
	"prevCursor": null,
	"currency": "INR",
	"groups": [
		{
			"key": "acme corp",
			"label": "Acme Corp",
			"count": 1,
			"inMinor": 8500000,
			"outMinor": 0,
			"toGoalsMinor": 0
		},
		{
			"key": "sunrise apartments",
			"label": "Sunrise Apartments",
			"count": 1,
			"inMinor": 0,
			"outMinor": 1800000,
			"toGoalsMinor": 0
		}
	],
	"order": "9c1f0a7e2b44d3a1"
}
```

Illustrative, a saved view:

```json
{
	"id": "0192f0c4-7a1e-7c3b-9d2a-5b8e1f0a1c02",
	"name": "Food last month",
	"filter": { "range": "last_month", "cat": ["food"] },
	"sort": "date",
	"dir": "desc",
	"group": "day",
	"version": 1,
	"createdAt": "2026-11-02T06:30:00Z",
	"updatedAt": "2026-11-02T06:30:00Z"
}
```

Illustrative, a list item for a charge:

```json
{
	"id": "0192…",
	"type": "expense",
	"amountMinor": 64900,
	"occurredAt": "2026-10-04T18:30:00Z",
	"occurredOn": "2026-10-05",
	"category": "entertainment",
	"payee": "Netflix",
	"description": null,
	"note": null,
	"source": "subscription",
	"demo": false,
	"subscription": { "id": "0192…", "name": "Netflix" },
	"dueOn": "2026-10-05",
	"edited": false,
	"version": 1,
	"createdAt": "2026-10-05T00:00:03Z",
	"updatedAt": "2026-10-05T00:00:03Z"
}
```

Illustrative, the list on a phone, with the pending P1 (M5):

```text
Transactions
(All Transactions · edited) (Food last month)  [Save as view] [Revert]
[ Search payee, note or amount     / ]  [Filters (2)]  [Day · Newest first v]
This month x   Food x                              Clear all
Count 1 (+1 pending) · In ₹0.00 · Out ₹420.00 (+₹300.00 pending) · To Goals ₹0.00

Waiting to sync                                       1 change
 (CP) Chai Point    Food   11:40 am      −₹300.00   Pending sync

Yesterday · Sun, 1 Nov                           Out ₹420.00
 (SW) Swiggy        Food   12:30 am      −₹420.00
                  [ Load more ]
```

Illustrative, the desktop page from 1180 px wide, #24 selected:

```text
Transactions                                   | Transaction                      [x]
(All Transactions · edited) [Save as view] [Revert]
[ Search ... / ] [Date: Last month v] [Type: Any v] | (SW) Swiggy
[Category: Food v] [Amount: Any v] [More v]    | −₹640.00
[Day · Newest first v]                         | Type      Expense
Last month x  Food x               Clear all   | Category  Food
Count 4 · In ₹0.00 · Out ₹6,220.00 · To Goals ₹0.00 | Date  Mon, 19 Oct, 2026 · 10:15 pm
                                               | Source    Added by you
Sat, 31 Oct                       Out ₹380.00  | Note      None
 (SW) Swiggy      Food  11:50 pm    −₹380.00   |
Mon, 19 Oct                       Out ₹640.00  | Swiggy in the last 3 months
>(SW) Swiggy      Food  10:15 pm    −₹640.00   | 4 Transactions · ₹3,290.00 · usually around the 3rd
                                               | [Edit] [Duplicate] [Delete]
                                               | E to edit · D to duplicate · Delete to delete · Esc to close
```

Illustrative, the entry dialog:

```text
New Transaction
( Expense | Income | Refund | To Goal | From Goal )
Amount     [ ₹ 640          ]
Payee      [ Swi            ]
           Matches
           (SW) Swiggy             Food · 4 times
           Use “Swi” as a new payee
           Up and down to choose · Enter to select · Esc to close
Category   [Food] [Entertainment] [Housing] [Shopping] [Transportation] [Health] [Utilities] [+ 8 more]
           From your last Swiggy Transaction
Date       [ Today, 2 Nov v ]   Time [ 12:00 pm ]
           Today or one of the 10 days before.
Description [               ]
           Shown under the payee in your list.
+ Add a note
Ctrl Enter to save     [Cancel] [Save and add another] [Save]
```
