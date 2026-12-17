"use server";

import { createHash } from "node:crypto";

import { parseFeedbackImport, type FeedbackImportError } from "-/lib/feedback-import/parse";
import { MAX_FEEDBACK_IMPORT_BYTES } from "-/lib/feedback-import/template";
import { requirePerson } from "-/lib/person";
import { staffSurface } from "-/lib/staff-surface";
import {
  deleteFeedbackImport,
  importParticipantFeedback,
  isFeedbackFileImported,
  requireGrant,
  type DeleteFeedbackImportResult,
  type FeedbackImportRow,
  type FeedbackParticipantType,
  type ImportParticipantFeedbackResult,
  type Person,
} from "@sugt/db/queries";
import { PERJADIN_DOCUMENT_PARTICIPANT_TYPES } from "@sugt/domain";
import { revalidatePath } from "next/cache";

/**
 * **Detail Sesi's Impor feedback kertas** (#584, ADR-0065): preview, commit and delete.
 *
 * **Each starts with `requirePerson()`, then the Grant**, and the query checks it a third time. The
 * section is absent for anyone else, but a layout does not run before a Server Action, so this check
 * is the one that holds against a direct call; `staffSurface` turns the refusal into a 403.
 *
 * **Commit never trusts the preview.** The browser sends the same file again and this re-checks its
 * size, hashes it and parses it before writing; the rows a preview returned are for showing only. So
 * a file edited between Periksa and Impor is the file that is judged.
 *
 * Only the file's name and hash are kept; the bytes are read here and dropped.
 */

export type FeedbackImportFileRefusal =
  | { outcome: "too-large" }
  | { outcome: "errors"; errors: FeedbackImportError[] };

export type PreviewFeedbackImportResult =
  | { outcome: "clean"; rows: FeedbackImportRow[] }
  | { outcome: "duplicate-file" }
  | FeedbackImportFileRefusal;

export type CommitFeedbackImportResult =
  | ImportParticipantFeedbackResult
  | FeedbackImportFileRefusal;

/** The signed-in Person, if they may import; a 403 otherwise. */
async function requireImporter(): Promise<Person> {
  const person = await requirePerson();
  await staffSurface(async () => {
    requireGrant(person, "Perjadin Editor");
  });
  return person;
}

type ReadFile =
  | FeedbackImportFileRefusal
  | {
      outcome: "read";
      sessionId: string;
      participantType: FeedbackParticipantType;
      fileName: string;
      bytes: Uint8Array;
      fileSha256: string;
    };

/**
 * The form's three fields, checked. A missing field or a Tipe Peserta outside the two is something
 * no screen sends, so it throws rather than becoming a sentence for the uploader.
 */
async function readForm(form: FormData): Promise<ReadFile> {
  const sessionId = form.get("sessionId");
  const participantType = form.get("participantType");
  const file = form.get("file");
  if (typeof sessionId !== "string" || !(file instanceof File)) {
    throw new Error("A Feedback Import form arrived without its Session or its file.");
  }
  if (!isParticipantType(participantType)) {
    throw new Error(`A Feedback Import arrived with Tipe Peserta ${String(participantType)}.`);
  }
  if (file.size > MAX_FEEDBACK_IMPORT_BYTES) return { outcome: "too-large" };

  const bytes = new Uint8Array(await file.arrayBuffer());
  return {
    outcome: "read",
    sessionId,
    participantType,
    fileName: file.name,
    bytes,
    fileSha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

function isParticipantType(value: unknown): value is FeedbackParticipantType {
  return PERJADIN_DOCUMENT_PARTICIPANT_TYPES.some((type) => type === value);
}

/**
 * **Periksa** — size, hash, already imported, then the parser. Writes nothing. A file this Session
 * already holds is refused before it is parsed: its rows are already in.
 */
export async function previewFeedbackImportAction(
  form: FormData,
): Promise<PreviewFeedbackImportResult> {
  const person = await requireImporter();

  const file = await readForm(form);
  if (file.outcome !== "read") return file;
  if (await isFeedbackFileImported(person, file.sessionId, file.fileSha256)) {
    return { outcome: "duplicate-file" };
  }

  const parsed = await parseFeedbackImport(file.bytes, file.participantType);
  return parsed.ok
    ? { outcome: "clean", rows: parsed.rows }
    : { outcome: "errors", errors: parsed.errors };
}

/**
 * **Impor N tanggapan** — the same checks again on the re-sent file, then the import. The duplicate
 * check is the query's, made under the Session's lock; its refusals come back as they are, each for
 * the dialog to word.
 */
export async function commitFeedbackImportAction(
  form: FormData,
): Promise<CommitFeedbackImportResult> {
  const person = await requireImporter();

  const file = await readForm(form);
  if (file.outcome !== "read") return file;
  const parsed = await parseFeedbackImport(file.bytes, file.participantType);
  if (!parsed.ok) return { outcome: "errors", errors: parsed.errors };

  const result = await importParticipantFeedback(person, {
    sessionId: file.sessionId,
    participantType: file.participantType,
    fileName: file.fileName,
    fileSha256: file.fileSha256,
    rows: parsed.rows,
  });
  if (result.outcome === "imported") revalidateFeedback(file.sessionId);
  return result;
}

/**
 * **Hapus** — one batch and every row it brought in. The only correction there is: delete, fix the
 * file, import again. `sessionId` only names the page to refresh; the batch is found by its own id.
 */
export async function deleteFeedbackImportAction(
  sessionId: string,
  importId: string,
): Promise<DeleteFeedbackImportResult> {
  const person = await requireImporter();

  const result = await deleteFeedbackImport(person, importId);
  if (result.outcome === "deleted") revalidateFeedback(sessionId);
  return result;
}

/** The two pages a batch shows on: this Session's, and `/feedback`, which counts its rows. */
function revalidateFeedback(sessionId: string) {
  revalidatePath(`/sesi/${sessionId}`);
  revalidatePath("/feedback");
}
