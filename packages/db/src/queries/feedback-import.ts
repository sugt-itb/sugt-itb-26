import { OFFLINE_SESSION_DURATION_MINUTES, type ClassKind } from "@sugt/domain";
import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "../client";
import { session } from "../schema/delivery";
import { participantFeedback, participantFeedbackImport } from "../schema/evaluations";
import { person } from "../schema/people";
import { province, school } from "../schema/reference";
import { logActivity, type FeedbackImportLogDetails } from "./activity-log";
import type { Person } from "./caller";
import { sesiNumbers, type FeedbackParticipantType } from "./feedback";
import {
  blankToNull,
  type ParticipantFeedbackAnswers,
  type ParticipantFeedbackComments,
  type ParticipantFeedbackRatings,
} from "./participant-feedback";
import { requireGrant } from "./staff-only";

/**
 * **A Feedback Import** (UI: _Impor Feedback Kertas_; #582, ADR-0065) — paper Participant Feedback,
 * transcribed by AI into an `.xlsx`, brought into `participant_feedback` as one batch for one
 * delivered offline Session and one Tipe Peserta.
 *
 * **The second writer of `participant_feedback`** (ADR-0065 amends ADR-0012). The first is a
 * `ParticipantToken` through the Session's link; this one is a signed-in Person, and only a Perjadin
 * Editor or an Administrator. That is narrower than ADR-0048 on purpose: a Group member writes their
 * Perjadin but cannot import its feedback. Each query checks the Grant itself, so a page that forgot
 * to cannot write.
 *
 * Correction is delete the batch, then import again: there is no editing a row.
 */

/**
 * One transcribed form, shaped as the parser (#583) returns it. Unlike a link submission, any Rating
 * may be blank — the Participant ticked nothing — but at least one must be present, and the name
 * must not be blank.
 */
export type FeedbackImportRow = {
  name: string;
  ratings: ParticipantFeedbackRatings;
  comments: ParticipantFeedbackComments;
  answers: ParticipantFeedbackAnswers;
};

export type NewFeedbackImport = {
  sessionId: string;
  participantType: FeedbackParticipantType;
  fileName: string;
  /** The SHA-256 of the file's bytes, hex. One file is imported at most once per Session. */
  fileSha256: string;
  rows: FeedbackImportRow[];
};

export type ImportParticipantFeedbackResult =
  | { outcome: "imported"; importId: string; rowCount: number }
  /** Paper feedback is for an offline Session; an online one has no paper form. */
  | { outcome: "session-online" }
  /** The Session is arranged or cancelled: only a delivered Session took place to give feedback on. */
  | { outcome: "session-not-delivered" }
  /** This Session already holds an import of this exact file. Delete that one to import it again. */
  | { outcome: "duplicate-file" }
  | { outcome: "no-rows" };

export type DeleteFeedbackImportResult = { outcome: "deleted" } | { outcome: "not-found" };

/** One batch as Detail Sesi lists it (#584). */
export type FeedbackImportSummary = {
  id: string;
  fileName: string;
  participantType: FeedbackParticipantType;
  rowCount: number;
  importedByName: string;
  importedAt: Date;
};

/**
 * The Class a Tipe Peserta's rows are stored as. The paper form does not say whether a teacher is
 * GTK or MS, so a GTK-MS batch is stored as `GTK` — a known simplification `/feedback` already hides
 * by reading the two together.
 */
const STORED_CLASS: Record<FeedbackParticipantType, ClassKind> = {
  Siswa: "Student",
  "GTK-MS": "GTK",
};

/** The transaction a write already holds open. */
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** The IANA zone each Time Zone stands for, for Postgres's `at time zone`. */
const IANA_ZONE = sql`case ${province.timeZone} when 'WIB' then 'Asia/Jakarta' when 'WITA' then 'Asia/Makassar' when 'WIT' then 'Asia/Jayapura' end`;

/**
 * The Session, locked, with what the Log entry and the rows need: its mode and status, its Perjadin,
 * its School, and its end — `held_on` + `starts_at` + `OFFLINE_SESSION_DURATION_MINUTES`, read in the
 * School's Province's zone. `null` when no Session has the id.
 */
