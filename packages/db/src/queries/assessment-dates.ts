import type { AssessmentKind, Stream } from "@sugt/domain";
import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "../client";
import { assessmentDate } from "../schema/monitoring";
import { school } from "../schema/reference";
import type { Person } from "./caller";
import { requireGrant } from "./staff-only";

/**
 * **Assessment Dates — the data layer** (#626,
 * [ADR-0068](../../../../docs/adr/0068-kalender-reads-the-apps-own-data.md)): the days on which a
 * School has its Pretest or Posttest, per Stream.
 *
 * **Independent of `./assessment-completion.ts`.** Setting a date ticks no box, ticking needs no date,
 * and no progress figure reads this table.
 *
 * **Reading is open** to any signed-in Person, a Pimpinan included. **The write opens with
 * `requireGrant(caller, "Daring Editor")`**, as ticking a box does. Neither is written to the Activity
 * Log, which covers Perjadin only.
 */

/** One day on which a School has one test for one Stream. `heldOn` is `YYYY-MM-DD`. */
export type AssessmentDate = {
  schoolId: string;
  kind: AssessmentKind;
  stream: Stream;
  heldOn: string;
};

/** Every Assessment Date, ordered by School, kind, Stream and then day. */
export async function assessmentDates(_caller: Person): Promise<AssessmentDate[]> {
  return db
    .select({
      schoolId: assessmentDate.schoolId,
      kind: assessmentDate.kind,
      stream: assessmentDate.stream,
      heldOn: assessmentDate.heldOn,
    })
    .from(assessmentDate)
    .orderBy(
      asc(assessmentDate.schoolId),
      asc(assessmentDate.kind),
      asc(assessmentDate.stream),
      asc(assessmentDate.heldOn),
    );
}

export type SetAssessmentDatesInput = {
  schoolId: string;
  kind: AssessmentKind;
  /** The whole list for this School and kind. A date it leaves out is removed. */
  dates: { stream: Stream; heldOn: string }[];
};

export type SetAssessmentDatesResult =
  | { outcome: "saved" }
  /** No School has this id, a malformed one included. */
  | { outcome: "no-such-school" }
  /** One of the dates is not a real `YYYY-MM-DD` day. Nothing was changed. */
  | { outcome: "invalid-date" };

/**
 * **Make one School's dates for one test exactly this list** — Daring Editor-guarded. A repeated date
 * is stored once and an empty list clears them. Any day is allowed, past or future. The other kind's
 * dates are never touched.
 *
 * The School's row is locked first, so two people saving at once take turns and the last save wins
 * whole. Without the lock each would delete only the rows it could see, and the two lists would mix.
 * `no key update` is the weakest lock that does this: it leaves alone the writes that only refer to
 * the School, such as adding a Session.
 */
export async function setAssessmentDates(
  caller: Person,
  { schoolId, kind, dates }: SetAssessmentDatesInput,
): Promise<SetAssessmentDatesResult> {
  requireGrant(caller, "Daring Editor");

  if (!dates.every(({ heldOn }) => isCalendarDay(heldOn))) return { outcome: "invalid-date" };

  return db.transaction(async (tx) => {
    // A text compare, so a malformed id is simply no School rather than a cast error.
    const [found] = await tx
      .select({ id: school.id })
      .from(school)
      .where(sql`${school.id}::text = ${schoolId}`)
      .for("no key update");
    if (!found) return { outcome: "no-such-school" };

    await tx
      .delete(assessmentDate)
      .where(and(eq(assessmentDate.schoolId, found.id), eq(assessmentDate.kind, kind)));
    if (dates.length > 0) {
      await tx
        .insert(assessmentDate)
        .values(dates.map(({ stream, heldOn }) => ({ schoolId: found.id, kind, stream, heldOn })))
        .onConflictDoNothing();
    }
    return { outcome: "saved" };
  });
}

/** Whether `value` is a real day written `YYYY-MM-DD`. Year 0000 is refused, as Postgres has none. */
function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const day = new Date(`${value}T00:00:00Z`);
  // `Date` rolls 30 February over into March, so a real day is one that reads back unchanged.
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}
