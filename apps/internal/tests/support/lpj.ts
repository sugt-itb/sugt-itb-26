import { READ_BLOK_TABS, type ReadBlokSlug } from "-/lib/keuangan/tabs";

import { type XlsxCell, type XlsxSheet, xlsx } from "./xlsx";

/**
 * **A made-up LPJ workbook** (#600), laid out as Finance's is: a hidden reference tab, the Rekap tab
 * (`Rekap Blok A-B-E`) and the Blok tabs. Every name, figure and link is invented: the repo is public.
 */

export const REKAP_HEADER: XlsxCell[] = [
  "Blok",
  "Uraian",
  "Pagu RAB",
  "Realisasi",
  "Sisa",
  "Serapan",
  "Sumber",
];

/**
 * The Rekap tab's rows, from row 1: a title, a note, the as-of line, the first table (a row per Blok,
 * a Klaster row, an error value and a formula written as text in money cells, `TOTAL` and the
 * remainder row), then the titled Milestones table.
 */
export function rekapRows(): (XlsxCell[] | null)[] {
  return [
    ["Rekap Anggaran Contoh"],
    ["Catatan: semua angka di sini contoh."],
    ["Realisasi", { date: "2026-11-18" }],
    null,
    REKAP_HEADER,
    ["A", "Persiapan Contoh", 1_000_000, 250_000, 750_000, { percent: 0.25 }, "Dana Contoh"],
    ["B", "Pembelajaran Contoh", 2_000_000, 2_500_000.4, -500_000.4, { percent: 1.25 }, null],
    ["B · K1", "Klaster Contoh", 500_000, 100_000, null, null, null],
    ["E", "Evaluasi Contoh", 300_000, { error: "#REF!" }, "=C9-D9", null, null],
    ["TOTAL", null, 3_300_000, 2_850_000, 450_000, { percent: 0.8044 }, null],
    [null, "Sisa dana — catatan contoh", null, null, 450_000, null, null],
    null,
    ["Milestones 100%"],
    REKAP_HEADER,
    ["A", "Milestone Contoh", 1_000_000, 1_000_000, 0, { percent: 1 }, "Dana Contoh"],
  ];
}

export const rekapSheet = (rows = rekapRows()): XlsxSheet => ({ name: "Rekap Blok A-B-E", rows });

/** The letter of each Blok tab the app reads (`READ_BLOK_TABS`). */
export type BlokLetter = Uppercase<ReadBlokSlug extends `blok-${infer L}` ? L : never>;

/** How each read Blok tab spells its headers, as the workbook has them: A and E one way, C and F the other. */
const SPELLING: Record<BlokLetter, BlokSpelling> = { A: "sifat", C: "link", E: "sifat", F: "link" };

const LETTERS = READ_BLOK_TABS.map(
  (slug) => slug.slice("blok-".length).toUpperCase() as BlokLetter,
);

/**
 * The whole workbook: a hidden `Pagu RAB`, the Rekap tab as given, the Blok tabs (any replaced by
 * `blok`, or left out where `null`), and Blok B and D, which nothing reads yet.
 */
export function lpjWorkbook(
  rekap: XlsxSheet | null = rekapSheet(),
  blok: Partial<Record<BlokLetter, XlsxSheet | null>> = {},
): Uint8Array<ArrayBuffer> {
  return xlsx([
    { name: "Pagu RAB", hidden: true, rows: [["Pagu tersembunyi"]] },
    ...(rekap ? [rekap] : []),
    ...LETTERS.flatMap((letter) => {
      const sheet = letter in blok ? blok[letter] : blokSheet(letter, SPELLING[letter]);
      return sheet ? [sheet] : [];
    }),
    { name: "Blok B", rows: [["Blok B — belum dibaca"]] },
    { name: "Blok D", rows: [["Blok D — belum dibaca"]] },
  ]);
}

/** The Blok tabs' two spellings of the Sifat and evidence headers. */
export type BlokSpelling = "sifat" | "link";

