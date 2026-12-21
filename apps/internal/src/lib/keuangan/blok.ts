import {
  cellsUnder,
  fail,
  headerColumns,
  headerRows,
  type SheetCell,
  type SheetGrid,
  type TableHeader,
  tableHeader,
} from "./sheet";

/**
 * **A Blok tab of the LPJ workbook** (#601): a Blok's header row, its **Budget Lines** and their
 * **Expenditures**, read as Finance wrote them. Blok A, C, E and F have exactly this shape; Blok B and
 * D add a Kelompok level on top of it, and Blok B a Klaster table above it (#602, {@link readDetail}).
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

/** A Budget Line: its Luring sub-rows (Blok B), then its Expenditures, each in sheet order. */
export type BudgetLine = { row: BlokRow; luring: BlokRow[]; expenditures: BlokRow[] };

/** A Kelompok row of Blok B or D, and the Budget Lines beneath it. */
export type Kelompok = { row: BlokRow; lines: BudgetLine[] };

/**
 * What follows the Blok header, in sheet order: a Kelompok (Blok B and D), a Budget Line, or an
 * Expenditure directly under the Blok.
 */
export type BlokEntry =
  | { kind: "kelompok"; kelompok: Kelompok }
  | { kind: "line"; line: BudgetLine }
  | { kind: "expenditure"; row: BlokRow };

/** Blok B's `A. REKAP PER KLASTER` table: its title line, when it has one, and its rows. */
export type KlasterTable = { title: SheetCell[] | null; rows: KlasterRow[] };

export type BlokTab = {
  header: BlokRow;
  entries: BlokEntry[];
  /** Blok B's Klaster table; `null` on every other tab. */
  klaster: KlasterTable | null;
};

/** At least four of its columns, by any spelling, make a row a header row. */
const HEADER = tableHeader(BLOK_COLUMNS, 4);

/** The Klaster table's columns, in the sheet's order, each headed by its own name. */
export const KLASTER_COLUMNS = [
  "Klaster",
  "Wilayah",
  "Kelompok",
  "Sekolah",
  "Pagu RAB",
  "Realisasi",
  "Sisa",
  "Serapan",
  "Kelompok ⚠",
] as const;

export type KlasterColumn = (typeof KLASTER_COLUMNS)[number];

export type KlasterRow = { sheetRow: number; cells: Record<KlasterColumn, SheetCell | null> };

/** Five of its nine columns make a row the Klaster header; the detail header shares only three. */
const KLASTER_HEADER = tableHeader(
  KLASTER_COLUMNS.reduce(
    (spellings, column) => ({ ...spellings, [column]: [column] }),
    {} as Record<KlasterColumn, readonly string[]>,
  ),
  5,
);

/** A Kelompok row's `Kode`: `K1-G03`. */
const KELOMPOK_KODE = /^K\d+-G\d+$/;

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

/** A row's non-empty cells, in column order. */
const lineOf = (row: (SheetCell | null)[] | undefined) =>
  (row ?? []).filter((cell) => cell !== null);

/** The one row `header` names, zero-based, or the drift that stops the tab. */
function onlyHeader<C extends string>(grid: SheetGrid, header: TableHeader<C>, what: string) {
  const rows = headerRows(grid, header);
  if (rows.length === 0) {
    fail(
      `Tidak ada ${what} (${header.columns.map((column) => header.spellings[column][0]).join(" | ")}).`,
    );
  }
  if (rows.length > 1) {
    fail(
      `${what[0]!.toUpperCase()}${what.slice(1)} muncul ${rows.length} kali, di baris ${rows.map((index) => index + 1).join(", ")}; seharusnya sekali.`,
    );
  }
  return rows[0]!;
}

/**
 * Read a Blok tab with the two-level shape — Blok A, C, E and F — or throw the drift that stops it.
 */
export function readBlok(grid: SheetGrid): { tab: BlokTab; rowCount: number } {
  return readDetail(grid, false);
}

/**
 * Read Blok D: the generic shape with a Kelompok level (#602). See {@link readDetail} for where a
 * Kelompok ends.
 */
export function readKelompokBlok(grid: SheetGrid): { tab: BlokTab; rowCount: number } {
  return readDetail(grid, true);
}

/**
 * Read Blok B: its Klaster table, then the Kelompok shape of {@link readKelompokBlok} under the
 * detail header (#602).
 *
 * The Klaster table is the one row headed by {@link KLASTER_COLUMNS}, above the detail header, and
 * the rows straight under it — a row per Klaster and `TOTAL` — up to the first blank row or lone
 * text line (the `B. RINCIAN PER KELOMPOK` section title). Its title is the lone text line straight
 * above its header, if there is one. A missing or repeated Klaster header fails the tab.
 */
