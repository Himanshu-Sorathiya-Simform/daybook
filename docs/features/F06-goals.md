# F06 Goals

16 Oct 2026 · @Himanshu

A Goal is a savings target, such as an emergency fund, a vacation or a car. Money moves into and out of it through Transactions (contributions and withdrawals), so a Goal's progress is always the sum of its own Transactions and is never stored as a separate number. A Goal can have a target date, which gives a required monthly amount. The page compares that with the user's pace, what they have been adding each month, and says when the Goal will be reached. The user marks a Goal completed when it reaches 100%, or archives it, and decides what happens to the money in it.

Free includes 3 active Goals; Premium is unlimited. When Premium lapses, nothing is deleted: the user's chosen 3 Goals (by default the 3 oldest) stay editable, and the rest become read-only until the user upgrades or changes the choice. A locked Goal can still be archived and its money returned.

| Item       | Value                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Milestone  | M2 (Goals, states, money actions, pace, the cap). Stand-ins (D-241): before M4 no screen of this spec shows an Upgrade button, and no lapse can happen (F12), so only a test locks a Goal; before M5, writes are online only: offline, a dialog's save button rests with "You are offline. Connect to save.", a failed save keeps the dialog open, and no row or figure is pending |
| Plan       | Free: 3 active Goals. Premium: unlimited (`goals.active.max`)                                                                                                                                                                                                                                                                                                                      |
| Depends on | [F03](F03-transactions.md) (contributions and withdrawals), [P4](../platform/P4-capabilities.md) (the limit and its lock), [P2](../platform/P2-data-access-and-security.md); F12 (plan changes); F08, F09, F11, F13 read Goals                                                                                                                                                     |
| Decisions  | D-21, D-25, D-29, D-97 to D-103, D-198, D-213, D-223, D-237, D-241, D-258 to D-269, D-580, D-629, D-678 to D-711                                                                                                                                                                                                                                                                   |

## 1. User stories

- As a user, I want to create a savings Goal with a target, planned by a date or by what I can save each month, and see how far along it is.
- As a user, I want to know whether I will reach a Goal by its date at the rate I am saving, and what it would take if not.
- As a user, I want to move money into a Goal and take it out again, and when I spend it, to record the expense in the same step so it counts once.
- As a user, I want to share my unallocated savings out across my Goals in one go, for example on payday.
- As a user, I want to mark a Goal completed when I reach it, or archive one I gave up on, choose what happens to its money, and reopen it later.
- As a user, I want to undo a change I just made.
- As a Free user, I want to know clearly when I have reached the 3-Goal limit and which Goals I could complete or archive to make room.
- As a user whose Premium ended, I want to keep all my Goals and choose which 3 stay editable.
- As a user, I want to delete a Goal created by mistake, together with its Transactions if I mean to.

## 2. Scope

| In                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Stretch (M8) | Out                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create, edit, complete, archive, reopen and delete; progress and percentage; required monthly amount; pace, the month it leads to and a status; Add money, Take money out (to unallocated, to an expense, to another Goal) and Share out; an opening amount; the over-saving warning; inline Undo; the Free cap and its race-safe check; locks after a lapse and the choice of editable Goals; the list, the Timeline and the panel with its progress chart; icons and colors; offline writes | None         | Automatic completion (D-98); automatic contributions or round-ups; Goal balances held anywhere; sharing Goals; interest on savings; a page for each Goal (D-687) |

## 3. Concepts and fields

**Goal** (private)

| Field                               | Meaning                               | Required | Rules                                                                                          | Example      |
| ----------------------------------- | ------------------------------------- | -------- | ---------------------------------------------------------------------------------------------- | ------------ |
| `id`                                | UUIDv7                                | Yes      | Client-generated (ID-1)                                                                        |              |
| `name`                              | The Goal's name                       | Yes      | 1 to 60 characters (root 6.7)                                                                  | `Vacation`   |
| `targetMinor`                       | The amount to reach                   | Yes      | MON-5                                                                                          | `3000000`    |
| `targetDate`                        | When it should be reached             | No       | When set to a new value, after today (D-264) and within 30 years (BR-F06-05); `null` clears it | `2027-03-31` |
| `icon`                              | One of the fixed icons                | Yes      | BR-F06-04                                                                                      | `plane`      |
| `color`                             | One of the fixed colors               | Yes      | BR-F06-04                                                                                      | `teal`       |
| `state`                             | `active`, `completed` or `archived`   | System   | Changed by BR-F06-07 to BR-F06-10                                                              | `active`     |
| `completedAt`, `archivedAt`         | When it was completed or archived     | System   | From the change's `changedAt` (BR-F06-10); cleared on Reopen                                   |              |
| `completedMinor`                    | What it held when it was completed    | System   | Set on completion, before any money leaves; kept after; cleared on Reopen (D-680)              | `null`       |
| `keepEditable`                      | Picked to stay editable after a lapse | System   | BR-F06-13; changing it never bumps `version`                                                   | `false`      |
| `demo`                              | Loaded as demo data                   | System   | F15                                                                                            | `false`      |
| `version`, `createdAt`, `updatedAt` | P2                                    | System   | `createdAt` is client-set, at most 5 minutes after `ctx.now`; it defines "oldest"              |              |

An active Goal has none of `completedAt`, `completedMinor` and `archivedAt`; a completed one has the first two only; an archived one has `archivedAt` only.

**Derived values** (never stored). M is the current month in the profile time zone, and confirmed Transactions alone count (TXN-6).

| Value                 | Formula                                                                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Progress              | Σ `goal_contribution` − Σ `goal_withdrawal` linked to the Goal, all time (TXN-5)                                                                    |
| Progress at date D    | The same sum over Transactions with `occurred_on` ≤ D (for reports)                                                                                 |
| Percent               | Progress ÷ target, as tenths of a percent, rounded half away from zero; at most 99.9% while progress is below the target (D-693); may exceed 100.0% |
| Remaining             | Target − progress, floored at 0                                                                                                                     |
| Required monthly      | BR-F06-16                                                                                                                                           |
| This month's share    | BR-F06-33                                                                                                                                           |
| Pace, projected month | BR-F06-33                                                                                                                                           |
| Pace status           | BR-F06-34                                                                                                                                           |
| Last added on         | The latest `occurred_on` of the Goal's contributions, or `null`                                                                                     |
| Locked                | BR-F06-12                                                                                                                                           |
| All-time unallocated  | All-time net savings − all-time To Goals (TXN-5)                                                                                                    |

## 4. Business rules

**Creating and editing**

- **BR-F06-01** Creating a Goal sends `POST /api/goals` with the client id, name, target, optional date, icon, color and `createdAt`. A new Goal is `active`. An id the user already has answers 200 with that Goal before the currency, date and limit checks, as a Transaction create does (API-5, D-493). The id is read again after the advisory lock, so a repeat that waited on the first request answers 200 and never the limit's 403 (as D-495). A `createdAt` more than 5 minutes ahead is 422 `validation_failed` on `createdAt`.
- **BR-F06-02** The Free cap (D-99, P4): before inserting, the handler takes the `goals.active.max` advisory lock (P4, BR-P4-08; SRV-7) and counts the user's active Goals. If the count is at or above the limit, it returns 403 `premium_required` with `{ capability: "goals.active.max", limit, current }`. After a lapse the count can be above the limit (5 against 3). The client opens the limit popover instead of the form (BR-F06-30).
- **BR-F06-03** Editing changes name, target, target date, icon and color. It is allowed only on active, unlocked Goals (BR-F06-12). Lowering the target below progress is allowed; the Goal is then over 100% and offers Mark as completed. A field sent with its stored value is no change and is not judged again; an edit in which nothing differs answers 200 with the Goal as it is and no new version, as F05's does (D-604).
- **BR-F06-04** Icons and colors come from fixed lists (D-103, D-262), so every Goal is recognizable at a glance and F15's demo Goals always resolve.

    - **Icons** (lucide names): `piggy-bank` (the default), `shield`, `plane`, `house`, `car`, `bike`, `graduation-cap`, `laptop`, `smartphone`, `camera`, `gift`, `heart`, `baby`.
    - **Colors** (design tokens): `blue` (the default), `teal`, `green`, `lime`, `amber`, `orange`, `pink`, `purple`.

    Goal colors are separate tokens with light and dark values, so a Goal never takes a category's chart color (CAT-4). They color marks only (bars, icons, chart lines); the text beside them stays in ink.

- **BR-F06-05** A target date sent with a value different from the stored one must be after today, and at most the last day of the month 360 months after M (D-691); `null` removes it. A date that later passes is kept, and the Goal shows "Target date passed." (BR-F06-34).
- **BR-F06-06** Contributions and withdrawals are Transactions (D-21). They are written by this spec's dialogs (BR-F06-24 to BR-F06-26) and by F03's dialog with a Goal chosen. Whichever way they are written, F03 enforces the Goal rules:
    - what the Goal accepts (BR-F06-11; F03, BR-F03-13);
    - progress can never go below zero (F03, BR-F03-14; D-223);
    - a demo Transaction cannot move to a non-demo Goal (D-237).
- **BR-F06-41** **An opening amount** (D-684). `POST /api/goals` may carry `opening: { id, amountMinor, occurredAt, occurredOn }`, a first contribution written in the same transaction as the Goal. It is an ordinary contribution under F03's rules: its id, dates and entry window are checked with the Goal's `createdAt` as its recording time. It must not exceed the target: 422 on `opening.amountMinor`. An `opening.id` already in use is 409 `id_conflict`, and the Goal is not created. A create answered from an existing id writes no opening amount; it answers with the one already written, when it is on that Goal, so the create can still be undone (BR-F06-32).

**States (D-98)**

- **BR-F06-07** Mark as completed is offered, and allowed, only when the Goal is active, unlocked, and its confirmed progress is at least its target. Completion is never automatic (D-98). The server checks the three conditions in this order, before any money moves:
    1. **Not active:** 422 `validation_failed` on `state` (BR-F06-10).
    2. **Locked:** 422 `goal_read_only` (F03, BR-F03-13).
    3. **Below target:** 422 `goal_not_reached`.
- **BR-F06-08** Archive is allowed on any active Goal, locked or not. It frees a slot.
- **BR-F06-09** Reopen turns a completed or archived Goal back into an active one. It needs a free slot (D-99), and it clears `completedAt`, `completedMinor` and `archivedAt`. Locks follow SRV-7: the profile, then the same advisory lock and at-or-above count as BR-F06-02, then the versioned update of the Goal. Money already taken out stays out, so a reopened Goal shows what is in it now.
- **BR-F06-10** State changes (D-268) are `PATCH` requests with `state` and `changedAt`, and `money` when money is to leave (BR-F06-43), under the Goal's row lock and `If-Match`. Sending them with an edit's fields is 422 `validation_failed`. BR-F06-47 gives the order of the checks.

    - **The timestamp:** `completedAt` or `archivedAt` is `changedAt`, clamped between the Goal's `createdAt` and `ctx.now`; a `createdAt` ahead of `ctx.now`, which BR-F06-01 allows by up to 5 minutes, wins. `changedAt` must lie from 90 days before to 5 minutes after `ctx.now` (D-267), else 422 `validation_failed` on `changedAt`. An edit synced first therefore never moves a queued archive to the sync time.
    - **Allowed transitions:**

        | From                   | To        | Rule      |
        | ---------------------- | --------- | --------- |
        | active (unlocked)      | completed | BR-F06-07 |
        | active (locked or not) | archived  | BR-F06-08 |
        | completed or archived  | active    | BR-F06-09 |

    - **Any other request:** a transition not in the table, including one to the current state, returns 422 `validation_failed` on `state`, for example "Vacation is already archived." Undo alone may also put a reopened Goal back (BR-F06-32).

