import type { AssessmentKind, SessionMode, Stream, TimeZone } from "@sugt/domain";
import { eq, ne } from "drizzle-orm";

import { db } from "../client";
import { session } from "../schema/delivery";
import { assessmentDate } from "../schema/monitoring";
import { province, school } from "../schema/reference";
import type { Person } from "./caller";
import { sessionTimeZoneExpr } from "./session-time-zone";

/**
 * **The Kalender's payload** (#627,
 * [ADR-0068](../../../../docs/adr/0068-kalender-reads-the-apps-own-data.md)): every Session that is not
 * cancelled and every Assessment Date, each with its School's name.
 *
 * All of it at once, not a month: the screen pages through months without asking again, and the whole
 * Programme is a few hundred rows. In no order, because the screen orders each day by when its Sessions
 * actually start, which it works out from the time and the zone.
 *
 * Open to any signed-in Person, a Pimpinan included: this is delivery data (ADR-0004).
 */

/** One Session that is not cancelled. */
export type KalenderSession = {
  id: string;
  schoolName: string;
  mode: SessionMode;
  heldOn: string;
  startsAt: string;
  /** An online Session's end. Null on every offline one, which stores none. */
  endsAt: string | null;
  /** The zone both times are read in: the School's for an offline Session, WIB for an online one. */
  timeZone: TimeZone;
};

/** One Assessment Date with its School's name. */
export type KalenderAssessmentDate = {
  /** Tells apart two Schools of one name when a day's STEM and Research are merged. */
  schoolId: string;
  schoolName: string;
  kind: AssessmentKind;
  stream: Stream;
  heldOn: string;
};

export type KalenderData = {
  sessions: KalenderSession[];
  assessmentDates: KalenderAssessmentDate[];
};

/** Everything the Kalender shows, unordered. */
export async function kalenderData(_caller: Person): Promise<KalenderData> {
  const [sessions, assessmentDates] = await Promise.all([
    db
      .select({
        id: session.id,
        schoolName: school.name,
        mode: session.mode,
        heldOn: session.heldOn,
        startsAt: session.startsAt,
        endsAt: session.endsAt,
        timeZone: sessionTimeZoneExpr,
      })
      .from(session)
      .innerJoin(school, eq(school.id, session.schoolId))
      .innerJoin(province, eq(province.code, school.provinceCode))
      .where(ne(session.status, "cancelled")),
    db
      .select({
        schoolId: assessmentDate.schoolId,
        schoolName: school.name,
        kind: assessmentDate.kind,
        stream: assessmentDate.stream,
        heldOn: assessmentDate.heldOn,
      })
      .from(assessmentDate)
      .innerJoin(school, eq(school.id, assessmentDate.schoolId)),
  ]);
  return { sessions, assessmentDates };
}
