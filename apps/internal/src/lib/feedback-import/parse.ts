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
const SCORE_HEADERS = new Set<FeedbackImportHeader>(
  ASPECTS.map((aspect) => ASPECT_COLUMNS[aspect].score),
);
/** The Student Class's pair, left empty on a GTK-MS file. */
const RBL_HEADERS = new Set<FeedbackImportHeader>(Object.values(ASPECT_COLUMNS.hands_on_rbl));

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

  // Row 1's headers, trimmed and matched exactly. A template header given twice is refused: which of
  // the two columns holds the score would be a guess.
  const columnsOf = new Map<string, number[]>();
  (sheet[0] ?? []).forEach((cell, index) => {
    const header = shown(cell);
    columnsOf.set(header, [...(columnsOf.get(header) ?? []), index]);
  });
  const headerErrors = FEEDBACK_IMPORT_HEADERS.flatMap((header): FeedbackImportError[] => {
    const found = columnsOf.get(header)?.length ?? 0;
    if (found === 1) return [];
    const problem = found === 0 ? "tidak ada" : "muncul lebih dari sekali";
    return [{ row: null, header, value: null, message: `Kolom "${header}" ${problem} di baris 1` }];
  });
  if (headerErrors.length > 0) return refused(headerErrors);
  const column = (header: FeedbackImportHeader) => columnsOf.get(header)![0]!;

  const formulas = formulaCells(bytes);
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
    const errorsBefore = errors.length;
    const fault = (header: FeedbackImportHeader | null, value: string | null, problem: string) =>
      errors.push({
        row,
        header,
        value,
        message:
          header === null ? `Baris ${row}: ${problem}` : `Baris ${row} · ${header}: ${problem}`,
      });

    // Each of the template's cells, in its order, read once: a formula, or an RBL cell filled under
    // GTK-MS, is reported for what it is and nothing else.
    const scores = new Map<FeedbackImportHeader, number | null>();
    const texts = new Map<FeedbackImportHeader, string | null>();
    let scoreUnreadable = false;
    for (const header of FEEDBACK_IMPORT_HEADERS) {
      const cell: Cell = cells[column(header)] ?? null;
      const isScore = SCORE_HEADERS.has(header);
      if (formulas.get(row)?.has(column(header))) {
        fault(header, shown(cell), "berisi rumus; tulis isiannya langsung");
        scoreUnreadable ||= isScore;
      } else if (participantType === "GTK-MS" && RBL_HEADERS.has(header)) {
        if (isScore ? !isEmpty(cell) : text(cell) !== null) {
          fault(header, shown(cell), `"${shown(cell)}" harus kosong untuk GTK-MS`);
        }
      } else if (header === "nama") {
        const name = shown(cell);
        if (name === "") fault(header, "", "kosong; tulis nama di lembar");
        else if (NAME_PLACEHOLDERS.has(name.toLowerCase())) {
          fault(header, name, `"${name}" bukan nama`);
        }
        texts.set(header, name);
      } else if (isScore) {
        const value = score(cell);
        if (value === undefined) {
          scoreUnreadable = true;
          fault(
            header,
            shown(cell),
            cell instanceof Date
              ? `tanggal "${shown(cell)}" bukan bilangan bulat 1–10 — Excel mengubah isian seperti 7/8 menjadi tanggal`
              : `"${shown(cell)}" bukan bilangan bulat 1–10`,
          );
        }
        scores.set(header, value ?? null);
      } else {
        texts.set(header, text(cell));
      }
    }

    const ratings = {} as FeedbackImportRow["ratings"];
    const comments = {} as FeedbackImportRow["comments"];
    for (const aspect of ASPECTS) {
      ratings[aspect] = scores.get(ASPECT_COLUMNS[aspect].score) ?? null;
      comments[aspect] = texts.get(ASPECT_COLUMNS[aspect].comment) ?? null;
    }
    // Every score read as blank. One that could not be read may hold a score, so it is not "none".
    if (!scoreUnreadable && ASPECTS.every((aspect) => ratings[aspect] === null)) {
      fault(null, null, "tidak ada skor yang diisi");
    }

    if (errors.length === errorsBefore) {
      rows.push({
        name: texts.get("nama") ?? "",
        ratings,
        comments,
        answers: {
          knowledgeGain: texts.get("pengetahuan") ?? null,
          suggestions: texts.get("saran") ?? null,
        },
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
