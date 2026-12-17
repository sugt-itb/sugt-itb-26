import { readFile } from "node:fs/promises";

import { parseFeedbackImport, type FeedbackImportError } from "-/lib/feedback-import/parse";
import { FEEDBACK_IMPORT_AI_PROMPT, FEEDBACK_IMPORT_HEADERS } from "-/lib/feedback-import/template";
import { readSheet } from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import writeExcelFile from "write-excel-file/node";

/**
 * **The Feedback Import parser** (#583): the template contract, held strictly. A file is taken
 * whole or refused whole, and a refusal lists every bad cell with its row, header and value. Every
 * name and comment here is made up: this repo is public.
 */

type Cell = string | number | boolean | null | { value: unknown; type?: unknown; format?: string };

const HEADERS = [...FEEDBACK_IMPORT_HEADERS];

/** One row in the template's order, from the cells a test cares about. */
function line(cells: Partial<Record<(typeof HEADERS)[number], Cell>>): Cell[] {
  return HEADERS.map((header) => cells[header] ?? null);
}

async function xlsx(rows: Cell[][], extraSheets: { sheet: string; data: Cell[][] }[] = []) {
  const buffer = await writeExcelFile([
    { sheet: "Feedback", data: rows },
    ...extraSheets,
  ] as never).toBuffer();
  return new Uint8Array(buffer);
}

const SISWA = line({
  nama: "Budi Contoh",
  "skor-rbl": 9,
  "komentar-rbl": "Seru sekali",
  "skor-materi": 8,
  "komentar-materi": "  Jelas  ",
  "skor-narasumber": 10,
  "komentar-narasumber": "-",
  "skor-relevansi": 7,
  pengetahuan: "Bertambah",
  saran: "",
});

const GURU = line({
  nama: "Guru Contoh",
  "skor-materi": 9,
  "skor-narasumber": 9,
  "skor-relevansi": 8,
});

async function errorsOf(rows: Cell[][], type: "Siswa" | "GTK-MS" = "Siswa") {
  const result = await parseFeedbackImport(await xlsx(rows), type);
  if (result.ok) throw new Error("expected the file to be refused");
  return result.errors;
}

const messages = (errors: FeedbackImportError[]) => errors.map((error) => error.message);

describe("a clean file", () => {
  it("reads a Siswa file into rows ready for importParticipantFeedback", async () => {
    const result = await parseFeedbackImport(await xlsx([HEADERS, SISWA]), "Siswa");

    expect(result).toEqual({
      ok: true,
      rows: [
        {
          name: "Budi Contoh",
          ratings: { hands_on_rbl: 9, materials: 8, instructor: 10, relevance: 7 },
          comments: {
            hands_on_rbl: "Seru sekali",
            materials: "Jelas",
            instructor: null,
            relevance: null,
          },
          answers: { knowledgeGain: "Bertambah", suggestions: null },
        },
      ],
    });
  });

  it("reads a GTK-MS file, a blank score as not answered", async () => {
    const result = await parseFeedbackImport(
      await xlsx([HEADERS, GURU, line({ nama: "Guru Dua", "skor-materi": 6 })]),
      "GTK-MS",
    );

    expect(result.ok && result.rows.map((row) => row.ratings)).toEqual([
      { hands_on_rbl: null, materials: 9, instructor: 9, relevance: 8 },
      { hands_on_rbl: null, materials: 6, instructor: null, relevance: null },
    ]);
  });

  it("takes the headers in any order, ignores a catatan column and a second sheet", async () => {
    const reordered = [...HEADERS].reverse();
    const byHeader = Object.fromEntries(HEADERS.map((header, index) => [header, SISWA[index]]));
    const file = await xlsx(
      [
        [...reordered, "catatan"],
        [...reordered.map((header) => byHeader[header] ?? null), "cek ulang"],
      ],
      [{ sheet: "Lain", data: [["apa saja"], ["Rata-rata"]] }],
    );

    const result = await parseFeedbackImport(file, "Siswa");
    expect(result.ok && result.rows[0]).toMatchObject({
      name: "Budi Contoh",
      ratings: { hands_on_rbl: 9, materials: 8, instructor: 10, relevance: 7 },
    });
  });

  it("skips fully empty rows in the middle, keeping Excel's row numbers for errors", async () => {
    const result = await parseFeedbackImport(
      await xlsx([HEADERS, SISWA, line({}), line({}), SISWA]),
      "Siswa",
    );
    expect(result.ok && result.rows).toHaveLength(2);

    const errors = await errorsOf([HEADERS, SISWA, line({}), line({ nama: "Ani" })]);
    expect(errors.map((error) => error.row)).toEqual([4]);
  });

  it("accepts a score typed as text", async () => {
    const result = await parseFeedbackImport(
      await xlsx([HEADERS, line({ nama: "Ani Contoh", "skor-materi": "9" })]),
      "Siswa",
    );
    expect(result.ok && result.rows[0]!.ratings.materials).toBe(9);
  });
});