- **BR-F06-11** What a Goal accepts depends on its state (D-678):

    | Goal                  | Contribution | Withdrawal                          | Edit or delete one of its Transactions | Edit the Goal | State change      |
    | --------------------- | ------------ | ----------------------------------- | -------------------------------------- | ------------- | ----------------- |
    | Active, unlocked      | Yes          | Yes                                 | Yes                                    | Yes           | Complete, Archive |
    | Active, locked        | No           | Only as part of Archive (BR-F06-43) | No                                     | No            | Archive           |
    | Completed or archived | No           | Yes                                 | No                                     | No            | Reopen            |

    Any Goal can be deleted (BR-F06-19, BR-F06-20). Everything refused here is 422 `goal_read_only` with `details: { goalId, state, locked }`. A completed or archived Goal with money in it says so and offers Take money out, so its money is never stuck behind a reopen that needs a free slot.

- **BR-F06-43** **Money in a state change** (D-679). Complete and Archive ask what happens to the money in the Goal, and do it in the same transaction as the change.

    - **`money` is one of:** `{ kind: "keep" }`, which moves nothing and is what an absent `money` means; or `{ kind: "take-out", withdrawalId, amountMinor, currency, occurredAt, occurredOn, createdAt, to }`, with `to` as in BR-F06-25.
    - **All of it or none:** `amountMinor` must equal the Goal's confirmed progress under the lock. If another device moved money meanwhile, the request is refused with 422 `validation_failed` on `money.amountMinor` and `details: { progressMinor }`, and nothing changes, so the user never confirms one figure and gets another. A Goal with nothing in it accepts only `keep`: the same refusal, with "There is no money to move." One withdrawal is at most MON-5's largest amount, so a Goal that holds more is emptied with take-outs first, or ends with its money kept.
    - **A locked Goal** may send it with Archive (D-678). Its money can go to unallocated, to an expense, or to an editable Goal.
    - **Reopen** takes no `money`: 422 `validation_failed` on `money`.
    - **The defaults** are the dialogs', not the API's: Complete starts on keeping it, Archive on returning it (BR-F06-28).

**Money in and out** (D-681)

- **BR-F06-24** **Add money** opens from the panel, for an active, unlocked Goal: "Add money to Vacation".
    - **Amount,** focused, starting at the suggestion (BR-F06-42), under F03's amount rules.
    - **Quick amounts,** up to three, without repeats, only when above zero and at most the largest amount of one Transaction (MON-5), in this order: this month's share, "₹5,000.00 keeps March on time" (a `monthly` Goal); the pace, at most what remains, "₹5,000.00, your usual month" (a Goal without a date); the last contribution when it is less than what remains, "₹3,000.00 like last time"; and what remains, "₹25,000.00 finishes it". The last contribution comes from the Goal's Transactions, and its chip is left out while they load or when they fail.
    - **What changes,** once the amount is valid: the Goal's amount and percent, "Needed to make March" (or "Target reached"), and unallocated savings, each before and after.
    - **The over-saving warning** (BR-F06-17).
    - **"Today, 2 Nov"** with "Change date or add a note", which shows Date ("Today or one of the 10 days before.") and Note. There is no time field: the Transaction has the current time, on the chosen date.
    - **The button** reads "Add ₹5,000.00", or "Add money" without a valid amount. It writes one contribution through `POST /api/transactions` (F03).
- **BR-F06-25** **Take money out** opens from the panel for any Goal with money in it that is not locked: "Take money out of Vacation". It is `POST /api/goals/[id]/take-out` with `{ withdrawalId, amountMinor, currency, occurredAt, occurredOn, createdAt, to }`, which writes one withdrawal and what `to` adds, in one transaction:

    | `to`                                       | Also writes                                                        | The dialog's choice                                                                                                                                                                                         |
    | ------------------------------------------ | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
    | `{ kind: "unallocated" }`                  | Nothing                                                            | "Back to my unallocated savings": "It stays yours to spend or save. It isn't counted as spending." (the default)                                                                                            |
    | `{ kind: "expense", id, payee, category }` | An expense of the same amount, under F03's rules for an expense    | "I spent it": "Also adds the expense, so you enter it once.", with Payee and Category                                                                                                                       |
    | `{ kind: "goal", id, goalId }`             | A contribution of the same amount to another active, unlocked Goal | "To another Goal" (or "To Emergency fund" when there is only one): "Moves it in one step.", with "Which Goal" when there are several, and that Goal's percent before and after. Left out when there is none |
    - **Every row** is an ordinary Transaction: source `manual`, the same `occurredAt`, `occurredOn` and `createdAt`, no note. The rows are not linked: changing one later never changes the other (D-681).
    - **The amount** is at most what is in the Goal, else 422 on `amountMinor`: "You can take out at most ₹5,000.00 from Vacation." Under the field stand "₹5,000.00 is in Vacation." and "Take all of it", which fills it in. The field starts empty.
    - **The same Goal** as `goalId` is 422 on `to.goalId`.
    - **The choices** stand under "Where is it going?". The chosen one's boxes (Payee and Category, or Which Goal) stand right under it, and Tab goes from the choice to them. Payee suggests the user's payees as F03's dialog does, and one that is chosen fills its last category (D-698). There is no date field: the rows are dated now.
    - **What changes** shows the Goal, "Spending in November" for an expense, from F03's summary (D-697), and unallocated savings ("no change" when it stays the same).
    - **The button** reads "Take out ₹2,000.00", "Take out and add expense" or "Move ₹2,000.00", or "Take money out" without a valid amount.

- **BR-F06-26** **Share out** adds to several Goals in one save. It opens from "Share it out" in the summary while unallocated savings are not negative and some active, unlocked Goal is below its target. It is `POST /api/goals/share` with `{ items: [{ id, goalId, amountMinor }], currency, occurredAt, occurredOn, createdAt }`: 1 to 50 items, each with its own Goal, each written as one contribution.
    - **All or nothing:** a missing Goal is 422 `parent_missing` and one that takes no contributions is 422 `goal_read_only`, each naming the Goal in `details.goalId`, and no row is written.
    - **The dialog,** "Share out your savings", shows "Unallocated now", then each such Goal in the page's order with its bar, "16.7% → 33.3%", why the amount was suggested, and an amount; then "Going to Goals" and "Left unallocated". The reasons are "₹5,000.00 keeps March on time", "on time this month", "due by 30 Nov", "your usual month is ₹5,000.00" and "no usual amount yet".
    - **It starts** with each Goal's suggestion, in the page's order, never more in all than the unallocated savings: once they run out, the rest start at 0 (BR-F06-42). "Clear amounts" empties them. An empty amount is 0 and is not sent.
    - **The button** reads "Add ₹10,000.00 to 2 Goals", or "Add to Goals", resting, while the total is 0. A total above the unallocated savings shows "This is more than your unallocated savings. You can still save it."
- **BR-F06-42** **The suggested amount** for a Goal is, at most what remains: all that remains when its status is `dueThisMonth`; else this month's share when it has one; else the pace less what this month already has, at least 0; and 0 for a Goal with no pace yet. The dialogs start with at most the largest amount of one Transaction (MON-5).
- **BR-F06-44** **Checks shared by the money requests,** share out, take out and `money` alike. Share out and take out run them in F03's order, and `money` in BR-F06-47's: the shape; the profile lock; an answer for ids already written; the currency; the dates (F03's future limit and entry window, on the request's one date); the Goals, locked in id order, then their state and floor; the writes.
    - **A retry:** when every id the request names is already one of the user's Transactions, it answers 200 with those rows and writes nothing (API-5). When only some are, one belongs to someone else, or a row is not on the Goal the request names for it, it is 409 `id_conflict`. The ids are read again once the Goals are locked, before their state and floor are judged, so two copies of one request at once write it once and both answer 200.
    - **Ids** within one request must differ: 422 `validation_failed`.
    - **Versions:** money never changes a Goal's `version`, since progress is not stored. A state change with money bumps it once, for the state.

- **BR-F06-47** **A `PATCH` is checked in this order,** and the first failure answers:
    1. the shape, `to.goalId` equal to the Goal itself included; an `[id]` that is not a UUID is 404;
    2. the profile lock, then the advisory lock for a Reopen;
    3. the currency, `changedAt`, and the money's dates;
    4. the Goals it touches, locked in id order: 404 when the Goal is missing;
    5. a retry: when every id in `money` is already written (BR-F06-44), 200 with the Goal as it now is and those rows;
    6. the version: 409 `version_conflict`;
    7. the state and the lock: for an edit, 422 `goal_read_only` unless the Goal is active and unlocked, even when nothing differs; for a state change, the transition (422 on `state`), then the lock (Complete only);
    8. for a Reopen, the free slot (403); for a Complete, the target (`goal_not_reached`); for an edit, the target date, when it changes;
    9. the money: the amount, then what `to` names.

**Undo** (D-685)

- **BR-F06-31** After each confirmed write other than a delete or a choice of editable Goals, an inline notice with Undo confirms it, never a toast. It shows in the panel when it is about the selected Goal, and above the list otherwise, with Dismiss in both. When the button that had the focus is gone after a write, an Undo or a Dismiss, the focus moves to the Goal's row, or to New Goal when the Goal is gone (NFR-13). A focus that was on the row of a deleted Goal goes to the row beside it, as in any list. A notice in the panel scrolls into view, since the button that wrote can be far below it.
    - **What is selected** (D-704): the Goal a write is about, when the panel is docked or a Goal was selected; its group opens when the write completed or archived it. A delete clears the selection, and Share out leaves it as it was.
    - **The words:** "Added ₹5,000.00 to Vacation." (and " It has reached its target." when it has just done so); "Took ₹2,000.00 out of Vacation." followed by " ₹2,000.00 is back in your unallocated savings.", " ₹2,000.00 recorded as spent at IndiGo." or " ₹2,000.00 moved to Emergency fund."; "Added ₹10,000.00 to 2 Goals."; "New laptop created." (and " ₹5,000.00 added from your unallocated savings."); "Vacation saved."; "Vacation completed." and "Vacation archived.", each with the same endings; "Vacation reopened."
    - **A delete** shows "Vacation deleted." or "Vacation deleted with its 3 Transactions.", with Dismiss and no Undo.
    - **No Undo is offered** for Complete or Archive when the active Goals left are still at or above the limit, which is always so for a locked Goal: putting it back would need a slot that isn't free (BR-F06-09).
    - **How long:** until Undo, Dismiss, the next write or midnight in the profile time zone, as F05's (BR-F05-33). While Undo is on its way its buttons rest.
    - **A failed Undo** changes nothing, and the notice reads why, with Dismiss: "The Goal could not be saved. Check your connection and try again.", "This Goal was deleted on another device.", the limit message for a 403, or, for a 422, "This change can't be undone any more." A 409 opens the conflict view when it carries a Goal, and otherwise reads "This was changed on another device, so it can't be undone."
    - **A write with no dialog** (Reopen) that is refused or offline reads its reason in the same notice, as F05's do (BR-F05-51).
