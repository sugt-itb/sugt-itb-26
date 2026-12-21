# `/keuangan` reads Finance's LPJ workbook as `.xlsx`

Finance now reports in an **LPJ workbook**: one Google Sheet with a Rekap tab and one tab per
**Blok** (A–F) of the programme budget. It replaces the Block B tab of the Pelaporan SSPT spreadsheet
that `/keuangan` showed, so `/keuangan` now shows the workbook
([#600](https://github.com/sugt-itb/sugt-itb-26/issues/600),
[#601](https://github.com/sugt-itb/sugt-itb-26/issues/601),
[#602](https://github.com/sugt-itb/sugt-itb-26/issues/602)). This **partly supersedes**
[ADR-0064](./0064-keuangan-displays-the-block-b-tab-of-finances-spreadsheet.md): how the file is
read changes, and what the view is for does not.

## What stays

- **A live, read-only view of a link-shared copy.** No credentials and no Google API, as
  [ADR-0033](./0033-kalender-schedule-is-a-link-shared-google-sheet.md) has it. Nothing about the
  budget is stored, only the pointer in `keuangan_source`, which an Administrator sets on
  `/pengaturan`. No forms, no export, and no link to the spreadsheet on the page
  ([ADR-0059](./0059-programme-wide-money-is-not-in-the-app.md) and ADR-0064 stand).
- **The audience**, `canViewKeuangan`, checked before the source or the workbook is read.
- **A typed failure, never partial data**: a generic sentence on the page, the specific reason on
  `/pengaturan`, which reads before it stores.

## What changes

- **One `.xlsx` export of the whole workbook, instead of a CSV per tab.** `.../export?format=xlsx` is
  one request, with a 15 s timeout, `cache: "no-store"`, a 20 MB cap, and an HTML or non-zip answer
  refused. It is parsed with `read-excel-file`, which `@sugt/internal` already depends on for the
  Feedback Import ([ADR-0065](./0065-paper-participant-feedback-is-imported-by-a-perjadin-editor-or-administrator.md)),
  so ADR-0064's objection — a new dependency — no longer applies. `exceljs`, SheetJS and the Sheets
  API stay rejected.
- **Tabs are found by exact name**, trimmed, from one list: `Rekap Blok A-B-E`, `Blok A` … `Blok F`.
  Hidden tabs and the reference tabs `Pagu RAB` and `Kode dan Bukti` are never read. So the source is
  the workbook's address alone: `keuangan_source.gid` is dropped, and the stored Block B row is
  deleted, since the new reader cannot read that copy.
- **Hyperlinks come from the file.** Evidence links are cell hyperlinks to Drive files, which the
  `.xlsx` keeps and CSV lost. `read-excel-file` returns values only, so the reader follows each
  `<hyperlink>` to the sheet's relationships part itself, with the same `node:zlib` unzip the
  Feedback Import uses. It reads error values such as `#REF!` the same way, since the package reads
  them as empty. **No helper columns**: `Link_raw` and `Alokasi_formula` are retired.
- **No arithmetic checks.** The workbook does not reconcile with itself: Rekap's figures differ from
  some Blok tabs' header rows, a few cells hold error values or formula text, and some labels are
  wrong. ADR-0064's reader refused a sheet whose rows did not sum to Finance's total row; this one
  checks no total, within a tab or across tabs, and shows every figure, label and `Status` as written.
  A money, percentage or date cell holding text shows that text.
- **Each tab fails on its own, and only on structural drift**: a missing tab, a required header
  missing or duplicated, or a row the reader cannot classify. A broken tab shows the failure on that
  tab alone while the others render. Failing to fetch or open the workbook still fails the whole
  page. Headers are found by their text, since each tab opens with title and note lines of varying
  length.

## Consequences

- **A wrong figure in Finance's workbook is shown as it is.** ADR-0064 preferred no figure to a wrong
  total; here the totals are Finance's own, not the app's, and the workbook is known not to agree with
  itself, so a check would refuse it for good. The view says it is read-only and Finance's.
- **The link-shared copy is still the accepted cost**: anyone holding its URL reads every figure, the
  names in it and the evidence links. The URL is shown only to Administrators.
- **Deploy:** the migration deletes the old source, so `/keuangan` says
  `Sumber data keuangan belum diatur.` until an Administrator sets the LPJ copy
  ([#603](https://github.com/sugt-itb/sugt-itb-26/issues/603)).
