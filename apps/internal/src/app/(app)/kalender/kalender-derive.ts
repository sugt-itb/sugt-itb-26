import { STREAM_DISPLAY } from "-/app/(app)/_assessment/assessment-derive";
import type { KalenderAssessmentDate, KalenderData, KalenderSession } from "@sugt/db/queries";
import {
  ASSESSMENT_KINDS,
  type AssessmentKind,
  formatSessionStartTimeWithWib,
  formatWallClockTime,
  sessionStartInWibMinutes,
  STREAMS,
  type Stream,
} from "@sugt/domain";

/**
 * **The Kalender's pure seam** (#627): the stored rows folded into what each day shows. No React, no
 * database, the same split `dashboard-derive.ts` follows.
 */

/** One activity on one day: a Session, or a School's Pretest or Posttest. */
export type KalenderEntry = {
  /** Unique within its day. */
  key: string;
  schoolName: string;
  /** What it is: `Sesi luring`, `Pretest STEM dan Riset`. */
  label: string;
  /** When it is, with its zone. Null for a test, which is stored by day alone. */
  time: string | null;
  /** The Session's page. Null for a test, which has none. */
  href: `/sesi/${string}` | `/sesi-daring/${string}` | null;
};

/** Each day's entries by ISO date (`YYYY-MM-DD`), in display order. A day with none has no key. */
export type KalenderSchedule = Record<string, KalenderEntry[]>;

const KIND_DISPLAY = { pretest: "Pretest", posttest: "Posttest" } as const satisfies Record<
  AssessmentKind,
  string
>;

/** An entry with what its place in the day depends on. */
type Placed = { entry: KalenderEntry; group: number; startsAt: number; id: string };

/** Sessions follow every kind of test. */
const SESSION_GROUP = ASSESSMENT_KINDS.length;

/**
 * Every day's entries: Pretest, then Posttest, then Sessions by when they actually start. Ties go by
 * School name, then id.
 *
 * Starts are compared in WIB but not wrapped at midnight, so 00:30 WIT — 22:30 WIB the evening before —
 * comes ahead of 00:30 WIB on the same date rather than at the end of the day.
 */
export function deriveKalender({ sessions, assessmentDates }: KalenderData): KalenderSchedule {
  const days: Record<string, Placed[]> = {};
  for (const session of sessions) (days[session.heldOn] ??= []).push(placeSession(session));
  for (const test of mergeStreams(assessmentDates))
    (days[test.heldOn] ??= []).push(placeTest(test));

  return Object.fromEntries(
    Object.entries(days).map(([date, placed]) => [
      date,
      placed.toSorted(compareInDay).map(({ entry }) => entry),
    ]),
  );
}

function compareInDay(a: Placed, b: Placed): number {
  return (
    a.group - b.group ||
    a.startsAt - b.startsAt ||
    a.entry.schoolName.localeCompare(b.entry.schoolName, "id") ||
    a.id.localeCompare(b.id)
  );
}

function placeSession(session: KalenderSession): Placed {
  const online = session.mode === "online";
  return {
    group: SESSION_GROUP,
    startsAt: sessionStartInWibMinutes(session.startsAt, session.timeZone),
    id: session.id,
    entry: {
      key: session.id,
      schoolName: session.schoolName,
      label: online ? "Sesi daring" : "Sesi luring",
      time: sessionTime(session),
      href: online ? `/sesi-daring/${session.id}` : `/sesi/${session.id}`,
    },
  };
}

/** `20:00–22:15 WIB` for a Session with an end, otherwise its start with the WIB equivalent. */
function sessionTime({ startsAt, endsAt, timeZone }: KalenderSession): string {
  return endsAt === null
    ? formatSessionStartTimeWithWib(startsAt, timeZone)
    : `${formatWallClockTime(startsAt)}–${formatWallClockTime(endsAt)} ${timeZone}`;
}

/** One School's one test on one day, with every Stream that has it. */
type MergedTest = Omit<KalenderAssessmentDate, "stream"> & { streams: Set<Stream> };

function mergeStreams(assessmentDates: readonly KalenderAssessmentDate[]): MergedTest[] {
  const tests = new Map<string, MergedTest>();
  for (const { stream, ...rest } of assessmentDates) {
    const key = `${rest.heldOn}|${rest.kind}|${rest.schoolId}`;
    const test = tests.get(key);
    if (test) test.streams.add(stream);
    else tests.set(key, { ...rest, streams: new Set([stream]) });
  }
  return [...tests.values()];
}

function placeTest({ schoolId, schoolName, kind, streams }: MergedTest): Placed {
  // Read off `STREAMS`, so the label always says STEM before Riset.
  const names = STREAMS.filter((stream) => streams.has(stream)).map((s) => STREAM_DISPLAY[s]);
  return {
    group: ASSESSMENT_KINDS.indexOf(kind),
    startsAt: 0,
    id: schoolId,
    entry: {
      key: `${kind}|${schoolId}`,
      schoolName,
      label: `${KIND_DISPLAY[kind]} ${names.join(" dan ")}`,
      time: null,
      href: null,
    },
  };
}
