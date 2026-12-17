import type { FeedbackImportRow, FeedbackParticipantType } from "@sugt/db/queries";
import type { ParticipantFeedbackAspect } from "@sugt/domain";
import { readSheet, type CellValue } from "read-excel-file/node";

import { formulaCells } from "./formula-cells";
import { FEEDBACK_IMPORT_HEADERS, type FeedbackImportHeader } from "./template";

/**
 * **The Feedback Import parser** (#583, ADR-0065): one AI-filled `.xlsx` of paper Participant
 * Feedback, read on the server into rows `importParticipantFeedback` takes as they are.
 *
 * **Strict, and all or nothing.** The real files came from a free-form prompt and no two agreed, so
 * the template is fixed (`./template.ts`) and anything off it refuses the whole file. Every error is
 * collected, not just the first, each with the row as Excel numbers it, the header and the value as
 * read, so the uploader can correct the file outside the app and try again.
 *
 * Only the first sheet is read, with its headers in row 1. A fully empty row is skipped. The 1 MB
 * cap on the file is the caller's, checked before this runs.
 */

/** One refusal. `row` and `header` are `null` for a fault in the file as a whole. */
export type FeedbackImportError = {
  row: number | null;
  header: string | null;
  value: string | null;
  /** The whole line as the dialog shows it, e.g. `Baris 5 · skor-materi: "6 & 7" bukan …`. */
  message: string;
};

export type FeedbackImportParse =
  | { ok: true; rows: FeedbackImportRow[] }
  | { ok: false; errors: FeedbackImportError[] };

/** The most data rows one file may hold. */
export const MAX_FEEDBACK_IMPORT_ROWS = 500;

/** Each score column and comment column, by the Aspect it fills. */
const ASPECT_COLUMNS: Record<
  ParticipantFeedbackAspect,
  { score: FeedbackImportHeader; comment: FeedbackImportHeader }
> = {
  hands_on_rbl: { score: "skor-rbl", comment: "komentar-rbl" },
  materials: { score: "skor-materi", comment: "komentar-materi" },
  instructor: { score: "skor-narasumber", comment: "komentar-narasumber" },
  relevance: { score: "skor-relevansi", comment: "komentar-relevansi" },
};
const ASPECTS = Object.keys(ASPECT_COLUMNS) as ParticipantFeedbackAspect[];

/** What a blank name gets written as instead. Compared after trimming, in any case. */
const NAME_PLACEHOLDERS = new Set([
  "-",
  "–",
  "?",
  "tanpa nama",
  "(tanpa nama)",
  "anonim",
  "(anonim)",
  "n/a",
]);

type Cell = CellValue | null;

/** A cell as read, as text the error can quote: a date as `YYYY-MM-DD`, a boolean as Excel shows it. */
function shown(cell: Cell): string {
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  if (typeof cell === "boolean") return cell ? "TRUE" : "FALSE";
  return cell === null ? "" : String(cell).trim();
}

const isEmpty = (cell: Cell) => shown(cell) === "";

/** A comment or written answer: trimmed, and `null` when empty or exactly `-`. */
function text(cell: Cell): string | null {
  const value = shown(cell);
  return value === "" || value === "-" ? null : value;
}

/** A score: a whole number from 1 to 10, `null` when blank, `undefined` when anything else. */
function score(cell: Cell): number | null | undefined {
  if (isEmpty(cell)) return null;
  const value =
    typeof cell === "number"
      ? cell
      : typeof cell === "string" && /^\d+$/.test(cell.trim())
        ? Number(cell)
        : NaN;
  return Number.isInteger(value) && value >= 1 && value <= 10 ? value : undefined;
}

/**
 * Parse one file for one Tipe Peserta. A GTK-MS file must leave the RBL pair empty in every row;
 * a Siswa file may fill it.
 */
