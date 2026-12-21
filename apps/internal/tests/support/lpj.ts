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

/** The whole workbook: a hidden `Pagu RAB`, the Rekap tab as given, and a Blok tab. */
export function lpjWorkbook(rekap: XlsxSheet | null = rekapSheet()): Uint8Array<ArrayBuffer> {
  return xlsx([
    { name: "Pagu RAB", hidden: true, rows: [["Pagu tersembunyi"]] },
    ...(rekap ? [rekap] : []),
    { name: "Blok A", rows: [["Blok A — contoh"]] },
  ]);
}