export function readBlokB(grid: SheetGrid): { tab: BlokTab; rowCount: number } {
  const detail = readDetail(grid, true);
  const detailAt = onlyHeader(grid, HEADER, "kepala tabel");
  const at = onlyHeader(grid, KLASTER_HEADER, "kepala tabel Klaster");
  if (at > detailAt) fail(`Baris ${at + 1}: tabel Klaster harus di atas kepala tabel rincian.`);
  const columns = headerColumns(grid.rows[at]!, at + 1, KLASTER_HEADER);

  const rows: KlasterRow[] = [];
  for (let index = at + 1; index < detailAt; index++) {
    const line = lineOf(grid.rows[index]);
    const cells = cellsUnder(grid.rows[index], columns);
    if (cells === null || (line.length === 1 && line[0]!.kind === "text")) break;
    rows.push({ sheetRow: index + 1, cells });
  }
  const above = lineOf(grid.rows[at - 1]);
  const title = above.length === 1 && above[0]!.kind === "text" ? above : null;

  return {
    tab: { ...detail.tab, klaster: { title, rows } },
    rowCount: rows.length + detail.rowCount,
  };
}

/**
 * The detail table under the one detail header: the Blok header row, then every row classified.
 *
 * **With `kelompok`** (Blok B and D), three more kinds of row, on top of the generic ones:
 *
 * - **a Kelompok row** — `Kode` `K<n>-G<nn>`. The rows after it are its own until the next Kelompok,
 *   or until a Budget Line coded for the Blok itself;
 * - **a Luring sub-row** — no `Kode`, an Uraian starting `Luring `. It belongs to the Budget Line
 *   above it, and fails the tab where there is none;
 * - inside a Kelompok, **an Expenditure** belongs to the Budget Line above it, whatever its `Kode`:
 *   it may extend the line's, repeat it, or carry a sibling's number. One with no line above it in
 *   its Kelompok fails the tab.
 *
 * **A Kelompok ends at a Budget Line coded for the Blok itself**: `<letter>.<name>` for the tab's own
 * Blok letter, `<name>` not a Kelompok's `G<n>` — Blok D's `D.Expo`, after its last Kelompok. Such a
 * line sits directly under the Blok, and the rows after it follow the generic rules until the next
 * Kelompok. Every other Budget Line inside a Kelompok — `1.2`, `AB.1`, `D.G1.2`, or one with no
 * `Kode` — is that Kelompok's, even where its code names another Kelompok's lines.
 */
function readDetail(grid: SheetGrid, kelompok: boolean): { tab: BlokTab; rowCount: number } {
  const headerIndex = onlyHeader(grid, HEADER, "kepala tabel");
  const columns = headerColumns(grid.rows[headerIndex]!, headerIndex + 1, HEADER);

  let header: BlokRow | null = null;
  let ownLine: RegExp | null = null;
  const entries: BlokEntry[] = [];
  /** The Kelompok the rows belong to, or `null` outside any. */
  let group: Kelompok | null = null;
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
      const letter = /^Blok\s+([A-Za-z]+)/.exec(kode)?.[1];
      ownLine = letter ? new RegExp(`^${letter}\\.(?!G\\d+(\\.|$))`) : null;
      continue;
    }

    const uraian = row.cells.Uraian?.kind === "text" ? row.cells.Uraian.text.trim() : "";
    const isLine = LINE_FIGURES.some((column) => row.cells[column] !== null);

    if (kelompok && KELOMPOK_KODE.test(kode)) {
      group = { row, lines: [] };
      line = null;
      loose = false;
      entries.push({ kind: "kelompok", kelompok: group });
    } else if (kelompok && kode === "" && uraian.startsWith("Luring ")) {
      if (line === null) {
        fail(`Baris ${row.sheetRow}: baris Luring tanpa Budget Line di atasnya.`);
      }
      line!.luring.push(row);
    } else if (isLine) {
      line = { row, luring: [], expenditures: [] };
      loose = false;
      if (group !== null && !ownLine?.test(kode)) {
        group.lines.push(line);
      } else {
        group = null;
        entries.push({ kind: "line", line });
      }
    } else if (row.cells.Nilai !== null && group !== null) {
      if (line === null) {
        fail(`Baris ${row.sheetRow}: pengeluaran di bawah Kelompok tanpa Budget Line di atasnya.`);
      }
      line!.expenditures.push(row);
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
  return { tab: { header: header!, entries, klaster: null }, rowCount };
}