export async function parseFeedbackImport(
  bytes: Uint8Array,
  participantType: FeedbackParticipantType,
): Promise<FeedbackImportParse> {
  let sheet: Cell[][];
  try {
    sheet = await readSheet(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  } catch {
    return refused([fileError("Berkas tidak bisa dibaca sebagai .xlsx")]);
  }

  // Row 1's headers, trimmed and matched exactly; the first of a repeated one wins.
  const columnOf = new Map<string, number>();
  (sheet[0] ?? []).forEach((cell, index) => {
    const header = shown(cell);
    if (!columnOf.has(header)) columnOf.set(header, index);
  });
  const missing = FEEDBACK_IMPORT_HEADERS.filter((header) => !columnOf.has(header));
  if (missing.length > 0) {
    return refused(
      missing.map((header) => ({
        row: null,
        header,
        value: null,
        message: `Kolom "${header}" tidak ada di baris 1`,
      })),
    );
  }
  const column = (header: FeedbackImportHeader) => columnOf.get(header)!;

  // A formula in one of the template's columns, by row; an ignored column may hold what it likes.
  const formulas = new Map<number, Set<number>>();
  for (const { row, column: index } of formulaCells(bytes)) {
    formulas.set(row, (formulas.get(row) ?? new Set()).add(index));
  }

  const data = sheet
    .map((cells, index) => ({ cells, row: index + 1 }))
    .slice(1)
    .filter(({ cells, row }) => !cells.every(isEmpty) || formulas.has(row));
  if (data.length === 0) return refused([fileError("Berkas tidak berisi baris feedback")]);
  if (data.length > MAX_FEEDBACK_IMPORT_ROWS) {
    return refused([
      fileError(
        `Berkas berisi ${data.length} baris feedback; paling banyak ${MAX_FEEDBACK_IMPORT_ROWS}`,
      ),
    ]);
  }

  const errors: FeedbackImportError[] = [];
  const rows: FeedbackImportRow[] = [];
  for (const { cells, row } of data) {
    const cell = (header: FeedbackImportHeader): Cell => cells[column(header)] ?? null;
    const fault = (header: FeedbackImportHeader | null, value: string | null, problem: string) =>
      errors.push({
        row,
        header,
        value,
        message:
          header === null ? `Baris ${row}: ${problem}` : `Baris ${row} · ${header}: ${problem}`,
      });
    const errorsBefore = errors.length;

    const name = shown(cell("nama"));
    if (name === "") fault("nama", "", "kosong; tulis nama di lembar");
    else if (NAME_PLACEHOLDERS.has(name.toLowerCase())) fault("nama", name, `"${name}" bukan nama`);

    const ratings = {} as FeedbackImportRow["ratings"];
    const comments = {} as FeedbackImportRow["comments"];
    for (const aspect of ASPECTS) {
      const { score: scoreHeader, comment: commentHeader } = ASPECT_COLUMNS[aspect];
      const hasFormula = (header: FeedbackImportHeader) => formulas.get(row)?.has(column(header));

      if (hasFormula(scoreHeader)) {
        fault(scoreHeader, shown(cell(scoreHeader)), "berisi rumus; tulis isiannya langsung");
      } else {
        const value = score(cell(scoreHeader));
        const read = cell(scoreHeader);
        if (value === undefined) {
          fault(
            scoreHeader,
            shown(read),
            read instanceof Date
              ? `tanggal "${shown(read)}" bukan bilangan bulat 1–10 — Excel mengubah isian seperti 7/8 menjadi tanggal`
              : `"${shown(read)}" bukan bilangan bulat 1–10`,
          );
        }
        ratings[aspect] = value ?? null;
      }
      if (hasFormula(commentHeader)) {
        fault(commentHeader, shown(cell(commentHeader)), "berisi rumus; tulis isiannya langsung");
      }
      comments[aspect] = text(cell(commentHeader));
    }
    for (const header of ["nama", "pengetahuan", "saran"] as const) {
      if (formulas.get(row)?.has(column(header))) {
        fault(header, shown(cell(header)), "berisi rumus; tulis isiannya langsung");
      }
    }

    if (participantType === "GTK-MS") {
      if (!isEmpty(cell("skor-rbl"))) {
        fault(
          "skor-rbl",
          shown(cell("skor-rbl")),
          `"${shown(cell("skor-rbl"))}" harus kosong untuk GTK-MS`,
        );
      }
      if (text(cell("komentar-rbl")) !== null) {
        fault(
          "komentar-rbl",
          shown(cell("komentar-rbl")),
          `"${shown(cell("komentar-rbl"))}" harus kosong untuk GTK-MS`,
        );
      }
    }

    // "No score at all" only when every score read cleanly as blank; a bad one is already reported.
    if (errors.length === errorsBefore && ASPECTS.every((aspect) => ratings[aspect] === null)) {
      fault(null, null, "tidak ada skor yang diisi");
    }

    if (errors.length === errorsBefore) {
      rows.push({
        name,
        ratings,
        comments,
        answers: { knowledgeGain: text(cell("pengetahuan")), suggestions: text(cell("saran")) },
      });
    }
  }

  return errors.length > 0 ? refused(errors) : { ok: true, rows };
}

function fileError(message: string): FeedbackImportError {
  return { row: null, header: null, value: null, message };
}

function refused(errors: FeedbackImportError[]): FeedbackImportParse {
  return { ok: false, errors };
}