async function lockedSession(tx: Tx, sessionId: string) {
  const [found] = await tx
    .select({
      id: session.id,
      mode: session.mode,
      status: session.status,
      perjadinId: session.perjadinId,
      schoolId: session.schoolId,
      schoolName: school.name,
      heldOn: session.heldOn,
      startsAt: session.startsAt,
      // As ISO 8601 text (`to_json`), which `Date` parses whatever the connection's zone.
      endsAt: sql<string>`to_json((${session.heldOn} + ${session.startsAt}
          + make_interval(mins => ${OFFLINE_SESSION_DURATION_MINUTES})) at time zone ${IANA_ZONE}) #>> '{}'`.mapWith(
        (value: string) => new Date(value),
      ),
    })
    .from(session)
    .innerJoin(school, eq(school.id, session.schoolId))
    .innerJoin(province, eq(province.code, school.provinceCode))
    .where(eq(session.id, sessionId))
    .for("update", { of: session });
  return found ?? null;
}

/**
 * What a `feedback_*` Log entry records: the batch and its Session — date, Sesi (ADR-0027, by the
 * one ranking `/feedback` uses) and School — so the entry still reads after the batch is deleted.
 */
async function logDetails(
  current: NonNullable<Awaited<ReturnType<typeof lockedSession>>>,
  batch: {
    id: string;
    participantType: FeedbackParticipantType;
    fileName: string;
    rowCount: number;
  },
): Promise<FeedbackImportLogDetails> {
  const sesi = await sesiNumbers([current.schoolId]);
  return {
    importId: batch.id,
    sessionId: current.id,
    heldOn: current.heldOn,
    sesi: sesi.get(current.id) ?? null,
    schoolName: current.schoolName,
    participantType: batch.participantType,
    fileName: batch.fileName,
    rowCount: batch.rowCount,
  };
}

/**
 * **Import one file's rows onto one Session**: the batch, every row (`source = 'paper'`) and the
 * Activity Log entry, in one transaction with the Session row locked — so the status read, the
 * duplicate check and the writes cannot interleave with a cancellation or a second import.
 *
 * A row's `submitted_at` is the Session's end, computed in SQL from the Session and its Province's
 * zone. Hands-on RBL on a GTK-MS row is refused by `participant_feedback_hands_on_rbl_student_check`,
 * and a row with no Rating at all by `participant_feedback_paper_rates_one_check`; the parser refuses
 * both before this is called. A blank name is refused here as well as in the parser: an anonymous
 * paper form cannot be accounted for (ADR-0065).
 */
export async function importParticipantFeedback(
  caller: Person,
  input: NewFeedbackImport,
): Promise<ImportParticipantFeedbackResult> {
  requireGrant(caller, "Perjadin Editor");
  if (input.rows.length === 0) return { outcome: "no-rows" };
  const names = input.rows.map((row) => row.name.trim());
  if (names.some((name) => name === "")) {
    throw new Error(
      "A paper Participant Feedback row has a blank name. The parser refuses one before the " +
        "import is offered, so this is a bug in whoever called importParticipantFeedback.",
    );
  }

  return db.transaction(async (tx) => {
    const current = await lockedSession(tx, input.sessionId);
    if (!current) {
      throw new Error(
        `No Session has id ${input.sessionId}. Detail Sesi 404s on an unknown id before offering ` +
          "the import, so this is a bug or a hand-edited request.",
      );
    }
    if (current.mode === "online" || current.perjadinId === null) {
      return { outcome: "session-online" };
    }
    if (current.status !== "delivered") return { outcome: "session-not-delivered" };

    const [existing] = await tx
      .select({ id: participantFeedbackImport.id })
      .from(participantFeedbackImport)
      .where(
        and(
          eq(participantFeedbackImport.sessionId, input.sessionId),
          eq(participantFeedbackImport.fileSha256, input.fileSha256),
        ),
      );
    if (existing) return { outcome: "duplicate-file" };

    const [batch] = await tx
      .insert(participantFeedbackImport)
      .values({
        sessionId: input.sessionId,
        participantType: input.participantType,
        fileName: input.fileName,
        fileSha256: input.fileSha256,
        rowCount: input.rows.length,
        importedByPersonId: caller.id,
      })
      .returning({ id: participantFeedbackImport.id });
    const importId = batch!.id;

    await tx.insert(participantFeedback).values(
      input.rows.map((row, index) => ({
        sessionId: input.sessionId,
        classKind: STORED_CLASS[input.participantType],
        name: names[index]!,
        handsOnRbl: row.ratings.hands_on_rbl,
        materials: row.ratings.materials,
        instructor: row.ratings.instructor,
        relevance: row.ratings.relevance,
        handsOnRblComment: blankToNull(row.comments.hands_on_rbl),
        materialsComment: blankToNull(row.comments.materials),
        instructorComment: blankToNull(row.comments.instructor),
        relevanceComment: blankToNull(row.comments.relevance),
        knowledgeGain: blankToNull(row.answers.knowledgeGain),
        suggestions: blankToNull(row.answers.suggestions),
        submittedAt: current.endsAt,
        source: "paper" as const,
        importId,
      })),
    );

    await logActivity(tx, caller, current.perjadinId, {
      action: "feedback_imported",
      details: await logDetails(current, {
        id: importId,
        participantType: input.participantType,
        fileName: input.fileName,
        rowCount: input.rows.length,
      }),
    });

    return { outcome: "imported", importId, rowCount: input.rows.length };
  });
}