/** A Blok tab's detail header row, the Sifat and evidence columns headed by `spelling`. */
export function blokHeader(spelling: BlokSpelling): XlsxCell[] {
  return [
    "Kode",
    "Uraian",
    "Tanggal",
    spelling === "sifat" ? "Sifat" : "Link Bukti",
    "Nilai transaksi",
    "Pagu RAB",
    "Realisasi",
    "Sisa",
    "Status",
    spelling === "sifat" ? "Nama file bukti" : "Link / nama file bukti",
    "Keterangan",
  ];
}

/**
 * A Blok tab's rows, from row 1, for Blok `letter`. After a title, a note and the header (row 4):
 *
 * - row 5, the Blok header row, its Uraian deliberately another Blok's name;
 * - row 6, Budget Line `X.1`, then three Expenditures under it — a blank Kode with a hyperlinked
 *   bukti and a date cell (7), a repeated Kode with a text date and a bukti with no link (8), and an
 *   extending Kode (9);
 * - row 10, Budget Line `X.2`, carrying a Nilai of its own, `#REF!` in Realisasi, a negative Sisa and
 *   a `⚠` Status;
 * - row 11, Budget Line `X.3`, with only a Pagu and a Keterangan;
 * - row 12 blank, then rows 13–14 directly under the Blok: `X.13`, and a blank-Kode row after it;
 * - row 15, Budget Line `X.4`, Status `Belum ada realisasi`.
 */
export function blokRows(letter: string, spelling: BlokSpelling = "sifat"): (XlsxCell[] | null)[] {
  const link = (name: string) => ({
    text: name,
    link: `https://drive.google.com/file/d/made-up-${letter}-${name}/view`,
  });
  return [
    [`Blok ${letter} — Rincian Contoh`],
    ["Catatan: semua angka di sini contoh."],
    null,
    blokHeader(spelling),
    [
      `Blok ${letter}`,
      "Blok Lain Contoh",
      null,
      null,
      null,
      5_000_000,
      3_000_000,
      2_000_000,
      "OK",
      null,
      null,
    ],
    [
      `${letter}.1`,
      "Line Satu Contoh",
      null,
      null,
      null,
      1_000_000,
      600_000,
      400_000,
      "OK",
      null,
      "Ket satu",
    ],
    [
      null,
      "Pengeluaran 1a",
      { date: "2026-10-12" },
      "Riil",
      250_000,
      null,
      null,
      null,
      null,
      link("bukti-1a"),
      null,
    ],
    [
      `${letter}.1`,
      "Pengeluaran 1b",
      "12-13 Okt 2026",
      "Porsi",
      350_000,
      null,
      null,
      null,
      null,
      "bukti-1b.pdf",
      null,
    ],
    [
      `${letter}.1.2`,
      "Pengeluaran 1c",
      null,
      "Orang × Bulan",
      1_000,
      null,
      null,
      null,
      null,
      null,
      "Ket 1c",
    ],
    [
      `${letter}.2`,
      "Line Dua Contoh",
      null,
      null,
      75_000,
      2_000_000,
      { error: "#REF!" },
      -100_000,
      "⚠ Melebihi pagu",
      null,
      null,
    ],
    [
      `${letter}.3`,
      "Line Tiga Contoh",
      null,
      null,
      null,
      500_000,
      null,
      null,
      null,
      null,
      "Hanya pagu",
    ],
    null,
    [
      `${letter}.13`,
      "Pengeluaran Langsung",
      { date: "2026-11-01" },
      "Riil",
      90_000,
      null,
      null,
      null,
      null,
      link("bukti-13"),
      null,
    ],
    [
      null,
      "Pengeluaran Langsung Lanjutan",
      null,
      "Riil",
      10_000,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    [
      `${letter}.4`,
      "Line Empat Contoh",
      null,
      null,
      null,
      100_000,
      0,
      100_000,
      "Belum ada realisasi",
      null,
      null,
    ],
  ];
}

/** Blok `letter`'s tab, named as the workbook names it: {@link blokRows} unless `rows` are given. */
export const blokSheet = (
  letter: string,
  spelling: BlokSpelling = "sifat",
  rows = blokRows(letter, spelling),
): XlsxSheet => ({ name: `Blok ${letter}`, rows });
