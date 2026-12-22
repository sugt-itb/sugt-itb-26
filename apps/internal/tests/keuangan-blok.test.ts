import type { BlokEntry, BlokRow, BlokTab, BudgetLine } from "-/lib/keuangan/blok";
import { KEUANGAN_SHEET_ERROR, type SheetCell } from "-/lib/keuangan/sheet";
import type { BlokSlug } from "-/lib/keuangan/tabs";
import { type LpjWorkbook, readLpjWorkbook } from "-/lib/keuangan/workbook";
import { describe, expect, it } from "vitest";

import {
  blokBRows,
  blokBSheet,
  blokDRows,
  blokDSheet,
  blokHeader,
  blokRows,
  blokSheet,
  detailRow,
  lpjWorkbook,
} from "./support/lpj";
import type { XlsxCell } from "./support/xlsx";

/**
 * **The Blok tab reader** (#601): a Blok's header row, its Budget Lines and their Expenditures, read
 * from `.xlsx` files built in the test. Blok A and E spell two headers one way, Blok C and F the
 * other. Made-up data only: the repo is public.
 */

const text = (value: string, link: string | null = null): SheetCell => ({
  kind: "text",
  text: value,
  link,
});
const number = (value: number): SheetCell => ({ kind: "number", value, link: null });

async function workbook(blok: Parameters<typeof lpjWorkbook>[1] = {}): Promise<LpjWorkbook> {
  const result = await readLpjWorkbook(lpjWorkbook(undefined, blok));
  if (!result.ok) throw new Error(`The workbook failed: ${result.detail}`);
  return result.workbook;
}

async function blokC(rows: (XlsxCell[] | null)[] = blokRows("C", "link")): Promise<BlokTab> {
  const result = (await workbook({ C: blokSheet("C", "link", rows) }))["blok-c"];
  if (!result.ok) throw new Error(`Blok C failed: ${result.detail}`);
  return result.tab;
}

/** A line's Expenditures, by sheet row. */
const expenditures = (line: BudgetLine) =>
  line.rows.flatMap(({ kind, row }) => (kind === "expenditure" ? [row] : []));

/** The Budget Line at `index` of the tab's entries, failing the test when that is another kind. */
function lineAt(tab: BlokTab, index: number): BudgetLine {
  const entry = tab.entries[index];
  if (entry?.kind !== "line") throw new Error(`Entry ${index} is no Budget Line`);
  return entry.line;
}

const sheetRows = (rows: BlokRow[]) => rows.map((row) => row.sheetRow);

/** A line as its rows: its own, then what it holds, each by kind and sheet row, in order. */
const lineShape = ({ row, rows }: BudgetLine) => ({
  line: row.sheetRow,
  ...(rows.length > 0 && { rows: rows.map((held) => `${held.kind} ${held.row.sheetRow}`) }),
});

/** A tab's entries as their rows, three levels deep. */
const shape = (entries: BlokEntry[]) =>
  entries.map((entry) => {
    if (entry.kind === "kelompok") {
      return { kelompok: entry.kelompok.row.sheetRow, lines: entry.kelompok.lines.map(lineShape) };
    }
    if (entry.kind === "line") return lineShape(entry.line);
    return entry.kind === "total" ? { total: entry.row.sheetRow } : { loose: entry.row.sheetRow };
  });

