import type { BlokColumn } from "-/lib/keuangan/blok";
import type { BlokSlug } from "-/lib/keuangan/tabs";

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

/** A Blok tab's letter. */
export type BlokLetter = Uppercase<BlokSlug extends `blok-${infer L}` ? L : never>;

/** How each Blok tab spells its headers, as the workbook has them: A and E one way, the rest the other. */
const SPELLING: Record<BlokLetter, BlokSpelling> = {
  A: "sifat",
  B: "link",
  C: "link",
  D: "link",
  E: "sifat",
  F: "link",
};

/** Each Blok tab as the workbook has it, laid out for its own shape. */
const blokTab = (letter: BlokLetter): XlsxSheet =>
  letter === "B"
    ? blokBSheet()
    : letter === "D"
      ? blokDSheet()
      : blokSheet(letter, SPELLING[letter]);

/**
 * The whole workbook: a hidden `Pagu RAB`, the Rekap tab as given, and the Blok tabs, any replaced by
 * `blok` or left out where `null`.
 */
export function lpjWorkbook(
  rekap: XlsxSheet | null = rekapSheet(),
  blok: Partial<Record<BlokLetter, XlsxSheet | null>> = {},
): Uint8Array<ArrayBuffer> {
  return xlsx([
    { name: "Pagu RAB", hidden: true, rows: [["Pagu tersembunyi"]] },
    ...(rekap ? [rekap] : []),
    ...(Object.keys(SPELLING) as BlokLetter[]).flatMap((letter) => {
      const sheet = letter in blok ? blok[letter] : blokTab(letter);
      return sheet ? [sheet] : [];
    }),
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

/** One detail row, its cells named by column; the rest empty. */
export function detailRow(cells: Partial<Record<BlokColumn, XlsxCell>>): XlsxCell[] {
  return DETAIL_ORDER.map((column) => cells[column] ?? null);
}

const DETAIL_ORDER: BlokColumn[] = [
  "Kode",
  "Uraian",
  "Tanggal",
  "Sifat",
  "Nilai",
  "Pagu RAB",
  "Realisasi",
  "Sisa",
  "Status",
  "Bukti",
  "Keterangan",
];

/** Blok B's Klaster header, row 4 of {@link blokBRows}. */
export const KLASTER_HEADER: XlsxCell[] = [
  "Klaster",
  "Wilayah",
  "Kelompok",
  "Sekolah",
  "Pagu RAB",
  "Realisasi",
  "Sisa",
  "Serapan",
  "Kelompok ⚠",
];

/**
 * Blok B's rows, from row 1. A title, then `A. REKAP PER KLASTER` (3) over the Klaster header (4), a
 * row per Klaster (5, 6) and `TOTAL` (7); a blank row and `B. RINCIAN PER KELOMPOK` (9) over the
 * detail header (10) and the Blok row (11). Then:
 *
 * - row 12, Kelompok `K1-G01`, its Uraian a name and its Schools on a second line;
 * - row 13, Budget Line `1.1`, with Luring sub-rows (14, 15), then an Expenditure repeating its Kode
 *   (16) and one extending it (17);
 * - row 18, Budget Line `1.5`, with `1.5.3` and `1.5.1` out of order (19, 20) and a sibling's
 *   `1.6.1` (21);
 * - row 22, Kelompok `K2-G02`; row 23, the shared-account line `AB.1`, with a blank-Kode
 *   Expenditure (24).
 */
export function blokBRows(): (XlsxCell[] | null)[] {
  return [
    ["Blok B — Pembelajaran Luring Contoh"],
    null,
    ["A. REKAP PER KLASTER"],
    KLASTER_HEADER,
    ["K1", "Wilayah Contoh Utara", 1, 2, 600_000, 250_000, 350_000, { percent: 0.417 }, 0],
    ["K2", "Wilayah Contoh Selatan", 1, 1, 900_000, 950_000, -50_000, { percent: 1.056 }, 1],
    ["TOTAL", null, 2, 3, 1_500_000, 1_200_000, 300_000, { percent: 0.8 }, 1],
    null,
    ["B. RINCIAN PER KELOMPOK"],
    blokHeader("link"),
    detailRow({
      Kode: "Blok B",
      Uraian: "Pembelajaran Luring Contoh",
      "Pagu RAB": 1_500_000,
      Realisasi: 1_200_000,
      Sisa: 300_000,
      Status: "OK",
    }),
    detailRow({
      Kode: "K1-G01",
      Uraian: "Kelompok Contoh Satu\nSMA Contoh Satu, SMA Contoh Dua",
      "Pagu RAB": 600_000,
      Realisasi: 250_000,
      Sisa: 350_000,
      Status: "OK",
    }),
    detailRow({
      Kode: "1.1",
      Uraian: "Transport Contoh",
      "Pagu RAB": 300_000,
      Realisasi: 100_000,
      Sisa: 200_000,
      Status: "OK",
    }),
    detailRow({
      Uraian: "Luring 1 — Oktober 2026",
      "Pagu RAB": 150_000,
      Realisasi: 100_000,
      Sisa: 50_000,
      Status: "OK",
    }),
    detailRow({
      Uraian: "Luring 2 — November 2026",
      "Pagu RAB": 150_000,
      Realisasi: 0,
      Sisa: 150_000,
      Status: "Belum ada realisasi",
    }),
    detailRow({
      Kode: "1.1",
      Uraian: "Transport Luring 1 Contoh",
      Tanggal: { date: "2026-10-14" },
      Sifat: "Riil",
      Nilai: 60_000,
      Bukti: { text: "bukti-b-1", link: "https://drive.google.com/file/d/made-up-B-bukti-1/view" },
    }),
    detailRow({ Kode: "1.1.2", Uraian: "Transport Luring 1 Lanjutan", Nilai: 40_000 }),
    detailRow({
      Kode: "1.5",
      Uraian: "Konsumsi Contoh",
      "Pagu RAB": 300_000,
      Realisasi: 150_000,
      Sisa: 150_000,
      Status: "OK",
    }),
    detailRow({ Kode: "1.5.3", Uraian: "Konsumsi Ketiga", Nilai: 30_000 }),
    detailRow({ Kode: "1.5.1", Uraian: "Konsumsi Pertama", Nilai: 100_000 }),
    detailRow({ Kode: "1.6.1", Uraian: "Konsumsi Bernomor Lain", Nilai: 20_000 }),
    detailRow({
      Kode: "K2-G02",
      Uraian: "Kelompok Contoh Dua\nSMA Contoh Tiga",
      "Pagu RAB": 900_000,
      Realisasi: 950_000,
      Sisa: -50_000,
      Status: "⚠ Melebihi pagu",
    }),
    detailRow({
      Kode: "AB.1",
      Uraian: "Akun Bersama Contoh",
      "Pagu RAB": 900_000,
      Realisasi: 950_000,
      Sisa: -50_000,
      Status: "⚠ Melebihi pagu",
    }),
    detailRow({ Uraian: "Sewa Bersama Contoh", Sifat: "Porsi", Nilai: 950_000 }),
  ];
}

export const blokBSheet = (rows = blokBRows()): XlsxSheet => ({ name: "Blok B", rows });

/**
 * Blok D's rows, from row 1: the detail header (1) and the Blok row (2). Then:
 *
 * - row 3, Kelompok `K1-G01`; row 4, Budget Line `D.G1.1` with an extending Expenditure (5); row 6,
 *   an uncoded Budget Line with figures; row 7, `D.G1.3`, with only a Status and a Keterangan;
 * - row 8, Kelompok `K2-G03`, its label naming another Kelompok; row 9, a line reusing `D.G1.1`,
 *   with a blank-Kode Expenditure (10);
 * - row 11 blank; row 12, `D.Expo`, directly under the Blok, with `D.Expo.1` and `D.Expo.2` (13, 14).
 */
export function blokDRows(): (XlsxCell[] | null)[] {
  return [
    blokHeader("link"),
    detailRow({
      Kode: "Blok D",
      Uraian: "Monitoring Contoh",
      "Pagu RAB": 2_000_000,
      Realisasi: 1_000_000,
      Sisa: 1_000_000,
      Status: "OK",
    }),
    detailRow({
      Kode: "K1-G01",
      Uraian: "Kelompok Contoh Satu",
      "Pagu RAB": 800_000,
      Realisasi: 250_000,
      Sisa: 550_000,
      Status: "OK",
    }),
    detailRow({
      Kode: "D.G1.1",
      Uraian: "Kunjungan Contoh",
      "Pagu RAB": 400_000,
      Realisasi: 100_000,
      Sisa: 300_000,
      Status: "OK",
    }),
    detailRow({ Kode: "D.G1.1.1", Uraian: "Kunjungan Pertama", Sifat: "Riil", Nilai: 100_000 }),
    detailRow({
      Uraian: "Transport Lokal Contoh",
      "Pagu RAB": 400_000,
      Realisasi: 150_000,
      Sisa: 250_000,
      Status: "OK",
    }),
    detailRow({ Kode: "D.G1.3", Status: "Belum ada realisasi", Keterangan: "Menunggu jadwal" }),
    detailRow({
      Kode: "K2-G03",
      Uraian: "Kelompok Contoh Sembilan",
      "Pagu RAB": 300_000,
      Realisasi: 150_000,
      Sisa: 150_000,
      Status: "OK",
    }),
    detailRow({
      Kode: "D.G1.1",
      Uraian: "Kunjungan Ulang Contoh",
      "Pagu RAB": 300_000,
      Realisasi: 150_000,
      Sisa: 150_000,
      Status: "OK",
    }),
    detailRow({ Uraian: "Kunjungan Ulang Pertama", Nilai: 150_000 }),
    null,
    detailRow({
      Kode: "D.Expo",
      Uraian: "Pameran Contoh",
      "Pagu RAB": 900_000,
      Realisasi: 600_000,
      Sisa: 300_000,
      Status: "OK",
    }),
    detailRow({ Kode: "D.Expo.1", Uraian: "Sewa Stan Contoh", Nilai: 400_000 }),
    detailRow({ Kode: "D.Expo.2", Uraian: "Cetak Contoh", Nilai: 200_000 }),
  ];
}

export const blokDSheet = (rows = blokDRows()): XlsxSheet => ({ name: "Blok D", rows });
