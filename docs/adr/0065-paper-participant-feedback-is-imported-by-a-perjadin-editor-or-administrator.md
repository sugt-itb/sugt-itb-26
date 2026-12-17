# Paper Participant Feedback is imported by a Perjadin Editor or Administrator

Some Participants can't use the Session's link or QR code, so they fill in a paper form. Staff scan
the forms to PDF, an AI transcribes the PDFs into an `.xlsx`, and a **Feedback Import** (_Impor
Feedback Kertas_) brings that file into `participant_feedback`
([#582](https://github.com/sugt-itb/sugt-itb-26/issues/582),
[#583](https://github.com/sugt-itb/sugt-itb-26/issues/583),
[#584](https://github.com/sugt-itb/sugt-itb-26/issues/584),
[#585](https://github.com/sugt-itb/sugt-itb-26/issues/585)). One import is one file, for one
delivered offline Session and one Tipe Peserta (`Siswa` or `GTK-MS`).

## Decisions

- **This amends [ADR-0012](./0012-participants-write-through-a-short-lived-session-token.md).** A
  signed-in `Person` is now a second writer of `participant_feedback`, and only through a Feedback
  Import. The link stays the only way a Participant writes.
- **Only a Perjadin Editor or an Administrator** may import, list or delete one. Each query checks the
  Grant itself. This is narrower than [ADR-0048](./0048-a-perjadin-is-written-by-its-group.md): a
  Group member writes their Perjadin but can't import its feedback, because the import puts words in
  Participants' mouths and needs someone accountable for the transcription.
- **Offline Sessions only, and only once delivered.** An online Session has no paper form, and an
  arranged or cancelled one had no room to fill one in.
- **Provenance is stored but shown only to those two Grants.** Each row carries `source` (`link` or
  `paper`) and the batch it came from. Pimpinan, other Staff, the Unified Dashboard and the public
  aggregates read paper rows exactly like link rows. The people who import need to tell the two apart;
  nobody else does.
- **A paper row may miss a Rating, but must carry a name.** A Participant may leave a box unticked,
  and a transcription that invented a score would be worse than none. Every reader skips a missing
  Rating rather than counting it as 0. The name tightens the untrusted name of ADR-0012 ("the
  Participant types their own name, and nothing verifies it") and of
  [ADR-0009](./0009-the-tool-tracks-delivery-not-outcomes.md)'s no-attendee-list stance: a name is
  still unchecked, but an anonymous paper form can't be accounted for, so the parser and the query
  both refuse a blank one.
- **The file is refused as a whole** on any bad cell, and the uploader corrects it outside the app.
  There is no row editing; a mistake is corrected by deleting the import, which deletes its rows, and
  importing again. The same file can't be imported twice onto one Session.
- **A paper row's submitted time is the end of its Session**: `held_on` + `starts_at` + 2h15m, in the
  School's Time Zone. An offline Session lasts 2h15m, and the form is filled in as it closes. The
  length is a domain constant; offline Sessions still store no end time.
- **GTK-MS rows are stored as GTK.** The paper form doesn't say which, and `/feedback` already reads
  the two together.
- **It departs from [ADR-0064](./0064-keuangan-displays-the-block-b-tab-of-finances-spreadsheet.md)'s
  "no `.xlsx` parser".** The input here _is_ an `.xlsx`, and asking for a CSV export instead moves the
  cost onto every upload: Excel in the Indonesian locale writes `;`-separated CSV. `read-excel-file`,
  a maintained read-only parser, is added to `@sugt/internal` only (#583), with its sibling
  `write-excel-file` as a devDependency that builds the test fixtures. `read-excel-file` reads a
  formula as its cached value, so the parser finds formulas itself in the sheet's XML. `exceljs` (last release 2023) and `xlsx` on npm (2022) were rejected as stale.

## Consequences

- Two writers now reach `participant_feedback`. A reader can no longer assume every row was typed by
  a Participant; it can ask `source`.
- Paper rows are weaker evidence than link rows, and only two Grants can see which is which. Accepted:
  the averages are indicative either way (ADR-0012), and the importers are the ones who can judge a
  transcription.
- Each import and deletion is written to the Activity Log, against the Session's Perjadin. The Log is
  Administrator-only already, which fits who may see provenance.
- **Deploy order:** the migration runs before the code. Old code keeps working against the new schema,
  because no Rating is NULL until an import runs.

The tables are in [`docs/data-model.md`](../data-model.md).
