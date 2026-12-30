# /kalender reads the app's own data, and assessment dates are kept in the app

`/kalender` shows what the app itself stores: the **Sessions**, and the days on which each School has its
**Pretest** and **Posttest**. Those days are the new **Assessment Dates**, stored in `assessment_date` and
edited in the app by a **Daring Editor**. This supersedes
[ADR-0033](./0033-kalender-schedule-is-a-link-shared-google-sheet.md), which read the calendar from a
link-shared Google Sheet.

## Why

- **The sheet went stale.** Nobody kept it up, so the calendar showed dates that were no longer true.
- **Sessions were being entered twice**, once in the app and once in the sheet. ADR-0033 chose the sheet
  to avoid exactly that duplication, but the app has since become where Sessions are planned and recorded.

Only the test dates had no home in the app, so they are the one thing added.

## What was decided

- **The grain is School × kind × Stream × date**, with no time and no Siswa/GTK-MS split. A School may have
  several dates for one test and Stream.
- **Dates and completion boxes are independent.** `assessment_completion`
  ([ADR-0031](./0031-pretest-posttest-completion-is-tracked-as-delivery-not-outcomes.md)) does not change:
  a date ticks nothing, a tick needs no date, and dates never change a progress figure.
- **The dates the Programme already had are loaded once, by the migration.** The seed cannot be applied
  again to the populated database, and a load that could be repeated would overwrite later edits.

## In what order

1. The table, its queries and the one-time load ([#626](https://github.com/sugt-itb/sugt-itb-26/issues/626)).
2. `/kalender` reads the app's data and the sheet goes ([#627](https://github.com/sugt-itb/sugt-itb-26/issues/627)).
   **Until it lands, `/kalender` still reads the sheet.**
3. The dates are edited on `/pretest` and `/posttest` ([#628](https://github.com/sugt-itb/sugt-itb-26/issues/628)).
   Until it lands, nothing in the app changes them.

## What is lost, and accepted

- **The "Sesi 2 Asinkron" weeks.** The sheet had them; the app does not store them.
- **Upcoming Sesi daring.** An online Session is recorded only after it happened
  ([ADR-0036](./0036-online-sessions-carry-two-cohort-named-pengajar-and-are-recorded-delivered.md)), so
  the calendar shows past ones only.

## Alternatives rejected

- **Keeping the sheet as a fallback.** Two sources that can disagree, with nothing to say which is right.
- **A fixed list of dates in the code.** Every correction would need a developer and a deploy.
