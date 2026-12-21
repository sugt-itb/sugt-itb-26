import type { BlokEntry, BlokRow, BlokTab, BudgetLine } from "-/lib/keuangan/blok";
import { KEUANGAN_SHEET_ERROR, type SheetCell } from "-/lib/keuangan/sheet";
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

const sheetRows = (rows: BlokRow[]) => rows.map((row) => row.sheetRow);

describe("the Blok tabs", () => {
  it("reads Blok A, C, E and F under either spelling of the Sifat and bukti headers", async () => {
    const read = await workbook();

    for (const slug of ["blok-a", "blok-c", "blok-e", "blok-f"] as const) {
      const tab = read[slug];
      if (!tab.ok) throw new Error(`${slug} failed: ${tab.detail}`);
      expect(tab.rowCount).toBe(10);
      const line = tab.tab.entries[0];
      expect(line?.kind === "line" && line.line.expenditures[0]!.cells.Sifat).toEqual(text("Riil"));
    }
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

  it("takes the Blok header row's figures and Status as the summary, odd text as written", async () => {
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

    expect(
      tab.entries.map((entry) =>
        entry.kind === "expenditure"
          ? { loose: entry.row.sheetRow }
          : entry.kind === "line"
            ? { line: entry.line.row.sheetRow, expenditures: sheetRows(entry.line.expenditures) }
            : { kelompok: entry.kelompok.row.sheetRow },
      ),
    ).toEqual([
      // A blank Kode (7), a repeated Kode (8) and an extending Kode (9) all belong to C.1.
      { line: 6, expenditures: [7, 8, 9] },
      { line: 10, expenditures: [] },
      { line: 11, expenditures: [] },
      // C.13 sits directly under the Blok, and the blank-Kode row after it with it.
      { loose: 13 },
      { loose: 14 },
      { line: 15, expenditures: [] },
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
    const [first] = (await blokC()).entries;
    if (first?.kind !== "line") throw new Error("Expected C.1 first");
    const [a, b] = first.line.expenditures;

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

    expect(first?.kind === "line" && sheetRows(first.line.expenditures)).toEqual([7, 8, 9]);
  });

  it("still attaches an Expenditure naming the last Budget Line's Kode after a run under the Blok", async () => {
    const rows = blokRows("C", "link");
    // Row 14 follows the loose C.13; with C.3's own Kode it belongs to C.3 (row 11) after all.
    rows[13]![0] = "C.3.1";

    const entries = (await blokC(rows)).entries;

    expect(entries[2]?.kind === "line" && sheetRows(entries[2].line.expenditures)).toEqual([14]);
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

/** A line as its rows: the line's own, its Luring sub-rows, its Expenditures. */
const lineShape = ({ row, luring, expenditures }: BudgetLine) => ({
  line: row.sheetRow,
  ...(luring.length > 0 && { luring: sheetRows(luring) }),
  ...(expenditures.length > 0 && { expenditures: sheetRows(expenditures) }),
});

/** A tab's entries as their rows, three levels deep. */
const shape = (entries: BlokEntry[]) =>
  entries.map((entry) =>
    entry.kind === "kelompok"
      ? { kelompok: entry.kelompok.row.sheetRow, lines: entry.kelompok.lines.map(lineShape) }
      : entry.kind === "line"
        ? lineShape(entry.line)
        : { loose: entry.row.sheetRow },
  );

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
          { line: 13, luring: [14, 15], expenditures: [16, 17] },
          // Out of order (19, 20), and a sibling's number (21): all the line's above them.
          { line: 18, expenditures: [19, 20, 21] },
        ],
      },
      { kelompok: 22, lines: [{ line: 23, expenditures: [24] }] },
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
        lines: [{ line: 4, expenditures: [5] }, { line: 6 }, { line: 7 }],
      },
      // A line reusing another Kelompok's code is still its own Kelompok's.
      { kelompok: 8, lines: [{ line: 9, expenditures: [10] }] },
      // D.Expo is the Blok's own, not the last Kelompok's, and takes its Expenditures.
      { line: 12, expenditures: [13, 14] },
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
