import { fail, type SheetCell, type SheetGrid, textOf } from "./sheet";

/**
 * **The Rekap tab of the LPJ workbook (`Rekap Blok A-B-E`)** (#600). It holds, in order:
 *
 * - a title line, note lines, and an **as-of line** (`Realisasi <date>`) — the title, which titles
 *   the first table, and the as-of line are kept; the notes are not shown;
 * - a first table under the header `Blok | Uraian | Pagu RAB | Realisasi | Sisa | Serapan | Sumber`:
 *   a row per Blok, Blok B's Klaster beneath it, a `TOTAL` row and a remainder row;
 * - a second table, with its own title line (`Milestones 100%`) and the same header.
 *
 * Both tables are read in sheet order, every row as written: a blank cell stays blank, and a money or
 * percentage cell holding text keeps its text. Only the seven columns are read: a cell beside the
 * table, outside every header, is not shown. Nothing is summed or checked against anything.
 *
 * **What fails the tab:** a header row that is not exactly the seven columns once each, or not
 * exactly two header rows, or a second table with no title line straight above its header. Header
 * rows are found by their text, since the lines above the first one vary in number.
 */

/** The seven columns of both tables, in the sheet's order. Matched against a header cell, trimmed. */
export const REKAP_COLUMNS = [
  "Blok",
  "Uraian",
  "Pagu RAB",
  "Realisasi",
  "Sisa",
  "Serapan",
  "Sumber",
] as const;

export type RekapColumn = (typeof REKAP_COLUMNS)[number];

/** One row of a Rekap table: its number in the sheet, and its cell under each column. */
export type RekapRow = { sheetRow: number; cells: Record<RekapColumn, SheetCell | null> };

/** One table: its title line's cells, and its rows in sheet order. */
export type RekapTable = { title: SheetCell[]; rows: RekapRow[] };

export type RekapTab = {
  /** The line opening `Realisasi`, when the tab has one. */
  asOf: SheetCell[] | null;
  tables: [RekapTable, RekapTable];
};

/** A row's non-empty cells, in column order: what a title, note or as-of line is. */
const lineOf = (row: (SheetCell | null)[]) => row.filter((cell) => cell !== null);

/** At least this many of the seven header texts make a row a header row, to be checked in full. */
const HEADER_CANDIDATE = 3;

/** Each column's index in a header row, refusing a column missing from it or written twice. */
function headerColumns(row: (SheetCell | null)[], sheetRow: number): Record<RekapColumn, number> {
  const columns = {} as Record<RekapColumn, number>;
  for (const header of REKAP_COLUMNS) {
    const at = row.flatMap((cell, column) => (textOf(cell) === header ? [column] : []));
    if (at.length === 0) fail(`Baris ${sheetRow}: kolom "${header}" tidak ada di kepala tabel.`);
    if (at.length > 1) {
      fail(`Baris ${sheetRow}: kolom "${header}" muncul lebih dari sekali di kepala tabel.`);
    }
    columns[header] = at[0]!;
  }
  return columns;
}

/** The rows from `from` up to (not including) `to`, zero-based, that hold anything under a column. */
function tableRows(
  grid: SheetGrid,
  columns: Record<RekapColumn, number>,
  from: number,
  to: number,
): RekapRow[] {
  const rows: RekapRow[] = [];
  for (let index = from; index < to; index++) {
    const row = grid.rows[index] ?? [];
    const cells = Object.fromEntries(
      REKAP_COLUMNS.map((header) => [header, row[columns[header]] ?? null]),
    ) as Record<RekapColumn, SheetCell | null>;
    if (REKAP_COLUMNS.every((header) => cells[header] === null)) continue;
    rows.push({ sheetRow: index + 1, cells });
  }
  return rows;
}

/** Read the Rekap tab's grid, or throw the drift that stops it. */
export function readRekap(grid: SheetGrid): { tab: RekapTab; rowCount: number } {
  const headers = grid.rows.flatMap((row, index) =>
    REKAP_COLUMNS.filter((header) => row.some((cell) => textOf(cell) === header)).length >=
    HEADER_CANDIDATE
      ? [index]
      : [],
  );
  const expected = `kepala tabel (${REKAP_COLUMNS.join(" | ")})`;
  if (headers.length === 0) fail(`Tidak ada ${expected}.`);
  if (headers.length === 1) {
    fail(`Hanya satu ${expected}; tabel kedua (Milestones) tidak ditemukan.`);
  }
  if (headers.length > 2) {
    fail(
      `Ada ${headers.length} ${expected}, di baris ${headers.map((index) => index + 1).join(", ")}; seharusnya dua.`,
    );
  }
  const [first, second] = headers as [number, number];
  const firstColumns = headerColumns(grid.rows[first]!, first + 1);
  const secondColumns = headerColumns(grid.rows[second]!, second + 1);

  // The second table's title is the nearest non-empty row above its header: one text cell alone.
  let titleRow = second - 1;
  while (titleRow > first && lineOf(grid.rows[titleRow] ?? []).length === 0) titleRow--;
  const secondTitle = lineOf(grid.rows[titleRow] ?? []);
  if (titleRow === first || secondTitle.length !== 1 || secondTitle[0]!.kind !== "text") {
    fail(
      `Baris ${second + 1}: tabel kedua tidak berjudul — baris di atas kepala tabelnya harus berisi judulnya saja (mis. "Milestones 100%").`,
    );
  }

  const lines = grid.rows
    .slice(0, first)
    .map(lineOf)
    .filter((line) => line.length > 0);
  const [title = [], ...rest] = lines;
  const asOf = rest.find((line) => /^realisasi\b/i.test(textOf(line[0]))) ?? null;

  const tables: [RekapTable, RekapTable] = [
    { title, rows: tableRows(grid, firstColumns, first + 1, titleRow) },
    { title: secondTitle, rows: tableRows(grid, secondColumns, second + 1, grid.rows.length) },
  ];
  return {
    tab: { asOf, tables },
    rowCount: tables[0].rows.length + tables[1].rows.length,
  };
}