describe("the headers", () => {
  it("refuses a header in the wrong case as missing", async () => {
    const headers = HEADERS.map((header) => (header === "skor-materi" ? "Skor-Materi" : header));

    expect(messages(await errorsOf([headers, SISWA]))).toEqual([
      'Kolom "skor-materi" tidak ada di baris 1',
    ]);
  });

  it("refuses a missing header, the RBL pair included under GTK-MS", async () => {
    const headers = HEADERS.filter((header) => header !== "komentar-rbl");
    const errors = await errorsOf([headers, GURU.slice(0, headers.length)], "GTK-MS");

    expect(errors).toEqual([
      {
        row: null,
        header: "komentar-rbl",
        value: null,
        message: 'Kolom "komentar-rbl" tidak ada di baris 1',
      },
    ]);
  });

  it("refuses a header that appears twice", async () => {
    const errors = await errorsOf([
      [...HEADERS, "skor-materi"],
      [...SISWA, "6 & 7"],
    ]);
    expect(messages(errors)).toEqual(['Kolom "skor-materi" muncul lebih dari sekali di baris 1']);
  });

  it("matches headers after trimming the space around them", async () => {
    const headers = HEADERS.map((header) => `  ${header} `);
    const result = await parseFeedbackImport(await xlsx([headers, SISWA]), "Siswa");
    expect(result.ok).toBe(true);
  });
});

describe("the scores", () => {
  it.each([
    ["6 & 7", '"6 & 7"'],
    ["7/8", '"7/8"'],
    ["8,5", '"8,5"'],
    [8.5, '"8.5"'],
    ["-", '"-"'],
    [0, '"0"'],
    [11, '"11"'],
    [true, '"TRUE"'],
  ] as const)("refuses %s", async (value, shown) => {
    const errors = await errorsOf([HEADERS, line({ nama: "Ani Contoh", "skor-materi": value })]);

    expect(errors).toEqual([
      {
        row: 2,
        header: "skor-materi",
        value: shown.slice(1, -1),
        message: `Baris 2 · skor-materi: ${shown} bukan bilangan bulat 1–10`,
      },
    ]);
  });

  it("refuses a 7/8 that Excel turned into a date", async () => {
    const date = { value: new Date(Date.UTC(2026, 7, 7)), format: "d/m" };
    const errors = await errorsOf([HEADERS, line({ nama: "Ani Contoh", "skor-materi": date })]);

    expect(errors).toEqual([
      {
        row: 2,
        header: "skor-materi",
        value: "2026-08-07",
        message:
          'Baris 2 · skor-materi: tanggal "2026-08-07" bukan bilangan bulat 1–10 — ' +
          "Excel mengubah isian seperti 7/8 menjadi tanggal",
      },
    ]);
  });

  it("refuses a row with no score at all", async () => {
    const errors = await errorsOf([HEADERS, line({ nama: "Ani Contoh", saran: "Bagus" })]);
    expect(messages(errors)).toEqual(["Baris 2: tidak ada skor yang diisi"]);
  });

  it("says a row has no score beside its other errors", async () => {
    const errors = await errorsOf([HEADERS, line({ nama: "-", saran: "Bagus" })]);
    expect(messages(errors)).toEqual([
      'Baris 2 · nama: "-" bukan nama',
      "Baris 2: tidak ada skor yang diisi",
    ]);
  });

  it("reports a filled RBL score under GTK-MS once, whatever it holds", async () => {
    const errors = await errorsOf(
      [HEADERS, line({ nama: "Guru Contoh", "skor-rbl": "-", "skor-materi": 9 })],
      "GTK-MS",
    );
    expect(messages(errors)).toEqual(['Baris 2 · skor-rbl: "-" harus kosong untuk GTK-MS']);
  });

  it("refuses Hands-on RBL under GTK-MS", async () => {
    const errors = await errorsOf(
      [HEADERS, line({ nama: "Guru Contoh", "skor-rbl": 8, "komentar-rbl": "Ok" })],
      "GTK-MS",
    );
    expect(messages(errors)).toEqual([
      'Baris 2 · skor-rbl: "8" harus kosong untuk GTK-MS',
      'Baris 2 · komentar-rbl: "Ok" harus kosong untuk GTK-MS',
      "Baris 2: tidak ada skor yang diisi",
    ]);
  });

  it("refuses a trailing Rata-rata row of formulas", async () => {
    const formula = (column: string) => ({
      value: `=AVERAGE(${column}2:${column}3)`,
      type: "Formula",
    });
    const errors = await errorsOf([
      HEADERS,
      SISWA,
      SISWA,
      line({
        nama: "Rata-rata",
        "skor-rbl": formula("B"),
        "skor-materi": formula("D"),
        "skor-narasumber": formula("F"),
        "skor-relevansi": formula("H"),
      }),
    ]);

    expect(messages(errors)).toEqual([
      "Baris 4 · skor-rbl: berisi rumus; tulis isiannya langsung",
      "Baris 4 · skor-materi: berisi rumus; tulis isiannya langsung",
      "Baris 4 · skor-narasumber: berisi rumus; tulis isiannya langsung",
      "Baris 4 · skor-relevansi: berisi rumus; tulis isiannya langsung",
    ]);
  });
});

