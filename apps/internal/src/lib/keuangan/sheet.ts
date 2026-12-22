import type { VerticalMerge } from "-/lib/xlsx-parts";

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
 * cell is `null`. A merged cell's value is on its first cell only, as in the file; `merges` lists the
 * vertical ones, for the readers that repeat them.
 */
export type SheetGrid = { rows: (SheetCell | null)[][]; merges: VerticalMerge[] };

/** One row of a tab's table: its number in the sheet, and its cell under each column. */
export type SheetRow<C extends string> = { sheetRow: number; cells: Record<C, SheetCell | null> };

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

/** A header cell's text: trimmed, with each run of whitespace made one space. */
const headerTextOf = (cell: SheetCell | null | undefined): string =>
  textOf(cell).replace(/\s+/g, " ");

/**
 * **A tab's table header, found by its text** (#600, #601): each column, every spelling a tab may head
 * it with, and how many distinct columns a row must name to be taken for a header row — then checked
 * in full by {@link headerColumns}. Built once per tab by {@link tableHeader}.
 */
export type TableHeader<C extends string> = {
  columns: readonly C[];
  spellings: Readonly<Record<C, readonly string[]>>;
  candidate: number;
  /** The column a header cell's text names, by any of its spellings. */
  named: ReadonlyMap<string, C>;
};

export function tableHeader<C extends string>(
  spellings: Readonly<Record<C, readonly string[]>>,
  candidate: number,
): TableHeader<C> {
  const columns = Object.keys(spellings) as C[];
  const named = new Map(
    columns.flatMap((column) => spellings[column].map((text) => [text, column] as const)),
  );
  return { columns, spellings, candidate, named };
}

/** The rows, zero-based, that name at least `header.candidate` of its columns. */
export const headerRows = <C extends string>(grid: SheetGrid, header: TableHeader<C>): number[] =>
  grid.rows.flatMap((row, index) =>
    new Set(row.map((cell) => header.named.get(headerTextOf(cell))).filter(Boolean)).size >=
    header.candidate
      ? [index]
      : [],
  );

/** Each column's index in a header row, refusing one missing from it or written twice. */
export function headerColumns<C extends string>(
  row: (SheetCell | null)[],
  sheetRow: number,
  header: TableHeader<C>,
): Record<C, number> {
  const columns = {} as Record<C, number>;
  for (const column of header.columns) {
    const at = row.flatMap((cell, index) =>
      header.named.get(headerTextOf(cell)) === column ? [index] : [],
    );
    const spelled = header.spellings[column].map((text) => `"${text}"`).join(" atau ");
    if (at.length === 0) fail(`Baris ${sheetRow}: kolom ${spelled} tidak ada di kepala tabel.`);
    if (at.length > 1) {
      fail(`Baris ${sheetRow}: kolom ${spelled} muncul lebih dari sekali di kepala tabel.`);
    }
    columns[column] = at[0]!;
  }
  return columns;
}

/** A column as the sheet heads it: which column it is, and its header cell's text. */
export type SheetHeading<C extends string> = { column: C; text: string };

/** The headings of a header row {@link headerColumns} has read, in the sheet's own order. */
export const headingsOf = <C extends string>(
  row: (SheetCell | null)[],
  columns: Record<C, number>,
): SheetHeading<C>[] =>
  (Object.keys(columns) as C[])
    .sort((a, b) => columns[a] - columns[b])
    .map((column) => ({ column, text: headerTextOf(row[columns[column]]) }));

/** One sheet row's cell under each column; `null` when every one of them is empty. */
export function cellsUnder<C extends string>(
  row: (SheetCell | null)[] | undefined,
  columns: Record<C, number>,
): Record<C, SheetCell | null> | null {
  const cells = {} as Record<C, SheetCell | null>;
  let any = false;
  for (const column of Object.keys(columns) as C[]) {
    cells[column] = row?.[columns[column]] ?? null;
    any ||= cells[column] !== null;
  }
  return any ? cells : null;
}