describe("the Blok tabs", () => {
  it("reads Blok A, C, E and F under either spelling of the Sifat and bukti headers", async () => {
    const read = await workbook();

    for (const slug of ["blok-a", "blok-c", "blok-e", "blok-f"] as const) {
      const tab = read[slug];
      if (!tab.ok) throw new Error(`${slug} failed: ${tab.detail}`);
      expect(tab.rowCount).toBe(10);
      expect(expenditures(lineAt(tab.tab, 0))[0]!.cells.Sifat).toEqual(text("Riil"));
    }
  });

  it("gives each tab's headings as its header row spells and orders them", async () => {
    const read = await workbook();
    const headings = (slug: BlokSlug) => {
      const tab = read[slug];
      if (!tab.ok) throw new Error(`${slug} failed: ${tab.detail}`);
      return tab.tab.headings.map(({ text }) => text);
    };

    const rest = ["Nilai transaksi", "Pagu RAB", "Realisasi", "Sisa", "Status"];
    for (const slug of ["blok-a", "blok-e"] as const) {
      expect(headings(slug)).toEqual([
        "Kode",
        "Uraian",
        "Tanggal",
        "Sifat",
        ...rest,
        "Nama file bukti",
        "Keterangan",
      ]);
    }
    for (const slug of ["blok-b", "blok-c", "blok-d", "blok-f"] as const) {
      expect(headings(slug)).toEqual([
        "Kode",
        "Uraian",
        "Tanggal",
        "Link Bukti",
        ...rest,
        "Link / nama file bukti",
        "Keterangan",
      ]);
    }
  });

  it("keeps the headings in the sheet's order when a workbook moves a column", async () => {
    // Keterangan first, and an unlabelled column between Kode and Uraian.
    const rows = blokRows("C", "link").map(
      (row) => row && [row[10] ?? null, row[0] ?? null, null, ...row.slice(1, 10)],
    );

    const tab = await blokC(rows);

    expect(tab.headings.map(({ column }) => column).slice(0, 4)).toEqual([
      "Keterangan",
      "Kode",
      "Uraian",
      "Tanggal",
    ]);
    expect(lineAt(tab, 0).row.cells.Keterangan).toEqual(text("Ket satu"));
  });

  it("fails only its own tab on a header spelled any other way", async () => {
    const rows = blokRows("C", "link");
    rows[3] = blokHeader("link").map((cell) => (cell === "Link Bukti" ? "Jenis" : cell));

    const read = await workbook({ C: blokSheet("C", "link", rows) });

    expect(read["blok-c"]).toEqual({
      ok: false,
      error: KEUANGAN_SHEET_ERROR,
      detail: 'Baris 4: kolom "Sifat" atau "Link Bukti" tidak ada di kepala tabel.',
    });
    expect(read["blok-a"].ok && read["blok-e"].ok && read["blok-f"].ok && read.rekap.ok).toBe(true);
  });

  it("fails a tab whose header is written twice, or is missing", async () => {
    const twice = blokRows("C", "link");
    twice.push(blokHeader("link"));
    const none = blokRows("A", "sifat");
    none[3] = null;

    const read = await workbook({
      A: blokSheet("A", "sifat", none),
      C: blokSheet("C", "link", twice),
    });

    expect(read["blok-c"]).toMatchObject({
      ok: false,
      detail: "Kepala tabel muncul 2 kali, di baris 4, 16; seharusnya sekali.",
    });
    expect(read["blok-a"]).toMatchObject({
      ok: false,
      detail: expect.stringMatching(/^Tidak ada kepala tabel/),
    });
  });

  it("fails a tab that is missing, and only that tab", async () => {
    const read = await workbook({ F: null });

    expect(read["blok-f"]).toMatchObject({ ok: false, detail: 'Tab "Blok F" tidak ditemukan.' });
    expect(read["blok-a"].ok).toBe(true);
  });

  it("reads the Blok header row's figures and Status, odd text as written", async () => {
    const tab = await blokC();

    expect(tab.header.sheetRow).toBe(5);
    expect(tab.header.cells).toMatchObject({
      Kode: text("Blok C"),
      Uraian: text("Blok Lain Contoh"),
      "Pagu RAB": number(5_000_000),
      Realisasi: number(3_000_000),
      Sisa: number(2_000_000),
      Status: text("OK"),
    });
  });

  it("classifies each row: Budget Lines, and Expenditures attached by Kode", async () => {
    const tab = await blokC();

    expect(shape(tab.entries)).toEqual([
      // A blank Kode (7), a repeated Kode (8) and an extending Kode (9) all belong to C.1.
      { line: 6, rows: ["expenditure 7", "expenditure 8", "expenditure 9"] },
      { line: 10 },
      { line: 11 },
      // C.13 sits directly under the Blok, and the blank-Kode row after it with it.
      { loose: 13 },
      { loose: 14 },
      { line: 15 },
    ]);
  });

  it("keeps a Budget Line's own Nilai, text in a money cell, and only a Pagu and a Keterangan", async () => {
    const [, second, third] = (await blokC()).entries;

    expect(second?.kind === "line" && second.line.row.cells).toMatchObject({
      Nilai: number(75_000),
      Realisasi: text("#REF!"),
      Sisa: number(-100_000),
      Status: text("⚠ Melebihi pagu"),
    });
    expect(third?.kind === "line" && third.line.row.cells).toMatchObject({
      "Pagu RAB": number(500_000),
      Realisasi: null,
      Keterangan: text("Hanya pagu"),
    });
  });

  it("reads a bukti cell's hyperlink, a bukti with none as plain text, and dates as written", async () => {
    const [a, b] = expenditures(lineAt(await blokC(), 0));

    expect(a!.cells.Bukti).toEqual(
      text("bukti-1a", "https://drive.google.com/file/d/made-up-C-bukti-1a/view"),
    );
    expect(a!.cells.Tanggal).toEqual({ kind: "date", day: "2026-10-12", link: null });
    expect(b!.cells.Bukti).toEqual(text("bukti-1b.pdf"));
    expect(b!.cells.Tanggal).toEqual(text("12-13 Okt 2026"));
  });

  it("attaches an Expenditure that names a Budget Line's Kode as a number", async () => {
    const rows = blokRows("C", "link");
    rows[5]![0] = 1.1;
    rows[7]![0] = 1.1;
    rows[8]![0] = "1.1.2";

    const [first] = (await blokC(rows)).entries;

    expect(first?.kind === "line" && sheetRows(expenditures(first.line))).toEqual([7, 8, 9]);
  });

  it("still attaches an Expenditure naming the last Budget Line's Kode after a run under the Blok", async () => {
    const rows = blokRows("C", "link");
    // Row 14 follows the loose C.13; with C.3's own Kode it belongs to C.3 (row 11) after all.
    rows[13]![0] = "C.3.1";

    const entries = (await blokC(rows)).entries;

    expect(entries[2]?.kind === "line" && sheetRows(expenditures(entries[2].line))).toEqual([14]);
    expect(entries.filter((entry) => entry.kind === "expenditure")).toHaveLength(1);
  });

  it("finds a header whose cells carry extra spaces or a line break", async () => {
    const rows = blokRows("C", "link");
    rows[3] = blokHeader("link").map((cell) =>
      cell === "Link / nama file bukti" ? " Link /\nnama  file bukti " : cell,
    );

    expect((await blokC(rows)).header.sheetRow).toBe(5);
  });

  it.each([
    [
      "a row that is neither a Budget Line nor an Expenditure",
      (rows: (XlsxCell[] | null)[]) => {
        rows[10] = [
          "C.3",
          "Judul tanpa angka",
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          "Ket",
        ];
      },
      "Baris 11: baris ini bukan Budget Line (tanpa Pagu RAB, Realisasi, Sisa atau Status) dan bukan pengeluaran (tanpa Nilai transaksi).",
    ],
    [
      "a first row that is not the Blok header row",
      (rows: (XlsxCell[] | null)[]) => {
        rows[4] = null;
      },
      'Baris 6: baris pertama di bawah kepala tabel harus baris Blok — Kode diawali "Blok ", bukan "C.1".',
    ],
  ])("fails the tab, and only it, on %s", async (_, change, detail) => {
    const rows = blokRows("C", "link");
    change(rows);

    const read = await workbook({ C: blokSheet("C", "link", rows) });

    expect(read["blok-c"]).toEqual({ ok: false, error: KEUANGAN_SHEET_ERROR, detail });
    expect(read["blok-a"].ok).toBe(true);
  });
});

