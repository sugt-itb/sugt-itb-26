import type { BlokRow, BlokTab } from "-/lib/keuangan/blok";
import { KEUANGAN_SHEET_ERROR, type SheetCell } from "-/lib/keuangan/sheet";
import { type LpjWorkbook, readLpjWorkbook } from "-/lib/keuangan/workbook";
import { describe, expect, it } from "vitest";

import { blokHeader, blokRows, blokSheet, lpjWorkbook } from "./support/lpj";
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
        entry.kind === "line"
          ? { line: entry.line.row.sheetRow, expenditures: sheetRows(entry.line.expenditures) }
          : { loose: entry.row.sheetRow },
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