- **BR-F06-32** Undo is one request, `POST /api/goals/undo` with `{ transactions: [{ id, version }], goal }`, and one transaction. The client names what it undoes; the server never looks the earlier write up.
    - **`transactions`:** up to 50 rows the write created, each deleted at its version. A row changed since is 409 `version_conflict` and nothing is undone. A row the user does not have, deleted or never theirs, is skipped, so a repeated Undo answers 200. Only `manual` Goal rows are accepted, and with them at most one expense, whose amount equals that of a withdrawal in the same request; anything else is 422 `validation_failed` on `transactions`. That includes an expense whose withdrawal is already gone: nothing is undone, rather than half of it.
    - **`goal`** is `null` when only money moved, or `{ id, version, previous }`, with `previous` one of:
        - **the values an edit changed,** any of `name`, `targetMinor` (with `currency`), `targetDate`, `icon` and `color`, restored on an active, unlocked Goal. A target date that has passed may be put back, which an edit refuses;
        - **the earlier state,** `{ state, completedAt, completedMinor, archivedAt }`, consistent as in section 3. It undoes Complete or Archive (to active) or Reopen (to completed or archived, each time between the Goal's `createdAt` and `ctx.now`, or at `createdAt` when that is the later (BR-F06-10), and `completedMinor` at least the target and, being a sum, at most what MON-6 can read; else 422 on that field of `goal.previous`). The server cannot tell whether the Goal was ever in that state, and does not need to: the values are the user's own record, and the version rules out any later change. Back to active needs a free slot, with BR-F06-09's lock and count: 403 `premium_required` without one. Any other pair of states is 422 on `goal.previous.state`;
        - **`null`,** which undoes a create: the Goal is deleted with its opening amount, which `transactions` lists. It may list that one contribution of this Goal and nothing else (422 on `transactions`). A Transaction of the Goal that is not listed is 409 `has_dependents` with `details.count`, how many the Goal has in all, as a delete's. A lock does not stop it, as with any delete.
    - **Goal rules still hold,** judged by the state Undo leaves: a contribution is removed only from an active, unlocked Goal, a withdrawal from any Goal that is not locked, and no Goal may end below zero (422 `validation_failed` on `transactions`).
    - **Refusals by a Goal's state or lock** are 422 `goal_read_only`, with "This change can't be undone any more."
    - **Sent again** once it is done, with none of its rows left, it answers 200 and changes nothing: when `goal` is `null`, when a create's Goal is gone, or when the Goal is one version on and already as `previous` says.
    - **Empty:** a request with no rows and no `goal` is 422.
    - **Locks** follow SRV-7: the profile, the advisory lock when a Goal becomes active, every Goal the request touches in id order, then the rows.
    - **The answer** is 200 with the Goals as they now are and `deletedTransactions`.

**Locks after a lapse (D-29, D-258)**

- **BR-F06-12** Locks are computed, never stored, so nothing has to run when Premium ends or returns.

    - **Inputs:** L is the resolved `goals.active.max` (3 on Free, `null` on Premium); A is the user's active Goals.
    - **No locks:** when L is `null`, or A has at most L Goals.
    - **Otherwise, the editable Goals:** the Goals in A with `keepEditable`, topped up with the oldest remaining Goals in A (by `createdAt`, then `id`) until there are L of them. Any extra picked Goals beyond L are taken oldest first.
    - **Locked:** every other Goal in A.

    Every endpoint that writes a Goal or its Transactions computes this inside its transaction, after locking the Goals it writes (P4, BR-P4-03).

- **BR-F06-13** The user chooses the editable Goals with `PUT /api/goals/editable { goalIds }`.
    - **Accepted only:** when locks exist, with exactly L distinct ids, all of them active Goals of the user. Otherwise 422.
    - **Locks, in SRV-7 order:**
        1. Update the profile's `goalsChosenAt` to `ctx.now` first. That takes the profile lock in its write mode, and it is never upgraded later.
        2. Take the advisory lock of BR-F06-02.
        3. Lock every Goal of the user, whatever its state, with `SELECT ... FOR UPDATE ORDER BY id`.
    - **The write:** it validates the ids, sets `keepEditable` on the chosen Goals and clears it on every other Goal. Neither change bumps `version` or `updatedAt`, so queued Goal edits never conflict with a choice.
- **BR-F06-14** A locked Goal shows a lock badge. Its Transactions open read-only with "Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals." Its panel adds "You can still archive it and get its money back." with Choose Goals, and Upgrade from M4. It allows only Archive, with its money (BR-F06-43), and Delete.
- **BR-F06-15** The lapse banner (root 5.5) reads "Premium ended, so 2 Goals are locked. Choose which 3 stay editable." ("1 Goal is locked" for one) with Choose, and Upgrade from M4. It shows while two things hold:

    - some Goal is locked;
    - the profile's `goalsChosenAt` is empty, or earlier than `lapseSeenAt` in F12's plan record: the request-clock time when Daybook saw the latest Premium end.

    A second lapse therefore asks again. After a choice, a notice stays on `/goals` only: "2 Goals are locked." with Change, and Upgrade from M4.

    - **Where it shows** (D-703): on `/goals`, in its place there (BR-F06-22); on every other page, at the top as a global banner; never twice. Choose opens the choose dialog (BR-F06-40). From another page it goes to `/goals?choose=1`, which opens the dialog once the Goals have loaded; with no locked Goal it opens nothing, and the parameter is removed either way.
    - **Computed on the server:** `/api/me` (persisted) and the Goals summary both carry `lockedCount` and `needsChoice`, so the banner works offline from the last answer. F12's plan record supplies `lapseSeenAt` (BR-F12-11); without a plan record it is empty, and a lock with no choice made needs one. It uses Daybook's clock, not Stripe's, so a Stripe test clock cannot put it in Daybook's future.

- **BR-F06-40** The choose dialog, "Choose 3 Goals to keep editable", lists every active Goal, oldest first, as a checkbox with its icon, name, "₹10,000.00 of ₹1,00,000.00 · last added 2 Oct" (or "nothing added yet") and "Stays editable" or "Locked", the Goals editable now being checked. It says "Nothing is deleted. The others stay visible but can't change, and you can still archive them and get their money back." with "2 of 3 chosen", Not now and Save choice, which rests until exactly L are chosen. The Goals editable now can be saved as they are, which is a choice too. A saved choice has no Undo and no notice of its own: BR-F06-15's notice stays, with Change. When the Goals are read again while it is open, the picks stay, less any that ended or was deleted, and with nothing locked any more it says "Every Goal is editable, so there's nothing to choose." in place of the list (D-711). From M4 it adds "Or keep every Goal editable." with Upgrade.

**Calculations shown**

- **BR-F06-16** The required monthly amount (D-101, D-261) takes the first matching case, for an active Goal; a completed or archived one is `none`:
    1. **Progress at or above target:** `reached`.
    2. **No target date:** `none`.
    3. **The target date is before today:** `passed`, with no amount.
    4. **Otherwise,** let m be the number of calendar months after the current month, up to and including the target month:
        - **m = 0** (the target is today or later this month): `dueThisMonth`, the whole remaining amount.
        - **m ≥ 1:** `monthly`, remaining ÷ m, rounded up to the minor unit (MON-7).
- **BR-F06-17** The over-saving warning (D-102) appears in Add money, in Share out, under the opening amount of a new Goal (D-702) and in F03's dialog when new contributions are larger than all-time unallocated savings. It never blocks. In Add money and under the opening amount it reads "This is more than your unallocated savings of ₹89,363.00. You can still save it.", with a negative figure shown as 0.00.
- **BR-F06-18** Percent above 100.0% is shown as it is ("112.0%"). The progress bar stops at full, and the status adds "Over target by ₹3,600.00."
- **BR-F06-33** **Pace** (D-682), for an active Goal; a completed or archived one has `null` for all three. Integers only; month arithmetic is on calendar months.
    - **`paceMinor`:** contributions less withdrawals dated in the n full months before M, ÷ n, rounded half away from zero, with n the smaller of 3 and the number of months from the month of the Goal's `createdAt`, in the profile zone, to M. A month with nothing in it counts. It is `null` when n is 0, and can be zero or negative.
    - **`projectedMonth`:** the month M + ⌈remaining ÷ pace⌉, as `YYYY-MM`. It is `null` when the pace is `null`, zero or negative, when nothing remains, or beyond 600 months.
    - **`startNowMinor`,** this month's share: what M takes when it counts too. Only with `monthly`, else `null`. With P the progress before M, and A the net added in M: ⌈(target − P) ÷ (m + 1)⌉ − A, at least 0 and at most what remains.
- **BR-F06-34** **`paceStatus`** is the first that matches, and `null` for a completed or archived Goal. The page shows it as text, never only as a color:

    | Status    | When                                                                 | In the row                                                                                                                             |
    | --------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
    | `reached` | `requiredStatus` is `reached`                                        | "Target reached." with BR-F06-18's line, and Mark as completed                                                                         |
    | `passed`  | `requiredStatus` is `passed`                                         | "Target date passed. ₹15,000.00 to go." and Choose a new date                                                                          |
    | `due`     | `requiredStatus` is `dueThisMonth`                                   | "Due this month. ₹4,000.00 by 30 Nov."                                                                                                 |
    | `onTime`  | `monthly`, something was added in M (A > 0) and `startNowMinor` is 0 | "On time this month. Keep adding ₹5,000.00 a month to make March."                                                                     |
    | `early`   | The pace is `null`                                                   | "Your pace shows after a full month."                                                                                                  |
    | `onPace`  | `monthly`, and the pace is at least the required monthly amount      | "On pace. At your pace, about May 2027."                                                                                               |
    | `behind`  | `monthly`, otherwise                                                 | "Behind. At your pace, about Sep 2027, 6 months late." or, with no projected month, "Behind. Nothing added in the last 3 full months." |
    | `noDate`  | No target date, and the pace is above 0                              | "At your pace, about May 2028."                                                                                                        |
    | `idle`    | No target date, otherwise                                            | "Nothing added in the last 3 full months."                                                                                             |
    - A `noDate` Goal whose projected month is beyond the limit, and a `behind` one with a pace above zero in the same case, read "At your pace, over 50 years.", after "Behind." for the second.
    - "Nothing added in the last 3 full months." names the months the pace covers: "in the last full month" for one, "in the last 2 full months" for two. With money taken out and a negative pace it reads "More taken out than added" in place of "Nothing added".
    - A locked Goal reads "Locked. Its Transactions can't change." instead.
    - A month is named "March", and "March 2028" when it is 12 or more months away and in another year.

- **BR-F06-35** **Order** (D-688). Active Goals run: `reached`, then `passed`, then the rest. Within each, the nearest target date comes first and those without one last; ties by `createdAt`, then `id`. Completed Goals run by `completedAt` and archived ones by `archivedAt`, newest first, then `id`. The server returns the list in this order, active, completed, archived, and the dashboard's widget uses it too (F08, BR-F08-13).
- **BR-F06-36** **The summary** of `GET /api/goals`, over confirmed Transactions (D-683):
    - `activeCount` and `limit`; `lockedCount` and `needsChoice` (BR-F06-15);
    - `savedMinor`: Σ progress of every Goal, whatever its state; `unallocatedAllTimeMinor`; and `netSavingsAllTimeMinor`, their sum, "Everything you've saved";
    - `toGoals: { thisMonthMinor, lastMonthMinor }`: To Goals in M and M − 1 (TXN-5), which can be negative;
    - `keptMonthlyMinor` and `spentMonthlyMinor`: net savings (before Goals) and spending of the n full months before M, ÷ n, rounded half away from zero, with n the smaller of 3 and the number of months from the user's first Transaction to M. A month with nothing in it counts as zero. Both are `null` when n is 0.

**Deleting (D-100, D-263)**

- **BR-F06-19** A Goal with no Transactions is deleted directly, after "Delete Vacation?" with "It has no Transactions, so nothing else changes. This can't be undone."
- **BR-F06-20** A Goal with Transactions is deleted with them, or archived instead.

    - **The dialog,** "Delete Vacation?", says "Its 3 Transactions are deleted too, so past months change.", then what changes: To Goals of up to 3 months, newest first, before and after ("2 earlier months change too." for the rest), and unallocated savings. The months come from the Goal's Transactions, and each month's To Goals from F03's summary (D-697). While the Transactions load, the month lines are a skeleton; when they fail, the lines are left out. Either way the Goal can be deleted, since the count comes from the Goal itself. It ends "Income and spending don't change. This can't be undone." and, for an active Goal, "To keep the history, archive it instead.", which opens Archive. The buttons are "Keep Vacation" and "Delete Goal and 3 Transactions".
    - **A month whose figure stays the same,** because the Goal's money came in and left again within it, is neither named nor counted (D-710).
    - **The request:** `DELETE` with `{ withTransactions: true, count }` deletes the Goal's Transactions, then the Goal, in one transaction, under the profile lock and the Goal lock (SRV-7).
    - **The count** is the number the dialog named. When the Goal now holds another number, it is 409 `has_dependents` with `details.count`, nothing is deleted, and the dialog says so and shows the new number (D-692). Money never bumps a Goal's `version`, so `If-Match` alone would not notice.
    - **Without the flag:** a Goal with Transactions returns the same 409. `count` is required with the flag, and refused without it (422).
    - **Already gone:** a 404 counts as done, since the Goal is as asked: another device deleted it, or an earlier press got through without an answer (D-709).
    - **An expense a take-out wrote** has no Goal, so it stays, and so does a contribution moved to another Goal.

- **BR-F06-21** Every Goal write takes the profile lock first (D-213). Requests that send an amount carry `currency`. Goals are offline-writable (D-46).

**Pages** (D-686, D-687, D-689)

- **BR-F06-22** `/goals` shows, top to bottom:

    1. **The header:** the title "Goals"; the active count, "2 of 3 active" on Free and "2 active" on Premium; "as of 14:05" when offline (section 10); "Show Goals as" with List and Timeline from 768 px, when there is an active Goal; and New Goal.
    2. **The lapse banner or notice** (BR-F06-15).
    3. **The summary:**
        - "Saved in Goals" with `savedMinor`, large, then "₹1,15,000.00 to go" (Σ remaining of the active Goals, left out at 0) and "₹3,000.00 added in November", "₹1,000.00 taken out in November" or, with nothing in M, "₹7,000.00 added in October, nothing yet in November" ("taken out" when October's is negative, and "nothing added in October or November" when both are 0);
        - "Everything you've saved" with `netSavingsAllTimeMinor`, a split bar, "In Goals" and "Unallocated", and "Share it out" (BR-F06-26). A negative unallocated figure reads "More is set aside in Goals than you've saved." instead of the button.
    4. **The Undo notice,** when it is not shown in the panel (BR-F06-31).
    5. **Active Goals** under "Active · 2" with what is left to go, as the List or the Timeline. With none: "No active Goals." and "Reopen one below, or start a new one." with New Goal.
    6. **"Completed · 1"** and **"Archived · 1"**, each only when it has Goals, collapsed until pressed, with "₹2,000.00 still in it" ("in them" for several) while collapsed and money is left, and "Newest first" while expanded.

    **A row** is a button that selects the Goal. It has the Goal's icon in its color, name and badges ("Locked", "Pending sync", "Not saved"), "₹5,000.00 of ₹30,000.00", a bar, "16.7% · by 31 Mar 2027" (or "· no date"), "₹6,250.00 a month to make March" for a `monthly` Goal, and the status (BR-F06-34), whose action is a button of its own beside it. A completed row reads "Reached ₹30,000.00" and "Completed 28 Mar 2027 · ₹30,000.00 still in it" (or "Nothing left in it"); an archived one "₹5,000.00 of ₹30,000.00" and "Archived 4 Jul 2026 · Nothing left in it".

    **The remembered view** is `daybook.goals.view`, also in the cookie `daybook_view_goals`, which the server reads so a remembered Timeline is drawn at once (D-629). Below 768 px only the List shows.

    **Deep link:** `/goals?open=<id>` selects that Goal and shows it in the panel, opening the drawer below 1180 px and expanding Completed or Archived when it is there. The view stays as it is: both views have the Completed and Archived groups below them, and only active Goals are drawn on the Timeline. An unknown id selects nothing, and the parameter is removed either way. F09's chart and F13's search link here.

- **BR-F06-23** **The panel** is docked from 1180 px and otherwise a drawer over a scrim, closed by Close details, the scrim or Escape; a full-width sheet below 768 px. It is hidden while loading, on error and when there is no Goal, and scrolls inside its frame, as F05's does (BR-F05-40).

    **With no selection** (docked only):

    - "Your Goals", "Each month": "To make every date" (Σ required monthly of the unlocked `monthly` Goals, naming them, or "No Goal has a date ahead"); "You've been adding" (Σ of the active Goals' paces above zero), "Average of the last 3 full months, or fewer for newer Goals"; and "You keep" (`keptMonthlyMinor`, left out when `null`), "Income minus spending, before Goals, on average";
    - "How Goals work": "Adding money to a Goal sets it aside. It isn't spending, so your savings stay the same.", "When you spend from a Goal, choose "I spent it" so the money counts once." and "Money you haven't set aside is your unallocated savings.";
    - the hint "Select a Goal to see its progress. Up and down arrows move."

    **With a selection:**

    1. "Goal", "Completed Goal" or "Archived Goal", Close details, the icon, name and badges, and "Started 1 Sep 2026".
    2. The amount in it, large, with "of ₹30,000.00 · 16.7%" and the bar, or "in it now" for a completed or archived Goal.
    3. The Undo notice, when it is about this Goal.
    4. "Target reached." with BR-F06-18's line and Mark as completed, for an unlocked `reached` Goal.
    5. **Add money** and **Take money out**, each only when the Goal accepts it (BR-F06-11) and, for the second, has money in it. Add money is the primary button, or Take money out where it is alone. Below 768 px they stay at the bottom of the sheet, at least 48 px tall.
    6. **The plan:**
        - for a `monthly` Goal: "You're adding about ₹2,500.00 a month." ("Too early for a pace." for `early`, or BR-F06-34's "Nothing added…" line), then "March needs ₹6,250.00 a month from December, or ₹5,000.00 if you also add in November.", the last part only when this month's share is above 0, with "Change the date or target" when `behind`. This button, Set a date and Choose a new date, here and beside a row's status, all open Edit with "By a date" chosen and "Reach it by" focused (D-707);
        - for `onTime`: "On time this month. You've added ₹5,000.00. Keep adding ₹5,000.00 a month to make March.";
        - for `noDate`: "You're adding about ₹5,000.00 a month. At your pace, about May 2028." with Set a date, which `idle` offers too;
        - for `due`, `passed` and an `early` Goal without a date, the status; `passed` offers Choose a new date;
        - for a locked Goal, BR-F06-14's text;
        - for a completed Goal: "Completed 28 Mar 2027 with ₹30,000.00." and "₹30,000.00 is still in it. Take it out when you spend it." or "Nothing is left in it."; for an archived one "Archived 4 Jul 2026." and "₹5,000.00 is still set aside in it." or "Nothing is left in it."
    7. **The progress chart** (BR-F06-38).
    8. **"Money in and out":** the 5 latest Transactions, each with its date, "Added" and "₹3,000.00" or "Taken out" and "−₹1,000.00", then "See 3 Transactions", which opens `/transactions?goal=<id>`. It is left out when the Goal has none, and when the read failed, which the chart says once for both.
    9. **Actions:** Edit and Archive, or Archive alone when locked, or Reopen; then Delete in the danger style.
    10. **The hint,** naming only the keys that act: "A to add money · T to take money out · E to edit · Delete to delete · Esc to close".

- **BR-F06-27** **The Goal form,** "New Goal" or "Edit Vacation", is a bottom sheet on phones (D-400). It asks for:
    - **"What are you saving for?"** ("Name" on Edit), focused, with the placeholder "Vacation, car, emergency fund…", beside the icon. Until the user picks one, the icon and color are suggested from the name, on the device (BR-F06-48; "Icon and color are suggested from the name."); "Change icon and color" shows both lists as radio groups with a name for each choice.
    - **Target.**
    - **"How do you want to plan it?"**
        - "By a date": "Reach it by", a date from tomorrow to 30 years ahead, starting at the last day of the month 6 months ahead;
        - "By a monthly amount" ("By amount" on phones): "I can save each month". The form turns it into a date, the last day of the month M + ⌈remaining ÷ amount⌉, and sends that; the amount itself is not stored. When nothing remains to save, it sends no date. Over 360 months is refused in the form;
        - "No plan", which sends no date.

        On Edit it starts on "By a date" for a Goal with a date and on "No plan" for one without.

    - **What the plan means,** once the target is valid: "₹6,250.00 a month from December, or ₹5,000.00 if you also add this month." for a date; "8 months at ₹10,000.00, so you reach it by 31 Jul 2027." for an amount; "₹4,000.00 by 30 Nov." for a date this month; "You already have this much. It will be ready to mark as completed."; "Enter an amount to see the date."; or, with no plan, "No date and no monthly amount. Daybook shows when you'd reach it at your own pace." A dated plan adds, when they apply, "Your other Goals need ₹6,250.00 a month, so that's ₹16,250.00 in all." (the other active, unlocked `monthly` Goals) and "You've kept about ₹61,391.50 a month lately." (`keptMonthlyMinor` above 0). In detail:
        - "or ₹5,000.00 if you also add this month" is left out when this month's share is 0;
        - with a monthly amount, "in all" counts the amount as typed, one month reads "1 month at ₹25,000.00", and an amount that takes over 360 months shows its message at once instead of a meaning;
        - a passed date that has not been changed reads "Target date passed.";
        - an opening amount that is not valid counts as nothing.
    - **"Already saved some?"**, optional, on New Goal only: the opening amount (BR-F06-41), with "Added today from your unallocated savings, ₹89,363.00.", without the figure when it is not above 0.

    **On Edit** each changed field shows "Was Vacation" as its hint ("Was no date" for a date where there was none, "Was Plane, teal" for the icon and color). The date's hint shows under the field of the chosen plan, or under the choice for "No plan". Saving with nothing changed closes the form and sends nothing. The buttons are "Create Goal" and "Save changes".

- **BR-F06-28** **Complete and Archive** each ask where the money goes, with BR-F06-25's choices plus keeping it:
    - **Complete,** "Vacation reached its target": a full bar, "₹30,000.00 of ₹30,000.00", "Started 1 Sep 2026", then "What happens to the ₹30,000.00?": "Keep it here until I spend it", "Vacation moves to Completed. You can still take the money out from there." (the default); "I've spent it", "Adds the expense and empties the Goal."; "Return it to my unallocated savings", "It stays yours to spend or save."; "Move it to another Goal" (or "Move it to Emergency fund" when there is only one). The buttons are "Not now" and "Mark as completed".
    - **Archive,** "Archive Vacation?": "Vacation moves to Archived and frees a place for another Goal. You can reopen it later." (without "and frees…" when no place becomes free: on Premium, and while the active Goals left are still at or above the limit, D-710). With money in it, "₹5,000.00 is still in it": "Return it to my unallocated savings" (the default); "Leave it in Vacation", "It stays set aside, and doesn't show as money you can use."; "I spent it", "Also adds the expense."; "Move it to another Goal", as for Complete. Unless it is left in, what changes shows unallocated savings and "To Goals in November". The buttons are "Keep Vacation" and "Archive and return ₹5,000.00", "Archive and move ₹5,000.00" or "Archive Vacation".
    - **Returned money is a withdrawal dated now.** This month's To Goals can therefore go below zero, and past months never change. Only a delete changes past months.
    - **A stale amount** (BR-F06-43) shows the message on the dialog, reads the Goal again and leaves the choice in place.
    - **More than one withdrawal can carry** (MON-5) can only be kept or left in, so those are the only choices (D-710).
    - **Save again after no answer** sends the same ids for the same choice and new ones for another, so nothing moves twice.
- **BR-F06-51** **A 409 on a state change** (D-709) opens the conflict view of BR-F06-29 only while the change can still be made. The page decides from the Goal the 409 carries:
    - **already as asked,** with its money untouched and none asked to move: it counts as done, with its notice and Undo;
    - **already as asked, but money was to leave** or has left meanwhile: "Vacation is already archived.", and the page reads again;
    - **not possible any more:** the reason, such as "Reopen Vacation first." or "Vacation is below its target again.", and the page reads again.
- **BR-F06-29** **Every dialog previews with the shared functions** of `lib/goals` that the server uses, so what it shows is what is saved. A dialog whose save fails keeps its values and says "The Goal could not be saved. Check your connection and try again. Your changes are still here." (or "The Goal could not be deleted. Check your connection and try again."). A 409 opens F03's conflict view (BR-F03-24, BR-F03-78), titled "This Goal changed on another device", with a row for Name, Target, Reach it by, Icon and color, and State.
- **BR-F06-30** **At the limit** (D-686), New Goal is not disabled. It, Reopen and the ideas of an empty page open a popover, "Free includes 3 active Goals", with "Complete or archive one to make room:" (or "To reopen Vacation, make room first:") and every active Goal, those that reached their target first, then the least recently added to: its name, "Reached its target", "Last added 2 Oct" or "Nothing added yet", and Complete or Archive, which opens that dialog.

    - **How many** (D-701): after a lapse more than one Goal may have to go, so the line names the number that makes a place, "Complete or archive 3 to make room:" for 5 active Goals and a limit of 3. The Reopen line names no number.
    - **Complete** is offered for an unlocked Goal that reached its target, and Archive for every other.
    - **From M4** it adds "Or have as many as you like." with Upgrade.
    - **A 403** from the server opens the same popover over the form. The page reads the Goals again first, so the popover lists the ones there are now. The form keeps its values, also while a dialog opened from the popover is up, and has the focus again once that closes.

- **BR-F06-37** **The Timeline** draws one row for each active Goal in the page's order on one month axis, from the earliest Goal's first month to a month after the latest of their target dates and projected months, at least 6 and at most 36 months ahead (D-700). Each row is a button named with its Goal, what is left, its status and its date, and shows: the name and "₹25,000.00 to go"; a bar from its creation to today; dots from today to its projected month, running off the edge past the limit; a mark at its target date with the date, or past the limit the date alone at the edge; and "Sep 2027 at your pace", with ", 6 months late" when that is after the target month, or its status when it has no projected month, is locked, or is `due` or `passed`. A vertical line marks today. A date before today is written on the other side of its mark, clear of that line. The key reads "Bar: saving so far", "Dots: at your pace", "Mark: your date" and "Line: today" (D-706).
- **BR-F06-38** **The progress chart** answers whether the Goal will be reached. It is drawn in the browser from the Goal's Transactions, read as a whole set through F03's list with `goal=<id>`, as F05 reads a Subscription's charges (BR-F05-48).
    - **Lines:** solid, saved so far, by day; dashed, what the date takes, from today to the target on its date; dotted, where the pace leads. The key gives each in words: "Saved so far, ₹5,000.00", "What it takes, ₹30,000.00 by 31 Mar" and "At your pace, ₹15,000.00 by then" (or "At your pace, reached in Feb 2027", or "At your pace, reached about May 2028" without a date). A completed or archived Goal has the solid line alone, and no key.
    - **From when to when** (D-700): from the first day of the month the Goal was created in, or of its first Transaction when that is earlier, to the target date; without a date ahead, to the end of the projected month when it is at most 60 months away; otherwise to today, with no dotted line and no pace in the key. A completed or archived Goal's chart always ends today, whatever its target date, and so does that of a Goal that has its target, titled "So far" (D-705).
    - **Drawn as SVG** in the Goal's color, not with the chart library (D-694), and named for a screen reader with the key's sentences.
    - **The pace at the target date** is the progress plus the pace, at least 0, for each month after M through the target month, at most the target. A date in M has no such month, so there is no dotted line and no pace in the key (D-705).
    - **Titles:** "On the way to 31 Mar 2027", "So far" without a date ahead, "How it went" for a completed or archived Goal.
    - **View as table** (NFR-5), then "View as chart": Month, Added, Taken out and Total, newest first.
    - **With no Transactions:** "Nothing added yet. Your progress shows here after the first amount." A failed read shows "Progress could not be loaded." with Retry.
- **BR-F06-39** **Keyboard on the page,** outside text fields and dialogs and without modifier keys (NFR-13):
    - Up and Down move the selection, or below 1180 px only the focus, through the rows shown, as F05's do (BR-F05-45);
    - on the selected Goal, only while the panel offers it: A opens Add money, T Take money out, E Edit, and Delete or Backspace the delete dialog;
    - Escape clears the selection, and N opens a new Transaction (F03). Selecting a selected row again clears it in the docked panel;
    - a held A, T, E, Delete or Backspace acts once (D-673).
- **BR-F06-45** **An empty page** reads "No Goals yet." and "Save toward a trip, a car or an emergency fund." with, when unallocated savings are above 0, "You have ₹1,04,363.00 saved that isn't set aside for anything." It offers four ideas, each opening the form with its values filled in:
    - **Emergency fund** (`shield`, `blue`, no plan): 3 times `spentMonthlyMinor`, rounded up to a multiple of the largest power of ten that is not above it, "3 months of your spending, about ₹90,000". The form says "You spend about ₹29,608.50 a month. This is 3 months, rounded up." Without a figure above 0 the target stays empty and the idea reads "3 months of your spending";
    - **Vacation** (`plane`, `teal`, by a date): "A trip with a date";
    - **Car** (`car`, `orange`, by a monthly amount): "A bigger target, by what you can save";
    - **Something else:** "Start from blank".
- **BR-F06-48** **The suggested icon and color** (D-699) come from the first word of the name that is in this table. Words are compared whole, whatever their case, with or without a final "s", so "Card", "Career" and "Healthcare" suggest no car. A word is a run of letters; everything else separates words, so "car-loan" has the word "car". An idea's icon and color (BR-F06-45) count as picked, and a new name leaves them. With none, they are `piggy-bank` and `blue`.

    | Words in the name                                  | Icon             | Color    |
    | -------------------------------------------------- | ---------------- | -------- |
    | emergency, rainy, safety                           | `shield`         | `blue`   |
    | vacation, holiday, trip, travel, flight, weekend   | `plane`          | `teal`   |
    | house, home, flat, deposit, rent                   | `house`          | `green`  |
    | car, scooter                                       | `car`            | `orange` |
    | bike, bicycle, cycle                               | `bike`           | `lime`   |
    | course, college, school, university, degree, study | `graduation-cap` | `amber`  |
    | laptop, computer, mac                              | `laptop`         | `purple` |
    | phone, smartphone                                  | `smartphone`     | `blue`   |
    | camera, lens                                       | `camera`         | `amber`  |
    | gift, birthday, diwali                             | `gift`           | `pink`   |
    | wedding, marriage, anniversary                     | `heart`          | `pink`   |
    | baby, babies, child, children                      | `baby`           | `pink`   |

- **BR-F06-49** **Month figures in the dialogs** (D-697). To Goals of a month a delete changes, and a month's spending, are not in the Goals answer. They come from `/api/transactions/summary` for that month, read when the dialog needs them. While one loads its line is a skeleton; when it fails the line is left out, and the write is still allowed.
- **BR-F06-46** Dates and amounts follow the profile's formats, as Transactions and Subscriptions do (F02, BR-F02-19; D-618). This spec's rupee examples show `en-IN`.
- **BR-F06-50** **Save again in a money dialog** (Add money, Take money out and Share out, D-708). While one is open its Transactions keep their ids, so a Save after no answer never moves the money twice.
    - **The same values:** the server answers with what the first Save wrote (BR-F06-44), and the write is confirmed as usual.
    - **Values changed in between,** when the first Save did get through: nothing more is written. The dialog stays open with its values and says "Your earlier try was saved. Check the amounts, and save again only if you want this as well." The figures are read again, and the next Save is a new write with new ids. The dialog knows it from a 409 `id_conflict`, or from an answer whose rows have the `createdAt` of an earlier press that sent other values.
    - **Read again after a refusal:** a 422, a 404 or this case means that the page is behind, so the Goals and what depends on them are read again and the open dialog shows the new figures. A Goal that is gone leaves the dialog open with the figures it had and the message; a Goal that no longer takes money leaves "Which Goal" and Share out's list.

## 5. Calculations

Golden, as of 2 November ([03-golden-dataset.md](../03-golden-dataset.md#goals-as-of-2-november)):

| Goal           | Contributions | Withdrawals | Progress  | Percent | Required monthly      | This month's share | Pace     | Projected | Status   |
| -------------- | ------------- | ----------- | --------- | ------- | --------------------- | ------------------ | -------- | --------- | -------- |
| Emergency fund | 10,000.00     | 0.00        | 10,000.00 | 10.0%   | none (no target date) | none               | 5,000.00 | 2028-05   | `noDate` |
| Vacation       | 6,000.00      | 1,000.00    | 5,000.00  | 16.7%   | 6,250.00              | 5,000.00           | 2,500.00 | 2027-09   | `behind` |

- **Vacation, required:** 25,000.00 remaining; the months after November up to March 2027 are December, January, February and March, so m = 4, and 25,000.00 ÷ 4 = 6,250.00 exactly.
- **Vacation, this month's share:** 5 months from November to March, 25,000.00 ÷ 5 = 5,000.00, with nothing added in November yet.
- **Vacation, pace:** 3,000.00 in September and 3,000.00 − 1,000.00 in October, 5,000.00 ÷ 2 months = 2,500.00. 25,000.00 ÷ 2,500.00 = 10 months after November: September 2027, 6 months after March.
- **Emergency fund:** 5,000.00 in each of 2 months; 90,000.00 ÷ 5,000.00 = 18 months: May 2028.
- **Rounding up:** 10,000.00 remaining over 3 months is 3,333.333…, which rounds up to 3,333.34.
- **Rounding a pace:** 100.00 less 0.01 over 2 months is 49.995, which rounds away from zero to 50.00; −0.01 over 2 months is −0.005, which rounds to −0.01.
- **Order:** Vacation, which has a date, then Emergency fund.
- **Summary:** saved in Goals 15,000.00; unallocated 89,363.00; everything saved 104,363.00. To Goals: 0.00 in November, 7,000.00 in October. Kept a month: (68,951.00 + 53,832.00) ÷ 2 = 61,391.50. Spent a month: (28,049.00 + 31,168.00) ÷ 2 = 29,608.50.
- **The emergency fund idea:** 29,608.50 × 3 = 88,825.50; the largest power of ten not above it is 10,000.00, so 90,000.00.
- **Over-saving warning:** a contribution of 89,363.01 or more warns; exactly 89,363.00 does not.
- **Progress at 31 October:** Emergency fund 10,000.00 and Vacation 5,000.00, for F11's October report.

**Each action on golden,** made on 2 November:

| Action                                      | Vacation after                                           | Unallocated after | Also                                                                 |
| ------------------------------------------- | -------------------------------------------------------- | ----------------- | -------------------------------------------------------------------- |
| Add 5,000.00 to Vacation                    | 10,000.00, 33.3%, 5,000.00 a month, share 0.00, `onTime` | 84,363.00         |                                                                      |
| Take 2,000.00 out, to unallocated           | 3,000.00, 10.0%, 6,750.00 a month, share 7,000.00        | 91,363.00         | To Goals in November −2,000.00                                       |
| Take 2,000.00 out, spent at IndiGo (Travel) | 3,000.00, 10.0%                                          | 89,363.00         | Spending in November 18,420.00 → 20,420.00                           |
| Move 2,000.00 to Emergency fund             | 3,000.00, 10.0%                                          | 89,363.00         | Emergency fund 12,000.00, 12.0%                                      |
| Share out the suggestions, 5,000.00 each    | 10,000.00, 33.3%                                         | 79,363.00         | Emergency fund 15,000.00, 15.0%                                      |
| Archive and return 5,000.00                 | Archived, 0.00                                           | 94,363.00         | To Goals in November −5,000.00                                       |
| Delete with 3 Transactions                  | Gone                                                     | 94,363.00         | To Goals: September 8,000.00 → 5,000.00, October 7,000.00 → 5,000.00 |

Undo of each, the delete aside, brings every figure back.

**This month's share after a withdrawal.** Illustrative: a target of 100.00 by next month held 120.00 before M, and 50.00 was taken out in M. 30.00 remains. The formula gives ⌈(100.00 − 120.00) ÷ 2⌉ + 50.00 = 40.00, more than what remains, so the share is 30.00.

**Locks: the `lapsed` scenario account (F15).** Five active Goals were created in months 1, 2, 3, 10 and 14, and Premium has ended, so L = 3.

- **No choice made:** the three oldest (months 1, 2 and 3) are editable; the Goals from months 10 and 14 are locked.
- **The user picks months 1, 10 and 14:** the Goals from months 2 and 3 lock instead.
- **The user archives the month-1 Goal:** four active Goals remain, two of them picked. They are topped up with the oldest unpicked Goal (month 2), so only month 3 is locked.
- **On re-upgrade:** L is `null` and nothing is locked; `keepEditable` stays for any later lapse.

## 6. Screens and states

**`/goals`** (BR-F06-22), its panel (BR-F06-23) and its dialogs.

| State                 | The page                                                                                                                                          | The panel                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Loading               | Skeleton summary and rows                                                                                                                         | Hidden                                                |
| Empty                 | BR-F06-45                                                                                                                                         | Hidden                                                |
| Error                 | "Goals could not be loaded." and "Check your connection, then try again. Your Goals are safe." with Retry                                         | Hidden                                                |
| Offline               | Cached Goals with "as of"; writes queue; New Goal uses the cached limit                                                                           | The cached Goal; its chart from cached Transactions   |
| Pending               | "Pending sync" on rows; "+₹3,000.00 pending" beside the amount and a hatched part of the bar, never in the percent, and never offering completion | The same                                              |
| Locked                | Lock badges; the banner or notice (BR-F06-15)                                                                                                     | BR-F06-14                                             |
| Completed or archived | In their groups                                                                                                                                   | Take money out while money is left, Reopen and Delete |

## 7. Flows

**7.1 Create a Goal and fund it**

1. New Goal: "Vacation", 30,000, by 31 Mar 2027, plane, teal, with 2,000 already saved. `POST /api/goals` with `opening`.
2. **403 `premium_required`** at the cap: the limit popover opens over the form, which keeps its values.
3. **Success:** the Goal appears, selected as BR-F06-31 says, with "Vacation created. ₹2,000.00 added from your unallocated savings." and Undo.
4. Offline (from M5), the Goal and any later contribution queue in order. The contribution references the Goal's client id (ID-1).

**7.2 Spend from a Goal**

1. Take money out of Vacation: 2,000.00, "I spent it", IndiGo, Travel.
2. `POST /api/goals/[id]/take-out` writes the withdrawal and the expense together.
3. **422 on `amountMinor`** (another device took money out): the dialog shows the new most, and nothing is written.
4. **Success:** the notice offers Undo. Undo sends both rows, at version 1, to `POST /api/goals/undo`.
5. If the user edited the expense before pressing Undo, the answer is 409 and both rows stay.

**7.3 Complete**

1. Progress reaches 30,000.00, and Mark as completed appears.
2. The user keeps the money in it: `PATCH { state: "completed", changedAt }`. **422 `goal_not_reached`** (a withdrawal synced meanwhile): "Vacation is below its target again." The Goal stays active.
3. **Success:** the Goal moves to Completed with "Reached ₹30,000.00".
4. In April the user takes 30,000.00 out of it as an expense. It still reads "Reached ₹30,000.00", with nothing left in it.

**7.4 Archive with money**

1. Archive Vacation, returning 5,000.00: `PATCH { state: "archived", changedAt, money }`.
2. **422 on `money.amountMinor`:** another device added 1,000.00. The dialog says so and now shows 6,000.00.
3. **Success:** the Goal is archived, a withdrawal of 5,000.00 is dated today, and a slot is free.

**7.5 Reopen at the cap**

1. A Free user with 3 active Goals selects Reopen on an archived Goal. The limit popover opens: "To reopen Vacation, make room first:".
2. If the client's count was out of date and the request was sent, the server's 403 opens the same popover.

**7.6 Premium lapses (from M4)**

1. Stripe ends Premium (F12). `goals.active.max` resolves to 3, and the user has 5 active Goals.
2. On the next `/api/me`, the client shows the banner (BR-F06-15). The two newest Goals show lock badges.
3. Choose opens the dialog. The user picks 3, and `PUT /api/goals/editable` saves the choice.
4. A queued contribution to a now-locked Goal replays as 422 `goal_read_only` and shows in the sync panel (P4, section 10).

**7.7 Delete with Transactions**

1. Delete on Vacation shows its 3 Transactions and the months that change.
2. "Delete Goal and 3 Transactions": `DELETE { withTransactions: true, count: 3 }`.
3. #9, #22 and #23 are deleted with the Goal. October's To Goals drops to 5,000.00, and September's to 5,000.00.

## 8. Validation and messages

Amounts in the server's own messages are written in the profile's currency and number format.

| Field or action               | Rule                                               | Message shown                                                                                                         |
| ----------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Name                          | Required, 1 to 60                                  | Name your Goal, like Vacation. / Use 60 characters or fewer.                                                          |
| Target, any amount            | F03's amount rules                                 | F03's amount messages                                                                                                 |
| Target date                   | After today                                        | Choose a date after today.                                                                                            |
| Target date                   | Beyond 360 months                                  | Choose a date within 30 years.                                                                                        |
| Monthly amount (form only)    | Over 360 months                                    | That would take over 30 years. Try a larger amount.                                                                   |
| Icon, color                   | From the lists                                     | Choose an icon. / Choose a color.                                                                                     |
| Opening amount                | Above the target                                   | Enter no more than the target.                                                                                        |
| Take out                      | Above what is in it                                | You can take out at most ₹5,000.00 from Vacation.                                                                     |
| Take out, to a Goal           | The same Goal                                      | Choose another Goal.                                                                                                  |
| Payee, category of an expense | F03's rules                                        | F03's messages                                                                                                        |
| Date of a money request       | F03's window and future limit                      | F03's messages                                                                                                        |
| Money in a state change       | Not what the Goal holds                            | Vacation now has ₹6,000.00 in it. Check the amount and try again.                                                     |
| Money in a state change       | Reopen, or nothing in the Goal                     | There is no money to move.                                                                                            |
| Share out                     | No items, over 50, or a Goal twice                 | Choose at least one Goal. / Choose at most 50 Goals. / Each Goal can be used once.                                    |
| Any request with ids          | The same id twice                                  | Each Transaction needs its own id.                                                                                    |
| New Goal or Reopen            | `premium_required` (limit)                         | Free includes 3 active Goals. Complete or archive one, or upgrade for unlimited Goals.                                |
| Complete                      | `goal_not_reached`                                 | Vacation is below its target again.                                                                                   |
| State change                  | Not in BR-F06-10's table                           | Vacation is already archived. / Vacation is already completed. / Vacation is already active. / Reopen Vacation first. |
| State change                  | `changedAt` more than 90 days old                  | This change is too old to apply. Discard it and make it again.                                                        |
| State change                  | `changedAt` over 5 minutes ahead                   | The change time can't be in the future.                                                                               |
| Edit                          | Completed or archived                              | Reopen Vacation to change it.                                                                                         |
| Add money                     | Completed or archived                              | Vacation is completed. Reopen it to add money. / Vacation is archived. Reopen it to add money.                        |
| Any money dialog              | An earlier Save got through (BR-F06-50)            | Your earlier try was saved. Check the amounts, and save again only if you want this as well.                          |
| Edit or delete a Transaction  | Its Goal is completed or archived                  | F03's messages                                                                                                        |
| Any write                     | Locked                                             | Vacation is locked. Upgrade, or choose it as one of your 3 editable Goals.                                            |
| Choose                        | Not exactly L, or an id that is not an active Goal | Choose exactly 3 Goals.                                                                                               |
| Choose                        | No locks exist                                     | Every Goal is editable, so there's nothing to choose.                                                                 |
| Choose                        | No answer, or a server error                       | Your choice could not be saved. Check your connection and try again.                                                  |
| Delete                        | `has_dependents`                                   | Vacation has 3 Transactions. Archive it to keep them, or delete it with its Transactions.                             |
| Delete                        | `has_dependents`, none left                        | Vacation has no Transactions now. Check and try again.                                                                |
| Undo                          | Refused by a Goal rule, or rows it does not accept | This change can't be undone any more.                                                                                 |
| Undo of a create              | `has_dependents`                                   | Vacation has other Transactions now, so it can't be undone. Delete it instead.                                        |
| Any write                     | `version_conflict`                                 | This Goal was changed on another device. (Conflict view)                                                              |
| Any write                     | `not_found`                                        | This Goal was deleted on another device.                                                                              |

## 9. Plan gating

| Code               | Checked by                                                                                                                                                                                                                                                                                    | Refusal   | Client shows                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------- |
| `goals.active.max` | Create (BR-F06-02), Reopen (BR-F06-09) and an Undo that makes a Goal active (BR-F06-32): 403 `premium_required` with `{ limit, current }`. The editable choice (BR-F06-13): 422 unless exactly L. The lock computation (BR-F06-12) on every Goal and Goal-Transaction write: `goal_read_only` | As listed | The limit popover, with Upgrade from M4; lock badges and the banner after a lapse |

Locking never deletes or hides data (D-29). A Premium user has no limit, so nothing is ever locked.

## 10. Offline behavior

- **Readable:** the Goals list, persisted (root 7.3), with "as of". The panel needs nothing more; its chart reads the Transactions already cached.
- **Writable:** creates, edits, state changes, money actions, the editable choice and deletes queue (D-46).
- **Undo while queued:** a write not yet sent is undone by removing it from the queue. Once it is sent, Undo queues behind it.
- **Cap offline:** the client counts confirmed active Goals plus queued Goal creates against the persisted limit, and opens the limit popover at it. The server decides at replay; a refused create shows as rejected with the limit message.
- **Dependent items (D-266):** a queued item that names a Goal whose queued create was rejected waits behind it. Retry replays them after it; Discard discards them too, and says how many. Deleting a Goal whose create is still queued and was never sent removes every queued item for it alone, its queued Transactions included, at once: Goal deletes have no hold. Once the create was sent, the delete replays after them (P1, BR-P1-15).
- **Pending money:** shows as an annotation, never enters the percent and never enables Mark as completed (TXN-6).
- **Replay order:** Goal items replay one by one, each with the version the previous one returned (D-269). They are never merged, except that a create and a later delete of the same queued Goal cancel out (D-265).
- **Replay outcomes:** 409 `version_conflict` opens the conflict view. `goal_not_reached`, `premium_required`, `goal_read_only`, `parent_missing` and `validation_failed`, a stale `money.amountMinor` included, mark the item rejected with the messages above. A 404 on a delete counts as done (D-239).

## 11. Server surface

| Endpoint                   | Method | Input                                                                                                                                      | Output                                                        | Errors                                                                                                                                                                                                       | Idempotency and versioning                       |
| -------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `/api/goals`               | GET    | none                                                                                                                                       | `{ items, summary, currency }` (BR-F06-35, BR-F06-36)         | 401, 403 `profile_required`                                                                                                                                                                                  | Read                                             |
| `/api/goals`               | POST   | `{ id, name, targetMinor, currency, targetDate, icon, color, createdAt, opening? }`                                                        | 201 `{ goal, transactions, currency }`; 200 for a repeated id | 401, 403 `premium_required`, 409 `id_conflict`, 422 `validation_failed`, `date_out_of_window`, `currency_mismatch`                                                                                           | `Idempotency-Key` required                       |
| `/api/goals/[id]`          | PATCH  | Either `{ state, changedAt, money? }`, or any of `name`, `targetMinor` (with `currency`), `targetDate` (a date or `null`), `icon`, `color` | 200 `{ goal, transactions, currency }`                        | 401, 403 `premium_required` (reopen), 404, 409 `version_conflict`, `id_conflict`, 422 `goal_not_reached`, `goal_read_only`, `parent_missing`, `validation_failed`, `date_out_of_window`, `currency_mismatch` | `Idempotency-Key` and `If-Match` required        |
| `/api/goals/[id]`          | DELETE | `{ withTransactions?, count? }`                                                                                                            | 200 `{ deletedTransactions }`                                 | 401, 403, 404, 409 `has_dependents` with `details.count`, 409 `version_conflict`                                                                                                                             | `Idempotency-Key` and `If-Match` required        |
| `/api/goals/[id]/take-out` | POST   | BR-F06-25                                                                                                                                  | 201 `{ goals, transactions, currency }`; 200 for repeated ids | 401, 403, 404, 409 `id_conflict`, 422 `goal_read_only`, `parent_missing`, `validation_failed`, `date_out_of_window`, `currency_mismatch`                                                                     | `Idempotency-Key` required                       |
| `/api/goals/share`         | POST   | BR-F06-26                                                                                                                                  | As take-out                                                   | 401, 403, 409 `id_conflict`, 422 as take-out                                                                                                                                                                 | `Idempotency-Key` required                       |
| `/api/goals/undo`          | POST   | BR-F06-32                                                                                                                                  | 200 `{ goals, deletedTransactions, currency }`                | 401, 403 `premium_required`, 404, 409 `version_conflict`, `has_dependents`, 422 `goal_read_only`, `validation_failed`, `currency_mismatch`                                                                   | `Idempotency-Key` required; versions in the body |
| `/api/goals/editable`      | PUT    | `{ goalIds }`                                                                                                                              | 200 `{ items, summary, currency }`, as the list               | 401, 403, 422 `validation_failed`                                                                                                                                                                            | `Idempotency-Key` required                       |

There is no `GET /api/goals/[id]` (D-687): the list holds every Goal whole, and a 409 carries the current one in `details.current`.

**Each Goal** carries its stored fields of section 3 and:

- `progressMinor`, `percentTenths`, `remainingMinor`;
- `requiredMonthlyMinor` and `requiredStatus` (`none`, `monthly`, `dueThisMonth`, `passed`, `reached`);
- `paceMinor`, `projectedMonth`, `startNowMinor` and `paceStatus`;
- `addedThisMonthMinor`, the net added in M, and `lastAddedOn`;
- `locked`, `keepEditable`, `transactionCount`.

`transactions` in an answer holds the rows the request wrote, as F03 returns them, and `goals` every Goal it touched.

**Error codes added by this spec**

| Status | Code               | Default message                      | Write queue does |
| ------ | ------------------ | ------------------------------------ | ---------------- |
| 422    | `goal_not_reached` | This Goal hasn't reached its target. | Reject           |

`goal_read_only` is defined by F03.

**Shared functions:**

- `goalProgress(tx, ctx, { asOf })`: every Goal in BR-F06-35's order with its derived values and lock, in one statement. The list adds its summary with F03's `rollup` in a second, and F08 uses it as it is. With `asOf`, for F11, progress counts Transactions up to that date only, and the values about the current month are left out;
- `goalProgressSeries(tx, ctx, { goalIds, from, to })`: each Goal's cumulative progress at the close of every day from `from` to `to`, built with F09;
- `lockGoals(tx, ctx, ids)`: locks the named Goals in id order, then reads their state, lock and progress; used by every Goal and Goal-Transaction write;
- `lib/goals`: the formulas, locks, order, suggestions and what each Goal accepts, shared by server and browser.

## 12. Cross-feature effects

- **A confirmed Goal write** invalidates the Goals list, the whole dashboard prefix (F08, D-295), Analytics (F09), Insights (F10), the profile, whose currency lock counts Goals (BR-F02-14), when the number of Goals changed, and the demo status (F15). A create, a state change, a delete, their Undo and a choice of editable Goals also refetch `/api/me`, whose `goals` the lapse banner reads (BR-F06-15, D-695).
- **A write that wrote or deleted Transactions,** and contributions and withdrawals made in F03, invalidate the same queries and every Transactions read. One with an expense also invalidates Budgets, payees and Subscriptions' duplicate note, as an F03 expense does.
- **F08** shows Goals in this page's order. **F11** reports progress at the period's end, and `completedMinor` for a Goal completed by then, so a completed Goal that was emptied still shows what it reached.
- **F12:** a plan change changes `goals.active.max`, so the client refetches Goals after a `/api/me` change. F12's plan record holds `lapseSeenAt`, when Daybook saw the latest Premium end, for the lapse banner (BR-F06-15).
- **F13** searches Goal names and links to `/goals?open=<id>`.
- **F01 reset and F15 removal** delete Goals and their Transactions.

## 13. Edge cases

- **A withdrawal syncs after completion was offered:** completion re-checks on the server (BR-F06-07).
- **Two tabs create a fourth Goal at once:** the advisory lock lets one through (P4, AC-P4-06).
- **Two devices take money out at once:** the Goal lock makes the second see the first, so progress never goes below zero (BR-F03-14).
- **Two devices move money between the same two Goals in opposite directions:** both lock the Goals in id order, so neither waits on the other forever (SRV-7).
- **A Free user at the cap archives a Goal on another device:** the next create succeeds, since the server counts committed active Goals.
- **A picked Goal is archived or completed:** BR-F06-12 tops up from the oldest, so exactly L stay editable.
- **Re-upgrade:** every Goal unlocks at once; nothing is migrated.
- **The target lowered below progress:** shows over 100% and offers completion.
- **A target date passes:** the Goal shows "Target date passed." and stays active. Undo of an edit that replaced it can put it back.
- **A Goal created on the 31st:** the next day it has one full month, so its pace covers that one day. It evens out as months pass.
- **A contribution dated before the Goal was created** (up to 10 days, TIME-7): it counts in progress, and in the pace only when its month is one the pace covers.
- **A month boundary while the page is open:** M is the server's until the list reloads.
- **Undo of Archive when another Goal has taken the slot:** 403, and nothing changes; the notice gives the limit message.
- **Undo of a take-out after the other Goal was completed:** removing its contribution is refused, so neither row goes.
- **Deleting a Goal that money was moved from:** the contribution stays in the other Goal, whose progress does not change.
- **Deleting a Goal whose Transactions include demo rows:** they are deleted with it.
- **A demo Goal deleted by the user:** removed normally; Remove demo data then has nothing to delete for it. Money moved from a demo Goal to the user's own stays there after removal.
- **Progress at a date** counts only Transactions with `occurred_on` up to that date, so reports never see later money.

## 14. Acceptance criteria

- **AC-F06-01** (integration) On golden, `GET /api/goals` returns every figure of section 5: progress, percent, required monthly, this month's share, pace, projected month and status of both Goals, in order, and the whole summary.
- **AC-F06-02** (unit) Required monthly:
    - 25,000.00 over 4 months gives 6,250.00;
    - 10,000.00 over 3 months gives 3,333.34;
    - a target today or later in the current month gives the whole remaining amount, `dueThisMonth`;
    - a target earlier in the current month, or in an earlier month, gives `passed`;
    - progress at or above target gives `reached`, even with a date that has passed.
- **AC-F06-03** (integration) A Free user with 3 active Goals gets 403 with `{ limit: 3, current: 3 }` on create and on reopen. After archiving one, create succeeds. Two creates at once with 2 active leave exactly 3. On the `lapsed` account (M4), create returns 403 with `current: 5`. After one Goal is archived, reopening it returns 403 with `current: 4`.
- **AC-F06-04** (integration) Complete returns 422 `goal_not_reached` below target and succeeds at or above it, storing `completedMinor`. A completed Goal then refuses an edit, a contribution, and a change or delete of one of its Transactions with `goal_read_only`, and accepts a withdrawal, which leaves `completedMinor` as it was.
- **AC-F06-05** (integration) Five active Goals with a limit of 3, and from M4 the `lapsed` account:
    - with no choice, the three oldest are editable and the two newest locked;
    - a contribution to, and a take-out from, a locked Goal return `goal_read_only`;
    - Archive on a locked Goal succeeds, with its money returned in the same request;
    - `PUT /api/goals/editable` with 2 ids, or 3 with a repeated id, returns 422; with 3 valid ids it moves the locks and leaves every Goal's `version` unchanged;
    - after a choice, re-upgrading and lapsing again shows the banner again (M4).
- **AC-F06-06** (unit) The lock function gives every result in section 5's lock walkthrough.
- **AC-F06-07** (integration) Delete without `withTransactions` on golden Vacation returns 409 `has_dependents` with count 3. With it and `count: 2`, the same 409, and nothing is deleted. With `count: 3`, the Goal and #9, #22 and #23 are gone, and October To Goals is 5,000.00.
- **AC-F06-08** (integration) A target date of today or earlier, or beyond 360 months, returns 422. A stored date that has passed shows `passed`, and an edit that sends it unchanged succeeds.
- **AC-F06-09** (client integration) The over-saving warning appears for 89,363.01 and not for 89,363.00, in Add money and in Share out.
- **AC-F06-10** (client integration, M5) A pending contribution that would reach the target shows "+… pending" and no Mark as completed.
- **AC-F06-11** (E2E) Fund a Goal and hit the Free cap (root TST-4): a fourth New Goal opens the limit popover; archiving from it makes room, and the Goal is created.
- **AC-F06-12** (accessibility) `/goals` in each view, the panel, the limit popover and every dialog pass axe with no serious or critical violations and work by keyboard alone. Status, locked and read-only states are announced in text.
- **AC-F06-13** (integration) Archiving an archived Goal, or completing an archived one, returns 422 `validation_failed` on `state`. Completing a locked Goal returns `goal_read_only`. Reopen clears `completedAt`, `completedMinor` and `archivedAt`. A queued archive synced after an edit keeps its own `changedAt` as `archivedAt`; one older than 90 days is refused.
- **AC-F06-14** (performance) On the stress account, saving a Goal, using Add money on one, selecting a row and switching the view each stay within INP 200 ms (root 11.1, D-580).
- **AC-F06-15** (unit) Pace, projected month and share: golden's figures; a Goal created this month gives `null`; one created last month divides by 1 and one from a year ago by 3; an empty month counts; a negative pace rounds away from zero and gives no month; 600 months gives a month and 601 none; the share is never above what remains (section 5).
- **AC-F06-16** (unit) Each `paceStatus` of BR-F06-34, at the edges: a pace equal to the required amount is `onPace` and 0.01 less is `behind`; the share met exactly is `onTime` and 0.01 short is not.
- **AC-F06-17** (integration) Each action in section 5's table on golden gives its figures, and its Undo gives golden's again.
- **AC-F06-18** (integration) A take-out:
    - above what is in the Goal is refused and writes nothing;
    - with `to` an expense whose payee is missing, or another Goal that is completed, locked or someone else's, writes neither row;
    - repeated with a new `Idempotency-Key` answers 200 and writes nothing more; with one id of the pair already used it is 409 `id_conflict`.
- **AC-F06-19** (integration) Two take-outs of 3,000.00 from Vacation at once leave exactly one. Moves between two Goals in opposite directions at once both finish.
- **AC-F06-20** (integration) Share out with one completed Goal among three writes nothing and names it. With a Goal twice, or 51 items, it is 422.
- **AC-F06-21** (integration) A state change whose `money.amountMinor` is not the Goal's progress is refused with the real figure, and the state, the version and the Transactions are unchanged. A failure in the money's own checks leaves the state unchanged too.
- **AC-F06-22** (integration) Undo:
    - with a row edited since is 409, and nothing is undone; with a row already deleted it undoes the rest, and sent twice it answers 200 twice;
    - of Archive with the slot taken is 403; of Reopen puts back the state, timestamp and `completedMinor`;
    - of an edit restores a target date that has passed;
    - of a create removes the Goal and its opening amount, and with another Transaction on it is 409 `has_dependents`;
    - refuses a Subscription charge, an expense with no matching withdrawal or whose withdrawal is gone, a `completedMinor` below the target, a time outside its range, and a removal that would take a Goal below zero, each with nothing changed;
    - skips another user's rows and leaves them untouched.
- **AC-F06-23** (integration) A create with `opening` writes both or neither; an opening amount above the target, or dated outside the entry window, creates no Goal. The same id again answers 200 with one contribution in all.
- **AC-F06-24** (integration) The summary with no Transactions gives zeros and `null` averages; with a first Transaction this month, `null` averages; with an empty month between two others, that month counts.
- **AC-F06-25** (client integration) `/goals?open=<id>` selects the Goal, expands its group and drops the parameter; an unknown id selects nothing.
- **AC-F06-26** (client integration) Share out on golden starts with 5,000.00 for each Goal. With 6,000.00 unallocated it starts with 5,000.00 for Vacation and 1,000.00 for Emergency fund.
- **AC-F06-27** (integration) `GET /api/goals` runs 2 statements after the wrapper's setup, whatever the number of Goals.
- **AC-F06-28** (unit) The order of BR-F06-35 over a mixed set: reached, passed, two dates, the same date twice, no date, the same `createdAt` twice, completed and archived.
- **AC-F06-29** (integration) A Reopen and a create at once with 2 active and a limit of 3 leave exactly 3 active.
- **AC-F06-30** (integration) Complete, and Archive, each with its money kept, returned, spent and moved to another Goal, gives the right Goals and rows. The same request again with a new `Idempotency-Key` answers 200 and writes nothing more, except with the money kept, which is 409 `version_conflict`.
- **AC-F06-31** (integration) Two copies of one create at once with 2 active and a limit of 3, and two copies of one take-out of all the money at once, each with its own `Idempotency-Key`, write once and both succeed.
- **AC-F06-32** (integration) The checks of BR-F06-47 in order: with two failures at once, the earlier one answers. `changedAt` 5 minutes ahead is accepted and stored as `ctx.now`, and later than that is 422; before the Goal's `createdAt` it is stored as `createdAt`.
- **AC-F06-33** (integration) An edit in which nothing differs answers 200 and leaves `version` and `updatedAt` unchanged; on a completed Goal it is 422 `goal_read_only`.
- **AC-F06-34** (unit) 29,990.00 of 30,000.00 is 99.9%, 30,000.00 is 100.0% and 45,000.00 is 150.0%.
- **AC-F06-35** (client integration) After a locked Goal is archived, the notice has Dismiss and no Undo.
- **AC-F06-36** (client integration) The limit popover with 3 active Goals and a limit of 3 says "one", and with 5 active "3"; for Reopen it names no number. A locked Goal that reached its target offers Archive, never Complete.
- **AC-F06-37** (client integration) With 4 active Goals and a limit of 3, archiving the locked one refetches `/api/me`, and the banner goes. An edit and a contribution do not refetch it.
- **AC-F06-38** (client integration) The lapse banner shows once on `/goals` and once on another page, whose Choose opens the choose dialog on `/goals`. `/goals?choose=1` with nothing locked opens no dialog and drops the parameter.
- **AC-F06-39** (unit) Suggested icons: "New car" and "Two cars" give `car`; "Credit card", "Career break" and "Healthcare" give `piggy-bank`; "Trip for the baby" gives `plane`, and "car-loan" and "CARS" give `car`. The Vacation idea renamed "Japan" keeps `plane`.
- **AC-F06-40** (unit) The Timeline's axis: with no date and no projected month it runs 6 months past M, and with a date 10 years ahead 36 months. The progress chart ends at the target date, at a projected month 60 months away, and at today for one 61 months away.
- **AC-F06-41** (client integration) Deleting golden Vacation shows To Goals of October 7,000.00 → 5,000.00 and of September 8,000.00 → 5,000.00. When one month's summary fails, its line is left out and the delete still works.
- **AC-F06-42** (client integration) An opening amount of 89,363.01 shows the over-saving warning and 89,363.00 does not; both save.
- **AC-F06-43** (unit) The progress chart of a Goal that has its target ends today with no dashed or dotted line, whatever its target date. With a date later this month it has the dashed line and no dotted one. (D-705)
- **AC-F06-44** (client integration) For golden Vacation without a date, Set a date opens Edit with "By a date" chosen, "Reach it by" focused on 31 May 2027 and the hint "Was no date". Saving sends only the date, at the version the form opened with. (D-707)
- **AC-F06-45** (client integration) Take ₹2,000.00 out of golden Vacation as spent, with no answer, then change it to "Back to my unallocated savings" and save again: when the first Save got through, the dialog stays open and says so, no notice shows, and the Save after that sends new ids. With nothing changed in between, the second Save has the same ids and confirms the write. (D-708)
- **AC-F06-46** (client integration) With nothing selected, Share out's notice "Added ₹10,000.00 to 2 Goals." shows above the list also when the panel is docked, and Undo sends both Transactions in one request. (D-704)
- **AC-F06-47** (client integration) Deleting a Goal that another device already deleted closes the dialog and shows "Vacation deleted with its 3 Transactions." (D-709)
- **AC-F06-48** (client integration) A 409 on Archive with the Goal already archived: with "Leave it in Vacation" it is done, with its notice; with the money to be returned the dialog says "Vacation is already archived." With the Goal only renamed the conflict view opens, and Keep mine archives it at its new version. (D-709)
- **AC-F06-49** (client integration) With 2 active Goals on the page and a third made on another device, Create Goal opens the popover with all three over the form. After one is archived from it, the form has its values and the focus, and Create Goal saves with the id it had.
- **AC-F06-50** (client integration) Archive with 5 active Goals on a limit of 3 does not say that it frees a place; with 3 it does. (D-710)
- **AC-F06-51** (client integration) With 5 active Goals and a limit of 3, the choose dialog lists them oldest first with the 3 editable ones checked. With 2 or 4 checked Save choice rests. Saving another 3 moves the lock badges, and the banner becomes "2 Goals are locked." with Change and no Undo. (D-711)
- **AC-F06-52** (client integration) A chosen Goal archived on another device: Save choice answers "Choose exactly 3 Goals.", the Goal leaves the list, and the other picks stay with "2 of 3 chosen". (D-711)

## 15. Illustrations

Illustrative, a Goal in `GET /api/goals`:

```json
{
	"id": "0192…",
	"name": "Vacation",
	"targetMinor": 3000000,
	"targetDate": "2027-03-31",
	"icon": "plane",
	"color": "teal",
	"state": "active",
	"completedAt": null,
	"completedMinor": null,
	"archivedAt": null,
	"progressMinor": 500000,
	"percentTenths": 167,
	"remainingMinor": 2500000,
	"requiredMonthlyMinor": 625000,
	"requiredStatus": "monthly",
	"paceMinor": 250000,
	"projectedMonth": "2027-09",
	"startNowMinor": 500000,
	"paceStatus": "behind",
	"addedThisMonthMinor": 0,
	"lastAddedOn": "2026-10-15",
	"locked": false,
	"keepEditable": false,
	"transactionCount": 3,
	"version": 1,
	"demo": false,
	"createdAt": "2026-09-01T06:30:00.000Z",
	"updatedAt": "2026-09-01T06:30:00.000Z"
}
```

Illustrative, archiving it and returning its money, `PATCH /api/goals/[id]`:

```json
{
	"state": "archived",
	"changedAt": "2026-11-02T06:30:00.000Z",
	"money": {
		"kind": "take-out",
		"withdrawalId": "0192…",
		"amountMinor": 500000,
		"currency": "INR",
		"occurredAt": "2026-11-02T06:30:00.000Z",
		"occurredOn": "2026-11-02",
		"createdAt": "2026-11-02T06:30:00.000Z",
		"to": { "kind": "unallocated" }
	}
}
```

Illustrative, the Undo of that:

```json
{
	"transactions": [{ "id": "0192…", "version": 1 }],
	"goal": {
		"id": "0192…",
		"version": 2,
		"previous": {
			"state": "active",
			"completedAt": null,
			"completedMinor": null,
			"archivedAt": null
		}
	}
}
```

Illustrative, a row in the list:

```text
[plane] Vacation                                  5,000.00 of 30,000.00
[████░░░░░░░░░░░░░░░░░░░░]
16.7% · by 31 Mar 2027                    6,250.00 a month to make March
Behind. At your pace, about Sep 2027, 6 months late.
```
