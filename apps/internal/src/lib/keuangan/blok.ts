import { fail, type SheetCell, type SheetGrid } from "./sheet";

/**
 * **A Blok tab of the LPJ workbook** (#601): a Blok's header row, its **Budget Lines** and their
 * **Expenditures**, read as Finance wrote them. Blok A, C, E and F have exactly this shape; Blok B and
 * D add a Kelompok level on top of it (#602), reusing {@link BLOK_COLUMNS}.
 *
 * **The detail header** is found by its text: one row naming each of {@link BLOK_COLUMNS} once, by one
 * of its accepted spellings. Any other spelling is drift, as is a second header row.
 *
 * **Every row below it is classified**, or the tab fails:
 *
 * - **the Blok header row** — the first, whose `Kode` starts `Blok `. Its figures and Status are the
 *   tab's summary, shown as written even where they are odd;
 * - **a Budget Line** — a row with any of Pagu RAB, Realisasi, Sisa or Status. It may also carry a
 *   Nilai transaksi of its own;
 * - **an Expenditure** — a row with a Nilai transaksi and none of those. It belongs to the Budget Line
 *   above it when its `Kode` is blank, equal to the line's, or extends it (`A.1.1` → `A.1.1.2`).
 *   Otherwise it sits **directly under the Blok**, in its place in sheet order, and so do the blank-
 *   `Kode` Expenditures that follow it, until the next Budget Line;
 * - **a blank row**, skipped.
 *
 * Nothing is summed or compared: a Blok header that disagrees with its lines is shown as it is.
 */

/**
 * The detail header's columns, each with every spelling the tabs use for it. Two differ by tab: the
 * Sifat column is headed `Link Bukti` in Blok B, C, D and F although it holds Sifat values (`Riil`,
 * `Porsi`), and the evidence column is `Nama file bukti` or `Link / nama file bukti`.
 */
export const BLOK_COLUMNS = {
  Kode: ["Kode"],
  Uraian: ["Uraian"],
  Tanggal: ["Tanggal"],
  Sifat: ["Sifat", "Link Bukti"],
  Nilai: ["Nilai transaksi"],
  "Pagu RAB": ["Pagu RAB"],
  Realisasi: ["Realisasi"],
  Sisa: ["Sisa"],
  Status: ["Status"],
  Bukti: ["Nama file bukti", "Link / nama file bukti"],
  Keterangan: ["Keterangan"],
} as const satisfies Record<string, readonly string[]>;

export type BlokColumn = keyof typeof BLOK_COLUMNS;

const COLUMNS = Object.keys(BLOK_COLUMNS) as BlokColumn[];

/** The figures that make a row a Budget Line. */
const LINE_FIGURES: readonly BlokColumn[] = ["Pagu RAB", "Realisasi", "Sisa", "Status"];

/** One row of a Blok tab: its number in the sheet, and its cell under each column. */
export type BlokRow = { sheetRow: number; cells: Record<BlokColumn, SheetCell | null> };

/** A Budget Line and the Expenditures beneath it, in sheet order. */
export type BudgetLine = { row: BlokRow; expenditures: BlokRow[] };

/** What follows the Blok header, in sheet order: a Budget Line, or an Expenditure directly under it. */
export type BlokEntry = { kind: "line"; line: BudgetLine } | { kind: "expenditure"; row: BlokRow };

export type BlokTab = { header: BlokRow; entries: BlokEntry[] };

/** The column a header cell's text names, by any of its spellings. */
const SPELLINGS = new Map<string, BlokColumn>(
  COLUMNS.flatMap((column) => BLOK_COLUMNS[column].map((text) => [text, column] as const)),
);

/** A header cell's text, trimmed with its runs of whitespace made one space. */
const headerText = (cell: SheetCell | null | undefined) =>
  cell?.kind === "text" ? cell.text.trim().replace(/\s+/g, " ") : "";

/** At least this many recognised header texts make a row a header row, to be checked in full. */
const HEADER_CANDIDATE = 4;

