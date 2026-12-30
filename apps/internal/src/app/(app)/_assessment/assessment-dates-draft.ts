import type { AssessmentDate, SetAssessmentDatesResult } from "@sugt/db/queries";
import { STREAMS, type Stream } from "@sugt/domain";

import type { AssessmentDatesInput } from "./assessment-derive";

/**
 * **The rules of the Ubah tanggal dialog** (#628), apart from the dialog itself
 * (`assessment-dates-dialog.tsx`) so they can be tested without a DOM.
 */

/** One School's saved dates for one test, per Stream, earliest first. */
export type StreamDatesMap = Record<Stream, string[]>;

export function datesOf(dates: readonly AssessmentDate[], schoolId: string): StreamDatesMap {
  const days = (stream: Stream) =>
    dates
      .filter((date) => date.schoolId === schoolId && date.stream === stream)
      .map((date) => date.heldOn)
      .toSorted();
  return { STEM: days("STEM"), Research: days("Research") };
}

/** One date input. The `id` keeps its place while others are added and removed; `value` may be empty. */
export type DraftDate = { id: number; value: string };

export type DatesDraft = Record<Stream, DraftDate[]>;

/** What the dialog opens with: a row per saved date. */
export function draftOf(saved: StreamDatesMap): DatesDraft {
  let id = 0;
  const rows = (values: string[]) => values.map((value) => ({ id: id++, value }));
  return { STEM: rows(saved.STEM), Research: rows(saved.Research) };
}

/** An empty row with an id no other row in the draft has. */
export function emptyRow(draft: DatesDraft): DraftDate {
  const ids = STREAMS.flatMap((stream) => draft[stream].map((row) => row.id));
  return { id: Math.max(-1, ...ids) + 1, value: "" };
}

/** The ids of one Stream's rows whose date an earlier row already has. Empty rows never repeat. */
export function repeatedDates(rows: readonly DraftDate[]): Set<number> {
  const seen = new Set<string>();
  const repeated = new Set<number>();
  for (const { id, value } of rows) {
    if (value === "") continue;
    if (seen.has(value)) repeated.add(id);
    seen.add(value);
  }
  return repeated;
}

/** The whole list to save, both Streams, without the empty rows. */
export function datesToSave(draft: DatesDraft): AssessmentDatesInput["dates"] {
  return STREAMS.flatMap((stream) =>
    draft[stream].filter((row) => row.value !== "").map((row) => ({ stream, heldOn: row.value })),
  );
}

/** Why a save was refused, as the dialog says it, or null when it was saved. */
export function refusalOf(result: SetAssessmentDatesResult): string | null {
  switch (result.outcome) {
    case "saved":
      return null;
    case "no-such-school":
      return "Sekolah ini sudah tidak ada. Muat ulang halaman untuk melihat keadaannya.";
    case "invalid-date":
      return "Ada tanggal yang tidak dikenali. Periksa kembali, lalu simpan lagi.";
  }
}
