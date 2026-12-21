/**
 * **One tab of the LPJ workbook, as the readers see it** (#600). The workbook reader turns each tab it
 * reads into a {@link SheetGrid}; each tab's own reader (`./rekap.ts`, and the Blok tabs' after it)
 * turns that grid into the rows `/keuangan` shows, or a {@link TabFailure}.
 *
 * Nothing here checks arithmetic. The workbook does not reconcile with itself, so a figure is shown as
 * written, and a money cell holding text — an error value, a formula written as text, a note — is
 * that text, not a failure. Only **structural drift** fails a tab: a missing tab, a required header
 * missing or duplicated, or a row the reader cannot classify.
 */

/** What a cell holds, as the sheet has it. A date is its calendar day, `YYYY-MM-DD`. */
export type SheetValue =
  | { kind: "text"; text: string }
  | { kind: "number"; value: number }
  | { kind: "date"; day: string };

/** One non-empty cell: its value and, when the cell carries a hyperlink, the link's target. */
export type SheetCell = SheetValue & { link: string | null };

/**
 * A tab's cells by row and column: `rows[0]` is the sheet's row 1, `rows[r][0]` its column A. An empty
 * cell is `null`.
 */
export type SheetGrid = { rows: (SheetCell | null)[][] };

/** The sentence `/keuangan` shows on any failure; the specific reason is in `detail`. */
export const KEUANGAN_SHEET_ERROR = "Gagal memuat data keuangan dari spreadsheet";

/** A tab that could not be read, or a workbook that could not be fetched or opened. */
export type TabFailure = { ok: false; error: string; detail: string };

/**
 * One tab's result: its contents and how many rows were read (what `/pengaturan`'s confirmation
 * counts), or why it failed — never part of it.
 */
export type TabResult<T> = { ok: true; tab: T; rowCount: number } | TabFailure;

/** A failure the tab readers throw to stop at the first broken rule; the workbook reader catches it. */
export class TabError extends Error {}

/** Stop reading the tab, saying why. */
export const fail = (detail: string): never => {
  throw new TabError(detail);
};

/** A cell's text when it holds text, trimmed; empty otherwise. What headers are matched against. */
export const textOf = (cell: SheetCell | null | undefined): string =>
  cell?.kind === "text" ? cell.text.trim() : "";
