import {
  cellsUnder,
  fail,
  headerColumns,
  headerRows,
  headingsOf,
  type SheetCell,
  type SheetGrid,
  type SheetHeading,
  type SheetRow,
  type TableHeader,
  tableHeader,
  textOf,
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
 *   Blok's own, shown as written even where they are odd;
 * - **a Moda row** (#607) — Finance's subtotal of a Budget Line's spending by transport mode ("moda" is
 *   the workbook's word): a Realisasi with no `Kode`, Nilai transaksi, Pagu RAB, Sisa or Status, and an
 *   Uraian that is blank or starts `·`. It belongs to the Budget Line above it, never starting or ending
 *   one, and fails the tab where there is none;
 * - **a total row** (#607) — no `Kode`, an Uraian starting `TOTAL`, and any of a Budget Line's figures:
 *   Blok B's `TOTAL KESELURUHAN`. It stands directly under the Blok, ends the Kelompok and the Budget
 *   Line above it, and holds nothing;
 * - **a Budget Line** — any other row with any of Pagu RAB, Realisasi, Sisa or Status. It may also carry
 *   a Nilai transaksi of its own;
 * - **an Expenditure** — a row with a Nilai transaksi and none of those. It belongs to the Budget Line
 *   above it when its `Kode` is blank, equal to the line's, or extends it (`A.1.1` → `A.1.1.2`).
 *   Otherwise it sits **directly under the Blok**, in its place in sheet order, and so do the blank-
 *   `Kode` Expenditures straight after it. One whose `Kode` is the line's or extends it still belongs
 *   to that line, even after such a run;
 * - **a blank row**, skipped.
 *
 * **A vertically merged text cell** ({@link REPEATED_COLUMNS}) then shows its value, and its hyperlink,
 * on every row it covers (#607). Rows are classified and attached on the cells as the sheet has them,
 * before that, so a repeated value never changes what a row is or what it belongs to.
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

/** A Budget Line's figures. A Moda row or a total row carries some of them too, and is told apart first. */
const LINE_FIGURES: readonly BlokColumn[] = ["Pagu RAB", "Realisasi", "Sisa", "Status"];

/**
 * The columns whose vertical merges are repeated on each row they cover: the text ones. A merged figure
 * or Status stays on its first row, since repeating it would read as money counted again.
 */
const REPEATED_COLUMNS: readonly BlokColumn[] = [
  "Kode",
  "Uraian",
  "Tanggal",
  "Sifat",
  "Bukti",
  "Keterangan",
];

/** One row of a Blok tab's detail table. */
export type BlokRow = SheetRow<BlokColumn>;

/** A row a Budget Line holds: a Luring sub-row (Blok B), a Moda row, or an Expenditure. */
export type HeldRow = { kind: "luring" | "moda" | "expenditure"; row: BlokRow };

/** A Budget Line: its own row, then the rows it holds, in sheet order. */
export type BudgetLine = { row: BlokRow; rows: HeldRow[] };

/**
 * A Kelompok row of Blok B or D, and the Budget Lines beneath it. The workbook's Kelompok is a
 * Sub-Cluster (CONTEXT.md), kept under the workbook's word because it is shown as written and linked
 * to no Sub-Cluster.
 */
export type Kelompok = { row: BlokRow; lines: BudgetLine[] };

/**
 * What follows the Blok header, in sheet order: a Kelompok (Blok B and D), a Budget Line, an
 * Expenditure directly under the Blok, or a total row.
 */
export type BlokEntry =
  | { kind: "kelompok"; kelompok: Kelompok }
  | { kind: "line"; line: BudgetLine }
  | { kind: "expenditure"; row: BlokRow }
  | { kind: "total"; row: BlokRow };

/** Blok B's `A. REKAP PER KLASTER` table: its title line, when it has one, and its rows. */
export type KlasterTable = { title: SheetCell[] | null; rows: KlasterRow[] };

export type BlokTab = {
  /** The detail table's columns as this tab heads and orders them. */
  headings: SheetHeading<BlokColumn>[];
  /** The Blok header row. */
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

export type KlasterRow = SheetRow<KlasterColumn>;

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

/** Whether a row with no `Kode` is a Moda row: a Realisasi alone, its Uraian blank or starting `·`. */
const isModa = (cells: BlokRow["cells"]) =>
  cells.Realisasi !== null &&
  cells.Nilai === null &&
  LINE_FIGURES.every((column) => column === "Realisasi" || cells[column] === null) &&
  (cells.Uraian === null || textOf(cells.Uraian).startsWith("·"));

/**
 * What the vertical merges under the header at `headerRow` repeat, by sheet row: each merged cell of
 * {@link REPEATED_COLUMNS}, for every row it covers below its first.
 */
function repeatedCells(grid: SheetGrid, headerRow: number, columns: Record<BlokColumn, number>) {
  const repeated = new Map<number, Partial<BlokRow["cells"]>>();
  for (const merge of grid.merges) {
    const [first, ...covered] = merge.rows as [number, ...number[]];
    const column = REPEATED_COLUMNS.find((name) => columns[name] === merge.column);
    const cell = grid.rows[first - 1]?.[merge.column] ?? null;
    if (column === undefined || cell === null || first <= headerRow) continue;
    for (const sheetRow of covered) {
      repeated.set(sheetRow, { ...repeated.get(sheetRow), [column]: cell });
    }
  }
  return repeated;
}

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

/** A tab's contents and how many rows were read. */
type Read = { tab: BlokTab; rowCount: number };

/** A lone text cell: a title or section line, such as `B. RINCIAN PER KELOMPOK`. */
const isTitleLine = (line: SheetCell[]) => line.length === 1 && line[0]!.kind === "text";

/**
 * Read a Blok tab with the two-level shape — Blok A, C, E and F — or throw the drift that stops it.
 */
export function readBlok(grid: SheetGrid): Read {
  return readDetail(grid, null);
}

/**
 * Read Blok D: the generic shape with a Kelompok level (#602). See {@link readDetail} for where a
 * Kelompok ends.
 */
export function readBlokD(grid: SheetGrid): Read {
  return readDetail(grid, "D");
}

/**
 * Read Blok B: its Klaster table, then the Kelompok shape of {@link readBlokD} under the detail
 * header (#602).
 *
 * The Klaster table is the one row headed by {@link KLASTER_COLUMNS}, above the detail header, and
 * the rows under it — a row per Klaster and `TOTAL` — blank rows skipped, up to the first lone text
 * line (the `B. RINCIAN PER KELOMPOK` section title). Its title is the lone text line straight above
 * its header, if there is one. Between its end and the detail header only blank rows and lone text
 * lines may stand: anything else, like a missing or repeated Klaster header, fails the tab.
 */
export function readBlokB(grid: SheetGrid): Read {
  const { headerIndex, ...detail } = readDetail(grid, "B");
  const at = onlyHeader(grid, KLASTER_HEADER, "kepala tabel Klaster");
  if (at > headerIndex) fail(`Baris ${at + 1}: tabel Klaster harus di atas kepala tabel rincian.`);
  const columns = headerColumns(grid.rows[at]!, at + 1, KLASTER_HEADER);

  const rows: KlasterRow[] = [];
  let ended = false;
  for (let index = at + 1; index < headerIndex; index++) {
    const cells = cellsUnder(grid.rows[index], columns);
    if (cells === null) continue;
    if (isTitleLine(lineOf(grid.rows[index]))) {
      ended = true;
    } else if (ended) {
      fail(
        `Baris ${index + 1}: baris di antara tabel Klaster dan kepala tabel rincian harus judul bagian saja.`,
      );
    } else {
      rows.push({ sheetRow: index + 1, cells });
    }
  }
  const above = lineOf(grid.rows[at - 1]);
  const title = isTitleLine(above) ? above : null;

  return {
    tab: { ...detail.tab, klaster: { title, rows } },
    rowCount: rows.length + detail.rowCount,
  };
}

/**
 * The detail table under the one detail header: the Blok header row, then every row classified, and
 * the header's own row (zero-based).
 *
 * **For a Kelompok tab** — `kelompokBlok` its letter, Blok B or D — three more kinds of row, on top of
 * the generic ones:
 *
 * - **a Kelompok row** — `Kode` `K<n>-G<nn>`. The rows after it are its own until the next Kelompok,
 *   a total row, or a Budget Line coded for the Blok itself;
 * - **a Luring sub-row** — no `Kode`, an Uraian starting `Luring `. It belongs to the Budget Line
 *   above it, and fails the tab where there is none;
 * - inside a Kelompok, **an Expenditure** belongs to the Budget Line above it, whatever its `Kode`:
 *   it may extend the line's, repeat it, or carry a sibling's number. One with no line above it in
 *   its Kelompok fails the tab.
 *
 * **A Kelompok ends at a total row**, or **at a Budget Line coded for the Blok itself**: `<letter>.<name>` for the tab's own
 * letter, `<name>` not a Kelompok's `G<n>` — Blok D's `D.Expo`, after its last Kelompok. Such a
 * line sits directly under the Blok, and the rows after it follow the generic rules until the next
 * Kelompok. Every other Budget Line inside a Kelompok — `1.2`, `AB.1`, `D.G1.2`, or one with no
 * `Kode` — is that Kelompok's, even where its code names another Kelompok's lines.
 */
function readDetail(
  grid: SheetGrid,
  kelompokBlok: "B" | "D" | null,
): Read & { headerIndex: number } {
  const headerIndex = onlyHeader(grid, HEADER, "kepala tabel");
  const columns = headerColumns(grid.rows[headerIndex]!, headerIndex + 1, HEADER);
  const repeated = repeatedCells(grid, headerIndex + 1, columns);

  /** A Budget Line coded for the Blok itself, which ends a Kelompok. */
  const ownLine = kelompokBlok && new RegExp(`^${kelompokBlok}\\.(?!G\\d+(\\.|$))`);
  let header: BlokRow | null = null;
  const entries: BlokEntry[] = [];
  /** The Kelompok the rows belong to, or `null` outside any. */
  let kelompok: Kelompok | null = null;
  /** The latest Budget Line: an Expenditure whose `Kode` is its own or extends it belongs to it. */
  let line: BudgetLine | null = null;
  /** That line's `Kode` as its own row has it, not as a merge repeats it. */
  let lineKode = "";
  /** Whether the latest Expenditure fell directly under the Blok, taking blank-`Kode` ones after it. */
  let loose = false;
  let rowCount = 0;

  /** Put `row` on the Budget Line above it, or fail the tab where there is none. */
  const hold = (kind: HeldRow["kind"], row: BlokRow, what: string) =>
    line === null
      ? fail(`Baris ${row.sheetRow}: ${what} tanpa Budget Line di atasnya.`)
      : line.rows.push({ kind, row });

  for (let index = headerIndex + 1; index < grid.rows.length; index++) {
    const cells = cellsUnder(grid.rows[index], columns);
    if (cells === null) continue;
    // `cells` are the sheet's own, which classify the row; `row` has the merged values repeated on it.
    const row: BlokRow = { sheetRow: index + 1, cells: { ...cells, ...repeated.get(index + 1) } };
    rowCount++;

    const kode = kodeOf(cells.Kode);
    if (header === null) {
      if (!kode.startsWith("Blok ")) {
        fail(
          `Baris ${row.sheetRow}: baris pertama di bawah kepala tabel harus baris Blok — Kode diawali "Blok ", bukan "${kode}".`,
        );
      }
      header = row;
      continue;
    }

    const uraian = textOf(cells.Uraian);
    const hasFigures = LINE_FIGURES.some((column) => cells[column] !== null);

    if (ownLine && KELOMPOK_KODE.test(kode)) {
      kelompok = { row, lines: [] };
      line = null;
      loose = false;
      entries.push({ kind: "kelompok", kelompok });
    } else if (ownLine && kode === "" && uraian.startsWith("Luring ")) {
      hold("luring", row, "baris Luring");
    } else if (kode === "" && isModa(cells)) {
      hold("moda", row, "baris subtotal transport");
    } else if (kode === "" && uraian.startsWith("TOTAL") && hasFigures) {
      kelompok = null;
      line = null;
      loose = false;
      entries.push({ kind: "total", row });
    } else if (hasFigures) {
      line = { row, rows: [] };
      lineKode = kode;
      loose = false;
      if (kelompok !== null && !ownLine!.test(kode)) {
        kelompok.lines.push(line);
      } else {
        kelompok = null;
        entries.push({ kind: "line", line });
      }
    } else if (cells.Nilai !== null && kelompok !== null) {
      hold("expenditure", row, "pengeluaran di bawah Kelompok");
    } else if (cells.Nilai !== null) {
      if (line !== null && !(loose && kode === "") && belongsTo(kode, lineKode)) {
        line.rows.push({ kind: "expenditure", row });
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
  const headings = headingsOf(grid.rows[headerIndex]!, columns);
  return { tab: { headings, header: header!, entries, klaster: null }, rowCount, headerIndex };
}
