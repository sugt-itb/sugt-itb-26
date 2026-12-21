import {
  cellsUnder,
  fail,
  headerColumns,
  headerRows,
  type SheetCell,
  type SheetGrid,
  tableHeader,
} from "./sheet";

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
 *   `Kode` Expenditures straight after it. One whose `Kode` is the line's or extends it still belongs
 *   to that line, even after such a run;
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

/** The figures that make a row a Budget Line. */
const LINE_FIGURES: readonly BlokColumn[] = ["Pagu RAB", "Realisasi", "Sisa", "Status"];

/** One row of a Blok tab: its number in the sheet, and its cell under each column. */
export type BlokRow = { sheetRow: number; cells: Record<BlokColumn, SheetCell | null> };

/** A Budget Line and the Expenditures beneath it, in sheet order. */
export type BudgetLine = { row: BlokRow; expenditures: BlokRow[] };

/** What follows the Blok header, in sheet order: a Budget Line, or an Expenditure directly under it. */
export type BlokEntry = { kind: "line"; line: BudgetLine } | { kind: "expenditure"; row: BlokRow };

export type BlokTab = { header: BlokRow; entries: BlokEntry[] };

/** At least four of its columns, by any spelling, make a row a header row. */
const HEADER = tableHeader(BLOK_COLUMNS, 4);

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
  const headers = headerRows(grid, HEADER);
  if (headers.length === 0) {
    fail(
      `Tidak ada kepala tabel (${HEADER.columns.map((column) => BLOK_COLUMNS[column][0]).join(" | ")}).`,
    );
  }
  if (headers.length > 1) {
    fail(
      `Kepala tabel muncul ${headers.length} kali, di baris ${headers.map((index) => index + 1).join(", ")}; seharusnya sekali.`,
    );
  }
  const headerIndex = headers[0]!;
  const columns = headerColumns(grid.rows[headerIndex]!, headerIndex + 1, HEADER);

  let header: BlokRow | null = null;
  const entries: BlokEntry[] = [];
  /** The latest Budget Line: an Expenditure whose `Kode` is its own or extends it belongs to it. */
  let line: BudgetLine | null = null;
  /** Whether the latest Expenditure fell directly under the Blok, taking blank-`Kode` ones after it. */
  let loose = false;
  let rowCount = 0;

  for (let index = headerIndex + 1; index < grid.rows.length; index++) {
    const cells = cellsUnder(grid.rows[index], columns);
    if (cells === null) continue;
    const row: BlokRow = { sheetRow: index + 1, cells };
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
      line = { row, expenditures: [] };
      loose = false;
      entries.push({ kind: "line", line });
    } else if (row.cells.Nilai !== null) {
      if (
        line !== null &&
        !(loose && kode === "") &&
        belongsTo(kode, kodeOf(line.row.cells.Kode))
      ) {
        line.expenditures.push(row);
        loose = false;
      } else {
        loose = true;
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