/**
 * **Delete one Feedback Import and every row it brought in** (`on delete cascade`), logged in the
 * same transaction. Deleting frees the file's hash, so a corrected file — or the same one — can be
 * imported again. An id naming no import is `not-found`.
 */
export async function deleteFeedbackImport(
  caller: Person,
  importId: string,
): Promise<DeleteFeedbackImportResult> {
  requireGrant(caller, "Perjadin Editor");

  return db.transaction(async (tx) => {
    const [batch] = await tx
      .select({
        id: participantFeedbackImport.id,
        sessionId: participantFeedbackImport.sessionId,
        participantType: participantFeedbackImport.participantType,
        fileName: participantFeedbackImport.fileName,
        rowCount: participantFeedbackImport.rowCount,
      })
      .from(participantFeedbackImport)
      .where(sql`${participantFeedbackImport.id}::text = ${importId}`)
      .for("update");
    if (!batch) return { outcome: "not-found" };

    const current = await lockedSession(tx, batch.sessionId);
    // An import is only ever written onto an offline Session, which always has a Perjadin.
    if (!current?.perjadinId) {
      throw new Error(
        `Feedback Import ${batch.id} is on Session ${batch.sessionId}, which has no Perjadin.`,
      );
    }

    await tx.delete(participantFeedbackImport).where(eq(participantFeedbackImport.id, batch.id));

    await logActivity(tx, caller, current.perjadinId, {
      action: "feedback_import_deleted",
      details: await logDetails(current, batch),
    });

    return { outcome: "deleted" };
  });
}

/**
 * **Has this exact file already been imported onto this Session?** Detail Sesi's preview asks before
 * parsing (#584), so a re-upload is refused before anyone reads its rows. Advisory only: the import
 * itself checks again under the Session's lock, and the unique index is the last word.
 */
export async function isFeedbackFileImported(
  caller: Person,
  sessionId: string,
  fileSha256: string,
): Promise<boolean> {
  requireGrant(caller, "Perjadin Editor");

  const [found] = await db
    .select({ id: participantFeedbackImport.id })
    .from(participantFeedbackImport)
    .where(
      and(
        eq(participantFeedbackImport.sessionId, sessionId),
        eq(participantFeedbackImport.fileSha256, fileSha256),
      ),
    )
    .limit(1);
  return found !== undefined;
}

/**
 * **A Session's Feedback Imports, newest first** — what Detail Sesi lists (#584). Perjadin Editor or
 * Administrator only: provenance is shown to no one else (ADR-0065).
 */
export async function feedbackImportsForSession(
  caller: Person,
  sessionId: string,
): Promise<FeedbackImportSummary[]> {
  requireGrant(caller, "Perjadin Editor");

  return db
    .select({
      id: participantFeedbackImport.id,
      fileName: participantFeedbackImport.fileName,
      participantType: participantFeedbackImport.participantType,
      rowCount: participantFeedbackImport.rowCount,
      importedByName: person.fullName,
      importedAt: participantFeedbackImport.importedAt,
    })
    .from(participantFeedbackImport)
    .innerJoin(person, eq(person.id, participantFeedbackImport.importedByPersonId))
    .where(eq(participantFeedbackImport.sessionId, sessionId))
    .orderBy(desc(participantFeedbackImport.importedAt), desc(participantFeedbackImport.id));
}