describe("formulas", () => {
  const formula = { value: "=UPPER(L2)", type: "Formula" };

  it("reports a formula in a name once, not also as a blank name", async () => {
    const errors = await errorsOf([HEADERS, line({ nama: formula, "skor-materi": 9 })]);
    expect(messages(errors)).toEqual(["Baris 2 · nama: berisi rumus; tulis isiannya langsung"]);
  });

  it("reads only the first sheet's formulas, and ignores one in a column outside the template", async () => {
    const result = await parseFeedbackImport(
      await xlsx(
        [
          [...HEADERS, "catatan"],
          [...SISWA, formula],
        ],
        [{ sheet: "Lain", data: [["a"], [formula], [formula]] }],
      ),
      "Siswa",
    );
    expect(result.ok).toBe(true);
  });
});

describe("the names", () => {
  it.each(["-", "–", "?", "Tanpa nama", "(Tanpa Nama)", "ANONIM", "(anonim)", "n/a", " N/A "])(
    "refuses the placeholder %j",
    async (name) => {
      const errors = await errorsOf([HEADERS, line({ nama: name, "skor-materi": 9 })]);
      expect(messages(errors)).toEqual([`Baris 2 · nama: "${name.trim()}" bukan nama`]);
    },
  );

  it("refuses a blank name", async () => {
    const errors = await errorsOf([HEADERS, line({ nama: "   ", "skor-materi": 9 })]);
    expect(errors).toEqual([
      {
        row: 2,
        header: "nama",
        value: "",
        message: "Baris 2 · nama: kosong; tulis nama di lembar",
      },
    ]);
  });
});

describe("the file as a whole", () => {
  it("reports every error together, each on its own row", async () => {
    const errors = await errorsOf([
      HEADERS,
      SISWA,
      line({ nama: "(Tanpa nama)", "skor-materi": "6 & 7" }),
      SISWA,
      line({ nama: "Ani Contoh", "skor-narasumber": 0, "skor-relevansi": "8,5" }),
    ]);

    expect(messages(errors)).toEqual([
      'Baris 3 · nama: "(Tanpa nama)" bukan nama',
      'Baris 3 · skor-materi: "6 & 7" bukan bilangan bulat 1–10',
      'Baris 5 · skor-narasumber: "0" bukan bilangan bulat 1–10',
      'Baris 5 · skor-relevansi: "8,5" bukan bilangan bulat 1–10',
    ]);
  });

  it("refuses 501 rows and takes 500", async () => {
    const many = (count: number) => [HEADERS, ...Array.from({ length: count }, () => SISWA)];

    expect(messages(await errorsOf(many(501)))).toEqual([
      "Berkas berisi 501 baris feedback; paling banyak 500",
    ]);
    const result = await parseFeedbackImport(await xlsx(many(500)), "Siswa");
    expect(result.ok && result.rows).toHaveLength(500);
  });

  it("refuses a file with headers and no rows", async () => {
    expect(messages(await errorsOf([HEADERS]))).toEqual(["Berkas tidak berisi baris feedback"]);
  });

  it("refuses bytes that are not an .xlsx", async () => {
    const result = await parseFeedbackImport(
      new TextEncoder().encode("nama,skor\nBudi,9"),
      "Siswa",
    );
    expect(result).toEqual({
      ok: false,
      errors: [
        { row: null, header: null, value: null, message: "Berkas tidak bisa dibaca sebagai .xlsx" },
      ],
    });
  });
});

describe("the template and the prompt", () => {
  it("serves a template whose only row is the headers", async () => {
    const template = await readFile(
      new URL("../public/templat-impor-feedback.xlsx", import.meta.url),
    );
    expect(await readSheet(template)).toEqual([HEADERS]);
  });

  it("tells the AI every header and the two rules that make it refuse", () => {
    expect(FEEDBACK_IMPORT_AI_PROMPT).toContain(HEADERS.join(", "));
    expect(FEEDBACK_IMPORT_AI_PROMPT).toContain("Jika tidak ada nama sama sekali, kosongkan sel");
    expect(FEEDBACK_IMPORT_AI_PROMPT).toContain('misalnya "6 & 7"');
    expect(FEEDBACK_IMPORT_AI_PROMPT).toContain("Jangan menebak");
  });
});