/** Each column's index in the header row, refusing one missing or written twice. */
function headerColumns(row: (SheetCell | null)[], sheetRow: number): Record<BlokColumn, number> {
  const columns = {} as Record<BlokColumn, number>;
  for (const column of COLUMNS) {
    const at = row.flatMap((cell, index) =>
      SPELLINGS.get(headerText(cell)) === column ? [index] : [],
    );
    const spellings = BLOK_COLUMNS[column].map((text) => `"${text}"`).join(" atau ");
    if (at.length === 0) fail(`Baris ${sheetRow}: kolom ${spellings} tidak ada di kepala tabel.`);
    if (at.length > 1) {
      fail(`Baris ${sheetRow}: kolom ${spellings} muncul lebih dari sekali di kepala tabel.`);
    }
    columns[column] = at[0]!;
  }
  return columns;
}

/** A `Kode` as text — Finance may type `1.1` as a number — trimmed; empty when blank. */
function kodeOf(cell: SheetCell | null): string {
  if (cell === null) return "";
  if (cell.kind === "text") return cell.text.trim();
  if (cell.kind === "number") return String(cell.value);
  return cell.day;
}

/** Whether an Expenditure's `Kode` places it under the Budget Line with `lineKode`. */
const belongsTo = (kode: string, lineKode: string) =>
  kode === "" || (lineKode !== "" && (kode === lineKode || kode.startsWith(`${lineKode}.`)));

/** Read a Blok tab's grid, or throw the drift that stops it. */
export function readBlok(grid: SheetGrid): { tab: BlokTab; rowCount: number } {
  const headers = grid.rows.flatMap((row, index) =>
    new Set(row.map((cell) => SPELLINGS.get(headerText(cell))).filter(Boolean)).size >=
    HEADER_CANDIDATE
      ? [index]
      : [],
  );
  if (headers.length === 0) {
    fail(`Tidak ada kepala tabel (${COLUMNS.map((c) => BLOK_COLUMNS[c][0]).join(" | ")}).`);
  }
  if (headers.length > 1) {
    fail(
      `Kepala tabel muncul ${headers.length} kali, di baris ${headers.map((index) => index + 1).join(", ")}; seharusnya sekali.`,
    );
  }
  const headerIndex = headers[0]!;
  const columns = headerColumns(grid.rows[headerIndex]!, headerIndex + 1);

  let header: BlokRow | null = null;
  const entries: BlokEntry[] = [];
  /** The Budget Line Expenditures attach to, or `null` once one has fallen directly under the Blok. */
  let current: BudgetLine | null = null;
  let rowCount = 0;

  for (let index = headerIndex + 1; index < grid.rows.length; index++) {
    const source = grid.rows[index] ?? [];
    const row: BlokRow = {
      sheetRow: index + 1,
      cells: Object.fromEntries(
        COLUMNS.map((column) => [column, source[columns[column]] ?? null]),
      ) as Record<BlokColumn, SheetCell | null>,
    };
    if (COLUMNS.every((column) => row.cells[column] === null)) continue;
    rowCount++;

    const kode = kodeOf(row.cells.Kode);
    if (header === null) {
      if (!kode.startsWith("Blok ")) {
        fail(
          `Baris ${row.sheetRow}: baris pertama di bawah kepala tabel harus baris Blok — Kode diawali "Blok ", bukan "${kode}".`,
        );
      }
      header = row;
      continue;
    }

    if (LINE_FIGURES.some((column) => row.cells[column] !== null)) {
      current = { row, expenditures: [] };
      entries.push({ kind: "line", line: current });
    } else if (row.cells.Nilai !== null) {
      if (current !== null && belongsTo(kode, kodeOf(current.row.cells.Kode))) {
        current.expenditures.push(row);
      } else {
        current = null;
        entries.push({ kind: "expenditure", row });
      }
    } else {
      fail(
        `Baris ${row.sheetRow}: baris ini bukan Budget Line (tanpa Pagu RAB, Realisasi, Sisa atau Status) dan bukan pengeluaran (tanpa Nilai transaksi).`,
      );
    }
  }

  if (header === null) fail(`Tidak ada baris Blok di bawah kepala tabel baris ${headerIndex + 1}.`);
  return { tab: { header: header!, entries }, rowCount };
}