async function tabOf(slug: "blok-b" | "blok-d", blok: Parameters<typeof lpjWorkbook>[1] = {}) {
  const result = (await workbook(blok))[slug];
  if (!result.ok) throw new Error(`${slug} failed: ${result.detail}`);
  return result;
}

describe("Blok B", () => {
  it("reads its Klaster table as written, with its title, above the detail rows", async () => {
    const { tab, rowCount } = await tabOf("blok-b");

    expect(tab.klaster?.title).toEqual([text("A. REKAP PER KLASTER")]);
    expect(tab.klaster?.rows.map((row) => row.sheetRow)).toEqual([5, 6, 7]);
    expect(tab.klaster?.rows[1]!.cells).toMatchObject({
      Klaster: text("K2"),
      Wilayah: text("Wilayah Contoh Selatan"),
      Sisa: number(-50_000),
      Serapan: number(1.056),
      "Kelompok ⚠": number(1),
    });
    expect(tab.klaster?.rows[2]!.cells.Klaster).toEqual(text("TOTAL"));
    expect(tab.header.sheetRow).toBe(11);
    // Three Klaster rows, and the fourteen detail rows from the Blok row down.
    expect(rowCount).toBe(17);
  });

  it("puts Budget Lines under their Kelompok, Luring sub-rows and Expenditures under their line", async () => {
    const { tab } = await tabOf("blok-b");

    expect(shape(tab.entries)).toEqual([
      {
        kelompok: 12,
        lines: [
          // A repeated Kode (16) and an extending one (17).
          { line: 13, rows: ["luring 14", "luring 15", "expenditure 16", "expenditure 17"] },
          // Out of order (19, 20), and a sibling's number (21): all the line's above them.
          { line: 18, rows: ["expenditure 19", "expenditure 20", "expenditure 21"] },
        ],
      },
      { kelompok: 22, lines: [{ line: 23, rows: ["expenditure 24"] }] },
    ]);
  });

  it("keeps a Kelompok row's Uraian whole, its name and its Schools", async () => {
    const [first] = (await tabOf("blok-b")).tab.entries;

    expect(first?.kind === "kelompok" && first.kelompok.row.cells.Uraian).toEqual(
      text("Kelompok Contoh Satu\nSMA Contoh Satu, SMA Contoh Dua"),
    );
  });

  it("fails alone when its Klaster header is missing", async () => {
    const rows = blokBRows();
    rows[3] = null;

    const read = await workbook({ B: blokBSheet(rows) });

    expect(read["blok-b"]).toMatchObject({
      ok: false,
      detail: expect.stringMatching(/^Tidak ada kepala tabel Klaster \(Klaster \| Wilayah/),
    });
    expect(read["blok-d"].ok && read["blok-a"].ok).toBe(true);
  });

  it("keeps the rows after a blank row in the Klaster table, and ends it at a section title", async () => {
    const rows = blokBRows();
    rows.splice(6, 0, null); // a blank row before TOTAL
    rows.splice(8, 1); // and none between TOTAL and the section title

    const { tab } = await tabOf("blok-b", { B: blokBSheet(rows) });

    expect(tab.klaster?.rows.map((row) => row.sheetRow)).toEqual([5, 6, 8]);
    expect(tab.klaster?.rows.at(-1)!.cells.Klaster).toEqual(text("TOTAL"));
  });

  it.each([
    [
      "a row between the Klaster table's section title and the detail header",
      (rows: (XlsxCell[] | null)[]) => {
        rows.splice(9, 0, ["K3", "Wilayah Lain", 1, 1, 100_000]);
      },
      "Baris 10: baris di antara tabel Klaster dan kepala tabel rincian harus judul bagian saja.",
    ],
    [
      "a Klaster header below the detail header",
      (rows: (XlsxCell[] | null)[]) => {
        const [header] = rows.splice(3, 1);
        rows.push(header!);
      },
      "Baris 24: tabel Klaster harus di atas kepala tabel rincian.",
    ],
    [
      "a Luring sub-row with no Budget Line above it",
      (rows: (XlsxCell[] | null)[]) => {
        rows.splice(12, 0, detailRow({ Uraian: "Luring 1 — Oktober 2026", Status: "OK" }));
      },
      "Baris 13: baris Luring tanpa Budget Line di atasnya.",
    ],
    [
      "an Expenditure under a Kelompok with no Budget Line above it",
      (rows: (XlsxCell[] | null)[]) => {
        rows.splice(12, 0, detailRow({ Kode: "1.0", Uraian: "Tanpa line", Nilai: 1_000 }));
      },
      "Baris 13: pengeluaran di bawah Kelompok tanpa Budget Line di atasnya.",
    ],
  ])("fails alone on %s", async (_, change, detail) => {
    const rows = blokBRows();
    change(rows);

    const read = await workbook({ B: blokBSheet(rows) });

    expect(read["blok-b"]).toEqual({ ok: false, error: KEUANGAN_SHEET_ERROR, detail });
    expect(read["blok-d"].ok).toBe(true);
  });
});

describe("Blok D", () => {
  it("reads Kelompoks with coded and uncoded lines, and its event line directly under the Blok", async () => {
    const { tab, rowCount } = await tabOf("blok-d");

    expect(tab.klaster).toBeNull();
    expect(tab.header.cells.Kode).toEqual(text("Blok D"));
    expect(shape(tab.entries)).toEqual([
      {
        kelompok: 3,
        lines: [{ line: 4, rows: ["expenditure 5"] }, { line: 6 }, { line: 7 }],
      },
      // A line reusing another Kelompok's code is still its own Kelompok's.
      { kelompok: 8, lines: [{ line: 9, rows: ["expenditure 10"] }] },
      // D.Expo is the Blok's own, not the last Kelompok's, and takes its Expenditures.
      { line: 12, rows: ["expenditure 13", "expenditure 14"] },
    ]);
    expect(rowCount).toBe(12);
  });

  it("ends a Kelompok at a line coded for Blok D itself, whatever the Blok row's Kode says", async () => {
    const rows = blokDRows();
    rows[1]![0] = "Blok D (lihat Blok B)";

    const { tab } = await tabOf("blok-d", { D: blokDSheet(rows) });

    expect(tab.entries.at(-1)).toMatchObject({ kind: "line", line: { row: { sheetRow: 12 } } });
  });

  it("keeps an uncoded line's figures, a Status-only line, and a Kelompok's label as written", async () => {
    const [first, second] = (await tabOf("blok-d")).tab.entries;
    if (first?.kind !== "kelompok" || second?.kind !== "kelompok")
      throw new Error("Kelompoks first");
    const [, uncoded, statusOnly] = first.kelompok.lines;

    expect(uncoded!.row.cells).toMatchObject({ Kode: null, "Pagu RAB": number(400_000) });
    expect(statusOnly!.row.cells).toMatchObject({
      "Pagu RAB": null,
      Status: text("Belum ada realisasi"),
      Keterangan: text("Menunggu jadwal"),
    });
    expect(second.kelompok.row.cells.Uraian).toEqual(text("Kelompok Contoh Sembilan"));
  });

  it("fails alone on a row that is neither a Budget Line nor an Expenditure", async () => {
    const rows = blokDRows();
    rows[5] = detailRow({ Uraian: "Judul tanpa angka" });

    const read = await workbook({ D: blokDSheet(rows) });

    expect(read["blok-d"]).toMatchObject({
      ok: false,
      detail: expect.stringMatching(/^Baris 6: baris ini bukan Budget Line/),
    });
    expect(read["blok-b"].ok && read["blok-a"].ok).toBe(true);
  });
});

/** Blok B with its first line (`1.1`, row 13) laid out as Finance interleaves it, and a grand total. */
function interleavedBlokB(): (XlsxCell[] | null)[] {
  const rows = blokBRows();
  rows.splice(
    12,
    5,
    detailRow({ Kode: "1.1", Uraian: "Transport Contoh", "Pagu RAB": 300_000, Status: "OK" }), // 13
    detailRow({ Uraian: "Luring 1 — Oktober 2026", "Pagu RAB": 150_000, Realisasi: 100_000 }), // 14
    detailRow({ Uraian: "   · Kereta Contoh", Realisasi: 60_000 }), // 15
    detailRow({ Realisasi: 40_000 }), // 16, a subtotal Finance left unlabelled
    detailRow({ Kode: "1.1.1", Uraian: "Tiket Pertama", Nilai: 60_000 }), // 17
    detailRow({ Uraian: "Tiket Kedua", Nilai: 40_000 }), // 18
    detailRow({ Uraian: "Luring 2 — November 2026", "Pagu RAB": 150_000, Realisasi: 20_000 }), // 19
    detailRow({ Kode: "1.1.2", Uraian: "Tiket Ketiga", Nilai: 20_000 }), // 20
  );
  // The remaining rows of `blokBRows` are 21–27; the grand total follows as row 28.
  rows.push(
    detailRow({ Uraian: "  TOTAL KESELURUHAN", "Pagu RAB": 1_500_000, Realisasi: 1_200_000 }),
  );
  return rows;
}

describe("transport subtotals and the grand total", () => {
  it("keeps a line's Luring rows, transport subtotals and Expenditures on it, in sheet order", async () => {
    const { tab, rowCount } = await tabOf("blok-b", { B: blokBSheet(interleavedBlokB()) });

    expect(shape(tab.entries)).toEqual([
      {
        kelompok: 12,
        lines: [
          {
            line: 13,
            rows: [
              "luring 14",
              "moda 15",
              "moda 16",
              "expenditure 17",
              "expenditure 18",
              "luring 19",
              "expenditure 20",
            ],
          },
          { line: 21, rows: ["expenditure 22", "expenditure 23", "expenditure 24"] },
        ],
      },
      { kelompok: 25, lines: [{ line: 26, rows: ["expenditure 27"] }] },
      // The grand total is the Blok's, not the last Kelompok's.
      { total: 28 },
    ]);
    // Three Klaster rows and rows 11 to 28, each counted once.
    expect(rowCount).toBe(21);
  });

  it("keeps a subtotal's own text and figure as written", async () => {
    const { tab } = await tabOf("blok-b", { B: blokBSheet(interleavedBlokB()) });
    const [first] = tab.entries;

    expect(first?.kind === "kelompok" && first.kelompok.lines[0]!.rows[1]!.row.cells).toMatchObject(
      {
        Uraian: text("   · Kereta Contoh"),
        Realisasi: number(60_000),
      },
    );
  });

  // `blokBRows` ends at row 24, so the row above the subtotal is 25 and the subtotal 26.
  it.each([
    [
      "straight under a Kelompok",
      detailRow({ Kode: "K3-G09", Uraian: "Kelompok Contoh", Status: "OK" }),
    ],
    ["straight after the grand total", detailRow({ Uraian: "TOTAL", Realisasi: 1 })],
  ])("fails alone on a transport subtotal %s", async (_, above) => {
    const read = await workbook({
      B: blokBSheet([...blokBRows(), above, detailRow({ Uraian: "· Bus Contoh", Realisasi: 5 })]),
    });

    expect(read["blok-b"]).toEqual({
      ok: false,
      error: KEUANGAN_SHEET_ERROR,
      detail: "Baris 26: baris subtotal transport tanpa Budget Line di atasnya.",
    });
    expect(read["blok-d"].ok && read["blok-a"].ok).toBe(true);
  });

  it("fails on a Luring row straight after the grand total", async () => {
    const read = await workbook({
      B: blokBSheet([
        ...interleavedBlokB(),
        detailRow({ Uraian: "Luring 3 — Desember 2026", Status: "OK" }),
      ]),
    });

    expect(read["blok-b"]).toMatchObject({
      ok: false,
      detail: "Baris 29: baris Luring tanpa Budget Line di atasnya.",
    });
  });

  it("puts an Expenditure straight after the grand total directly under the Blok", async () => {
    const { tab } = await tabOf("blok-b", {
      B: blokBSheet([...interleavedBlokB(), detailRow({ Uraian: "Susulan", Nilai: 1_000 })]),
    });

    expect(shape(tab.entries).slice(-2)).toEqual([{ total: 28 }, { loose: 29 }]);
  });

  it.each<[string, Parameters<typeof detailRow>[0]]>([
    ["an ordinary Uraian", { Uraian: "Transport Lokal Contoh", Realisasi: 5 }],
    ["a Kode", { Kode: "D.G1.2", Uraian: "· Bus Contoh", Realisasi: 5 }],
    ["a Pagu RAB", { Uraian: "· Bus Contoh", "Pagu RAB": 9, Realisasi: 5 }],
    ["a Sisa", { Uraian: "· Bus Contoh", Realisasi: 5, Sisa: 4 }],
    ["a Status", { Uraian: "· Bus Contoh", Realisasi: 5, Status: "OK" }],
    ["a Nilai transaksi", { Uraian: "· Bus Contoh", Nilai: 5, Realisasi: 5 }],
  ])("reads a row with a Realisasi and %s as a Budget Line", async (_, cells) => {
    const rows = blokDRows();
    rows[5] = detailRow(cells);

    const { tab } = await tabOf("blok-d", { D: blokDSheet(rows) });

    expect(shape(tab.entries)[0]).toEqual({
      kelompok: 3,
      lines: [{ line: 4, rows: ["expenditure 5"] }, { line: 6 }, { line: 7 }],
    });
  });

  it("reads a TOTAL row with a Kode as a Budget Line, and one with no figures as an Expenditure", async () => {
    const rows = blokRows("C", "link");
    rows[10] = detailRow({ Kode: "C.3", Uraian: "TOTAL Contoh", "Pagu RAB": 5 });
    rows[11] = detailRow({ Uraian: "TOTAL Tiket Contoh", Nilai: 5 });

    expect(shape((await blokC(rows)).entries)[2]).toEqual({ line: 11, rows: ["expenditure 12"] });
  });

  it("reads both kinds of row on a tab with no Kelompok level", async () => {
    const rows = blokRows("C", "link");
    rows[11] = detailRow({ Uraian: "· Bus Contoh", Realisasi: 5 });
    // After C.13 (13), directly under the Blok: the subtotal is still C.3's, the line above it.
    rows[13] = detailRow({ Uraian: "· Kereta Contoh", Realisasi: 5 });
    rows.push(detailRow({ Uraian: "TOTAL Contoh", Realisasi: 10 }));

    expect(shape((await blokC(rows)).entries).slice(2)).toEqual([
      { line: 11, rows: ["moda 12", "moda 14"] },
      { loose: 13 },
      { line: 15 },
      { total: 16 },
    ]);
  });
});

describe("merged cells", () => {
  /** Blok C, read from {@link blokRows} with `change` made to its rows and `merges` over them. */
  async function merged(
    merges: string[],
    change: (rows: (XlsxCell[] | null)[]) => void = () => {},
  ) {
    const rows = blokRows("C", "link");
    change(rows);
    const result = (await workbook({ C: { ...blokSheet("C", "link", rows), merges } }))["blok-c"];
    if (!result.ok) throw new Error(`Blok C failed: ${result.detail}`);
    return result;
  }

  it("repeats a bukti merged over several Expenditures on each of them, link and all", async () => {
    const { tab } = await merged(["J7:J9"], (rows) => {
      rows[7]![9] = null;
    });
    const first = lineAt(tab, 0);

    const bukti = text("bukti-1a", "https://drive.google.com/file/d/made-up-C-bukti-1a/view");
    expect(expenditures(first).map((row) => row.cells.Bukti)).toEqual([bukti, bukti, bukti]);
  });

  it("repeats a merged Kode and Uraian on the second row, which keeps its parent", async () => {
    const { tab } = await merged(["A9:A10", "B9:B10"], (rows) => {
      // Row 10 becomes the second payment of row 9's Expenditure.
      rows[9] = detailRow({ Nilai: 2_000 });
    });
    const first = lineAt(tab, 0);

    expect(lineShape(first).rows).toEqual([
      "expenditure 7",
      "expenditure 8",
      "expenditure 9",
      "expenditure 10",
    ]);
    expect(expenditures(first)[3]!.cells).toMatchObject({
      Kode: text("C.1.2"),
      Uraian: text("Pengeluaran 1c"),
      Nilai: number(2_000),
    });
  });

  it("repeats a merged Tanggal, Sifat and Keterangan too", async () => {
    const { tab } = await merged(["C7:C8", "D7:D8", "K7:K8"], (rows) => {
      rows[6]![10] = "Ket bersama";
      rows[7]![2] = null;
      rows[7]![3] = null;
    });
    const first = lineAt(tab, 0);

    expect(expenditures(first)[1]!.cells).toMatchObject({
      Tanggal: { kind: "date", day: "2026-10-12", link: null },
      Sifat: text("Riil"),
      Keterangan: text("Ket bersama"),
    });
  });

  it("leaves a merged figure or Status on its first row", async () => {
    const { tab } = await merged(["F10:F11", "G10:G11", "H10:H11", "I10:I11"], (rows) => {
      rows[10] = detailRow({ Kode: "C.2.1", Nilai: 1_000 });
    });

    expect(expenditures(lineAt(tab, 1))[0]!.cells).toMatchObject({
      "Pagu RAB": null,
      Realisasi: null,
      Sisa: null,
      Status: null,
    });
  });

  it("leaves a merged Nilai transaksi on its first row", async () => {
    // C.2 (10) has a Nilai of its own; C.3 (11) has only a Pagu RAB.
    const third = (await merged(["E10:E11"])).tab.entries[2];

    expect(third?.kind === "line" && third.line.row.cells.Nilai).toBeNull();
  });

  it("classifies and attaches rows on the sheet's own cells, not on repeated ones", async () => {
    const { tab, rowCount } = await merged(["A10:A12", "B10:B12"], (rows) => {
      // Row 11 is a line with no Kode of its own, and row 12 is blank but for the merge.
      rows[10] = detailRow({ "Pagu RAB": 500_000 });
      // Row 13 extends C.2, whose Kode row 11 only repeats.
      rows[12] = detailRow({ Kode: "C.2.1", Uraian: "Langsung", Nilai: 90_000 });
    });

    expect(shape(tab.entries).slice(1)).toEqual([
      { line: 10 },
      { line: 11 },
      { loose: 13 },
      { loose: 14 },
      { line: 15 },
    ]);
    const third = tab.entries[2];
    expect(third?.kind === "line" && third.line.row.cells.Kode).toEqual(text("C.2"));
    // The same ten rows as with no merge.
    expect(rowCount).toBe(10);
  });

  it("leaves a merge across columns alone, over one row or several", async () => {
    // A note line above the table, and a block whose first cell, C.1's Kode (8), has a value to repeat.
    const { tab } = await merged(["A2:K2", "A8:B9"], (rows) => {
      rows[8]![0] = null;
    });

    expect(expenditures(lineAt(tab, 0))[2]!.cells).toMatchObject({
      Kode: null,
      Uraian: text("Pengeluaran 1c"),
    });
    expect(tab.header.cells.Uraian).toEqual(text("Blok Lain Contoh"));
  });

  it("does not repeat a header cell merged down onto the Blok row", async () => {
    const { tab } = await merged(["C4:C5"]);

    expect(tab.header.cells.Tanggal).toBeNull();
  });
});
