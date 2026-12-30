import { randomUUID } from "node:crypto";

import { db, schema } from "@sugt/db";
import type {
  ActivityLogAction,
  ClassKind,
  Grant,
  ParticipantFeedbackAspect,
  PerjadinAspect,
  PerjadinEvaluationRole,
  SessionStatus,
  Role,
  TimeZone,
  TransactionCategory,
  TransactionParticipantType,
} from "@sugt/domain";
import { eq, sql } from "drizzle-orm";

export type PersonFixture = {
  fullName: string;
  email: string;
  role: Role;
  active?: boolean;
};

/**
 * Put a Person on the invite list. A row **is** the invitation.
 *
 * The return carries `grants: []` on top of the row so a freshly-added Person is directly usable as
 * a query **caller** — the caller `Person` gained a `grants` axis (ADR-0028), and a Person just
 * added holds none. A test that needs a caller *with* grants resolves one through
 * `findActivePersonByEmail` after `addGrant`, which reads the real rows; this default is the empty
 * case every existing caller already was.
 */
export async function addPerson(fixture: PersonFixture) {
  const [person] = await db
    .insert(schema.person)
    .values({
      fullName: fixture.fullName,
      email: fixture.email,
      role: fixture.role,
      active: fixture.active ?? true,
    })
    .returning();
  return { ...person!, grants: [] as Grant[] };
}

/** Revoke a Person. One write — this is the whole revocation mechanism. */
export async function revokePerson(id: string) {
  await db.update(schema.person).set({ active: false }).where(eq(schema.person.id, id));
}

/**
 * Grant a Person a Grant directly — a `person_grant` row (ADR-0028). The Staff-only rule lives in
 * the guard and the assign path, not the FK, so this writes the row a test needs without going
 * through `assignGrant`; a test of the write path itself calls `assignGrant`.
 */
export async function addGrant(personId: string, grant: Grant) {
  await db.insert(schema.personGrant).values({ personId, grant }).onConflictDoNothing();
}

/**
 * The same Person holding `grant`, stored and on the caller — Perjadin Editor to plan a Perjadin,
 * Daring Editor to record, edit or delete an online Session (ADR-0047, ADR-0052).
 */
export async function withGrant<P extends { id: string; grants: Grant[] }>(
  person: P,
  grant: Grant,
): Promise<P> {
  await addGrant(person.id, grant);
  return { ...person, grants: [...person.grants, grant] };
}

/** Every `better_auth.user` row. The invite gate's job is to leave this empty. */
export async function authUsers() {
  return db.select().from(schema.user);
}

/** Every `better_auth.account` row: one per provider a sign-in identity has used. */
export async function authAccounts() {
  return db.select().from(schema.account);
}

/** Every `better_auth.session` row. */
export async function authSessions() {
  return db.select().from(schema.authSession);
}

/**
 * Reference data: a Province, then a Cluster, then Schools in it.
 *
 * **The test database has none of the real forty-seven.** `migrate-from-empty.ts`
 * applies the migrations and stops; `reference-data.sql` is a separate `db:seed`
 * against `$DIRECT_URL`. That is the right split — seeding the real roster here would
 * make every count assertion depend on a file nobody edits for a test — so a test
 * that needs Schools builds the handful it is about.
 */
export async function addProvince(code: string, name: string, timeZone: TimeZone = "WIB") {
  const [province] = await db
    .insert(schema.province)
    .values({ code, name, timeZone })
    .onConflictDoNothing()
    .returning();
  return province ?? { code, name, timeZone };
}

export type SubClusterFixture = { slug: string; name: string; clusterId: string };

/** A Sub-Cluster inside one Cluster. `addPerjadin` builds a throwaway one when given none. */
export async function addSubCluster(fixture: SubClusterFixture) {
  const [subCluster] = await db
    .insert(schema.subCluster)
    .values({ slug: fixture.slug, name: fixture.name, clusterId: fixture.clusterId })
    .returning();
  return subCluster!;
}

export type ClusterFixture = { slug: string; name: string; topic?: string; problem?: string };

export async function addCluster(fixture: ClusterFixture) {
  const [cluster] = await db
    .insert(schema.cluster)
    .values({
      slug: fixture.slug,
      name: fixture.name,
      topic: fixture.topic ?? "Mitigasi Bencana",
      problem: fixture.problem ?? "Peringatan dini banjir",
    })
    .returning();
  return cluster!;
}

export type SchoolFixture = {
  slug: string;
  name: string;
  clusterId: string;
  provinceCode: string;
  kabupatenKota?: string;
  /**
   * Every School belongs to exactly one Sub-Cluster (NOT NULL). A test that asserts on the
   * link supplies one; otherwise `addSchool` builds a throwaway Sub-Cluster in the School's
   * own Cluster, so the composite `(sub_cluster_id, cluster_id)` key still holds.
   */
  subClusterId?: string;
};

export async function addSchool(fixture: SchoolFixture) {
  const subClusterId =
    fixture.subClusterId ??
    (
      await addSubCluster({
        slug: `${fixture.slug}-kelompok`,
        name: `${fixture.name} Kelompok`,
        clusterId: fixture.clusterId,
      })
    ).id;
  const [school] = await db
    .insert(schema.school)
    .values({
      slug: fixture.slug,
      name: fixture.name,
      clusterId: fixture.clusterId,
      subClusterId,
      provinceCode: fixture.provinceCode,
      kabupatenKota: fixture.kabupatenKota ?? "Kota Bandung",
    })
    .returning();
  return school!;
}

export type SessionFixture = {
  schoolId: string;
  heldOn: string;
  /** Local wall-clock start time, in the School's Time Zone. Defaults to a mid-morning hour. */
  startsAt?: string;
  /**
   * Local wall-clock end time (#283). Defaults to one hour after `startsAt`, so it always satisfies
   * `session_ends_after_starts_check` whatever `startsAt` a test picks; overridable.
   */
  endsAt?: string;
  /** The Siswa cohort's Pengajar name (#318). Defaults to a placeholder; both are required for online. */
  pengajarSiswaName?: string;
  /** The GTK-MS cohort's Pengajar name (#318). Defaults to a placeholder; both are required for online. */
  pengajarGtkMsName?: string;
  status?: SessionStatus;
};

/** One hour after a `HH:MM` time, clamped so it never wraps past `23:59` — the fixture default end. */
function oneHourAfter(startsAt: string): string {
  const [hours, minutes] = startsAt.split(":");
  const hour = Math.min(Number(hours) + 1, 23);
  return `${String(hour).padStart(2, "0")}:${minutes}`;
}

/**
 * Ticks the first `count` of a School's four boxes for one assessment kind. All four is what earns
 * the School that kind's Kegiatan terlaksana unit (ADR-0031).
 */
export async function addAssessmentBoxes(
  schoolId: string,
  kind: "pretest" | "posttest",
  count: number = 4,
) {
  const boxes = [
    { stream: "STEM", participantType: "Siswa" },
    { stream: "STEM", participantType: "GTK-MS" },
    { stream: "Research", participantType: "Siswa" },
    { stream: "Research", participantType: "GTK-MS" },
  ] as const;
  await db
    .insert(schema.assessmentCompletion)
    .values(boxes.slice(0, count).map((box) => ({ schoolId, kind, ...box })));
}

/**
 * An **online** Session, which is the cheap one to build: `mode = 'online'` means no
 * Perjadin, so it needs nothing but a School. It carries **no PIC and no Stream (#284)** — a
 * third-party LMS runs online delivery — so it does not even need a Staff Person. The Perjadin CHECK
 * (`session_offline_iff_perjadin`) is an exact mirror — an offline Session has a Perjadin and an
 * online one has none — so an offline fixture would have to build a whole Perjadin first.
 *
 * A cancelled Session needs its reason in the same statement, by CHECK.
 */
export async function addSession(fixture: SessionFixture) {
  const status: SessionStatus = fixture.status ?? "arranged";
  const startsAt = fixture.startsAt ?? "09:00";
  const [session] = await db
    .insert(schema.session)
    .values({
      schoolId: fixture.schoolId,
      mode: "online",
      heldOn: fixture.heldOn,
      startsAt,
      endsAt: fixture.endsAt ?? oneHourAfter(startsAt),
      pengajarSiswaName: fixture.pengajarSiswaName ?? "Pengajar Siswa",
      pengajarGtkMsName: fixture.pengajarGtkMsName ?? "Pengajar GTK-MS",
      status,
      cancelledReason: status === "cancelled" ? "Sekolah meminta penjadwalan ulang" : null,
    })
    .returning();
  return session!;
}

/** One Materi on the shared list (#592), with a made-up name: this repository is public. */
export async function addSessionMaterial(name: string) {
  const [material] = await db.insert(schema.sessionMaterial).values({ name }).returning();
  return material!;
}

export type OfflineSessionFixture = {
  schoolId: string;
  heldOn: string;
  /**
   * Local wall-clock start time. Defaults to a mid-morning hour. Two offline Sessions at
   * *different* Schools on one Perjadin must differ here — the Group cannot be at two Schools at
   * once — but that rule now lives in the application (ADR-0019), not a unique index. What the DB
   * forbids is two live Sessions at the *same* School, date and time (ADR-0038).
   */
  startsAt?: string;
  status?: SessionStatus;
  /** The Perjadin the Session happens on. `addPerjadin` builds one. */
  perjadinId: string;
};

/**
 * An **offline** Session, which needs a Perjadin first — the two CHECKs are exact
 * mirrors, so `mode = 'offline'` and a null `perjadin_id` cannot coexist.
 *
 * A sibling of `addSession` rather than an option on it. The two differ in every
 * column that is not the School and the date, and a fixture that took either shape
 * would spend its body deciding which one it was.
 *
 * Keep `heldOn` inside the Perjadin's date range. Nothing enforces that here — the
 * rule is the application's, and `docs/data-model.md` lists it under what the database
 * does not hold — so a fixture outside the range would model a state the app exists to
 * prevent.
 */
export async function addOfflineSession(fixture: OfflineSessionFixture) {
  const status: SessionStatus = fixture.status ?? "arranged";
  const [session] = await db
    .insert(schema.session)
    .values({
      schoolId: fixture.schoolId,
      mode: "offline",
      heldOn: fixture.heldOn,
      startsAt: fixture.startsAt ?? "09:00",
      status,
      cancelledReason: status === "cancelled" ? "Sekolah meminta penjadwalan ulang" : null,
      perjadinId: fixture.perjadinId,
    })
    .returning();
  return session!;
}

/**
 * A School in the trip's own Sub-Cluster, with one offline Session on the trip — what puts it in
 * **the trip's Schools** (ADR-0044) unless `status` is `cancelled`. For the tests about a trip's
 * School line, Drive folder name and search, which care about the School's name and nothing else.
 */
export async function addSchoolOnTrip(fixture: {
  perjadin: { id: string; subClusterId: string; startsOn: string };
  name: string;
  status?: SessionStatus;
}) {
  const [subCluster] = await db
    .select({ clusterId: schema.subCluster.clusterId })
    .from(schema.subCluster)
    .where(eq(schema.subCluster.id, fixture.perjadin.subClusterId));
  await addProvince("JB", "Jawa Barat");
  const school = await addSchool({
    slug: `school-${randomUUID()}`,
    name: fixture.name,
    clusterId: subCluster!.clusterId,
    subClusterId: fixture.perjadin.subClusterId,
    provinceCode: "JB",
  });
  const session = await addOfflineSession({
    schoolId: school.id,
    heldOn: fixture.perjadin.startsOn,
    perjadinId: fixture.perjadin.id,
    status: fixture.status,
  });
  return { ...school, sessionId: session.id };
}

/**
 * A Rating that is comfortably above `CONCERN_AT_OR_BELOW`, so a fixture reaches the
 * concerns list only where it says so. Every Rating column is NOT NULL, so each of the
 * three record fixtures below fills its whole rubric and takes overrides for the
 * Aspects a test is actually about.
 */
const FINE = 9;

/** Whether a filed record owes an explanation, which is a CHECK on two of the three tables. */
const needsProse = (ratings: number[]) => Math.min(...ratings) <= 7;

const WENT_WRONG = "Proyektor mati sepanjang sesi";

// No `addClassRecord` here any more. `class_record.filed_by_role` is pinned to `'Teaching Team'`
// by its composite foreign key into `person (id, role)`, and T3 (#153) retired that Role — no
// Person can be Teaching Team, so no Class Record can ever be filed. Class Records are deferred
// for both modes; the table survives only as the dead surface the `concerns` union still reads
// (and now finds empty). The other record fixtures below stay: their filers are Staff.

export type SessionRecordFixture = {
  sessionId: string;
  /** The PIC, who is Staff. The mirror composite foreign key refuses a professor. */
  filedByPersonId: string;
  ratings?: Partial<
    Record<"facilities" | "turnout" | "schoolSupport" | "timing" | "coordination", number>
  >;
};

/** What the PIC says about the visit as a whole. Five Aspects, none about teaching. */
export async function addSessionRecord(fixture: SessionRecordFixture) {
  const ratings = {
    facilities: FINE,
    turnout: FINE,
    schoolSupport: FINE,
    timing: FINE,
    coordination: FINE,
    ...fixture.ratings,
  };
  const [record] = await db
    .insert(schema.sessionRecord)
    .values({
      sessionId: fixture.sessionId,
      filedByPersonId: fixture.filedByPersonId,
      filedByRole: "Staff",
      ...ratings,
      problems: needsProse(Object.values(ratings)) ? WENT_WRONG : null,
    })
    .returning();
  return record!;
}

export type ParticipantFeedbackFixture = {
  sessionId: string;
  classKind: ClassKind;
  name?: string;
  /** Optional comment per Aspect, as the form is — a Participant owes no prose. Null by default. */
  comments?: Partial<Record<ParticipantFeedbackAspect, string>>;
  /** The three every Class has default to a fine Rating; `handsOnRbl` (Siswa only, #446) to none. */
  ratings?: Partial<Record<"materials" | "instructor" | "relevance", number>> & {
    handsOnRbl?: number | null;
  };
  /** The two written answers (#446). Null by default. */
  knowledgeGain?: string;
  suggestions?: string;
  /**
   * When it was submitted. Defaults to the schema's `now()`. The Feedback list orders on this
   * and pages by it, so a test that asserts on the order supplies distinct values; existing
   * callers pass none and keep the default.
   */
  submittedAt?: Date;
};

/**
 * What one Participant says about the Class they sat in. Three Aspects, no Person and
 * **no elaboration rule** — a Participant owes nothing — which makes this the cheapest
 * way to put a low Rating on a Session.
 */
export async function addParticipantFeedback(fixture: ParticipantFeedbackFixture) {
  const [feedback] = await db
    .insert(schema.participantFeedback)
    .values({
      sessionId: fixture.sessionId,
      classKind: fixture.classKind,
      name: fixture.name ?? "Siti",
      handsOnRblComment: fixture.comments?.hands_on_rbl ?? null,
      materialsComment: fixture.comments?.materials ?? null,
      instructorComment: fixture.comments?.instructor ?? null,
      relevanceComment: fixture.comments?.relevance ?? null,
      materials: FINE,
      instructor: FINE,
      relevance: FINE,
      ...fixture.ratings,
      knowledgeGain: fixture.knowledgeGain ?? null,
      suggestions: fixture.suggestions ?? null,
      ...(fixture.submittedAt ? { submittedAt: fixture.submittedAt } : {}),
    })
    .returning();
  return feedback!;
}

export type PerjadinEvaluationFixture = {
  perjadinId: string;
  /**
   * The self-declared filer (ADR-0024). `filed_by_role` is one of `PERJADIN_EVALUATION_ROLES` and
   * `filed_by_name` is free text — neither references `person` any more. Both default so a test
   * that does not care about identity stays terse.
   */
  role?: PerjadinEvaluationRole;
  name?: string;
  /** Nullable — pass `null` for a day trip with no hotel. Defaults to a fine Rating. */
  lodging?: number | null;
  ratings?: Partial<Record<"transport" | "meals" | "punctuality", number>>;
  /**
   * Nullable, and null by default: the default filer is a Pendamping, who is not asked it, and every
   * evaluation filed before #481 holds a null too (ADR-0054). Give one with a Narasumber or Pimpinan.
   */
  pendampingSupport?: number | null;
  /**
   * Optional Komentar per Aspect, as the form is (#163). A low Aspect with none supplied gets
   * `WENT_WRONG` on its OWN comment so `perjadin_evaluation_low_rating_needs_prose` is satisfied —
   * so a caller passing FINE Ratings needs no comments at all.
   */
  comments?: Partial<Record<PerjadinAspect, string>>;
  /**
   * When it was filed. Defaults to the schema's `now()`. The Feedback list's Perjadin tab orders on
   * this and pages by it, so a test that asserts on the order supplies distinct values; existing
   * callers pass none and keep the default.
   */
  createdAt?: Date;
};

/**
 * How the trip went. Five Aspects, `lodging` and `pendamping_support` nullable, the elaboration rule
 * per-Aspect.
 */
export async function addPerjadinEvaluation(fixture: PerjadinEvaluationFixture) {
  const ratings = { transport: FINE, meals: FINE, punctuality: FINE, ...fixture.ratings };
  const lodging = fixture.lodging === undefined ? FINE : fixture.lodging;
  const pendampingSupport = fixture.pendampingSupport ?? null;
  const ratingByAspect: Record<PerjadinAspect, number | null> = {
    lodging,
    ...ratings,
    pendamping_support: pendampingSupport,
  };
  // A low Aspect owes ITS OWN Komentar (#163) — fill it with WENT_WRONG unless the test supplied
  // one; a null (skipped or unasked) Rating is never low and needs none.
  const commentFor = (aspect: PerjadinAspect): string | null => {
    const supplied = fixture.comments?.[aspect];
    if (supplied !== undefined) return supplied;
    const rating = ratingByAspect[aspect];
    return rating !== null && needsProse([rating]) ? WENT_WRONG : null;
  };
  const [evaluation] = await db
    .insert(schema.perjadinEvaluation)
    .values({
      perjadinId: fixture.perjadinId,
      filedByRole: fixture.role ?? "Pendamping",
      filedByName: fixture.name ?? "Dewi Lestari",
      lodging,
      ...ratings,
      pendampingSupport,
      lodgingComment: commentFor("lodging"),
      transportComment: commentFor("transport"),
      mealsComment: commentFor("meals"),
      punctualityComment: commentFor("punctuality"),
      pendampingSupportComment: commentFor("pendamping_support"),
      ...(fixture.createdAt ? { createdAt: fixture.createdAt } : {}),
    })
    .returning();
  return evaluation!;
}

export type PerjadinFeedbackTokenFixture = {
  perjadinId: string;
  /** Any signed-in Person issued it. `perjadin_feedback_token.issued_by_person_id` references one. */
  issuedByPersonId: string;
  /** Defaults to a fresh random token. Pass one to drive the resolver at a known value. */
  token?: string;
  /**
   * When the token was issued. Defaults to the schema's `now()`. Pass a past `Date` for a link
   * printed long ago — it still resolves (ADR-0049) — or to decide which of several links on one
   * trip is the original that issuing returns.
   */
  issuedAt?: Date;
};

/**
 * One of a Perjadin's feedback links — the link's target (ADR-0024). The token is the key, so a
 * second one for the same trip is a second link beside the first, as `db:reattach-links` adds; it
 * never replaces it (ADR-0049). The sibling of `addFeedbackToken`.
 */
export async function addPerjadinFeedbackToken(fixture: PerjadinFeedbackTokenFixture) {
  const [token] = await db
    .insert(schema.perjadinFeedbackToken)
    .values({
      perjadinId: fixture.perjadinId,
      token: fixture.token ?? randomUUID(),
      issuedByPersonId: fixture.issuedByPersonId,
      ...(fixture.issuedAt ? { issuedAt: fixture.issuedAt } : {}),
    })
    .returning();
  return token!;
}

export type FeedbackTokenFixture = {
  sessionId: string;
  /** Any signed-in Person issued it. `session_feedback_token.issued_by_person_id` references one. */
  issuedByPersonId: string;
  /** Defaults to a fresh random token. Pass one to drive the resolver at a known value. */
  token?: string;
  /**
   * When the token was issued. Defaults to the schema's `now()`. Pass a past `Date` for a link
   * printed long ago — it still resolves (ADR-0049) — or to decide which of several links on one
   * Session is the original that issuing returns.
   */
  issuedAt?: Date;
};

/**
 * One of a Session's feedback links — the QR's target. The token is the key, so a second one for
 * the same Session is a second link beside the first, as `db:reattach-links` adds; it never
 * replaces it (ADR-0049).
 */
export async function addFeedbackToken(fixture: FeedbackTokenFixture) {
  const [token] = await db
    .insert(schema.sessionFeedbackToken)
    .values({
      sessionId: fixture.sessionId,
      token: fixture.token ?? randomUUID(),
      issuedByPersonId: fixture.issuedByPersonId,
      ...(fixture.issuedAt ? { issuedAt: fixture.issuedAt } : {}),
    })
    .returning();
  return token!;
}

export type PerjadinFixture = {
  /**
   * The name of the throwaway Sub-Cluster built when `subClusterId` is absent — the first half of
   * the trip's name (ADR-0044). Ignored when a `subClusterId` is given.
   */
  subClusterName?: string;
  startsOn?: string;
  endsOn?: string;
  /**
   * Where the trip goes. A Perjadin needs one, so `addPerjadin` builds a throwaway Cluster
   * and Sub-Cluster when a test does not supply this — the Schools-belong-to-the-Sub-Cluster
   * rule is the application's, not the database's, so an unrelated Sub-Cluster is a legal row.
   */
  subClusterId?: string;
  /** Staff. They are the PIC and, by the deferred foreign key, a member of their own Group. */
  picPersonId: string;
};

/**
 * A Perjadin and its Group, **in one transaction** — which is not a stylistic choice.
 * `perjadin_pic_is_a_group_member` is `DEFERRABLE INITIALLY DEFERRED` precisely
 * because neither row can go first: the Perjadin names its PIC, and the PIC's
 * membership row names the Perjadin. Checked at COMMIT the pair is consistent;
 * checked per statement no valid ordering exists, so two separate inserts fail.
 */
export async function addPerjadin(fixture: PerjadinFixture) {
  return db.transaction(async (tx) => {
    let subClusterId = fixture.subClusterId;
    if (!subClusterId) {
      const [cluster] = await tx
        .insert(schema.cluster)
        .values({
          slug: `cluster-${randomUUID()}`,
          name: "Cluster Perjalanan",
          topic: "Mitigasi Bencana",
          problem: "Peringatan dini banjir",
        })
        .returning();
      const [subCluster] = await tx
        .insert(schema.subCluster)
        .values({
          slug: `sub-cluster-${randomUUID()}`,
          name: fixture.subClusterName ?? "Kelompok Sekolah Bandung",
          clusterId: cluster!.id,
        })
        .returning();
      subClusterId = subCluster!.id;
    }

    const [perjadin] = await tx
      .insert(schema.perjadin)
      .values({
        subClusterId,
        startsOn: fixture.startsOn ?? "2026-09-01",
        endsOn: fixture.endsOn ?? "2026-09-03",
        picPersonId: fixture.picPersonId,
        picRole: "Staff",
      })
      .returning();

    // The Group is the PIC alone. T3 (#153) retired the Teaching Team Role and replaced
    // `group_member_stream_iff_teaching` with `group_member_stream_null` — every member is Staff
    // and no member carries a Stream — so there is no teacher row to add here. The online
    // Session's Pengajar are session-scoped free-text names on `session_teacher_name` (ADR-0022),
    // and an offline trip's teachers are trip-scoped names on `perjadin_teacher`; neither is a
    // Group member.
    await tx.insert(schema.groupMember).values({
      perjadinId: perjadin!.id,
      personId: fixture.picPersonId,
      role: "Staff",
      stream: null,
    });

    return perjadin!;
  });
}

/**
 * Record Pimpinan as attending one Session (#492) — record-only rows referencing real People of role
 * Pimpinan. The composite `session_pimpinan_is_pimpinan` FK refuses any id that is not a Pimpinan.
 * A trip's Pimpinan are derived from these, so this is how a test puts a Pimpinan on a trip.
 */
export async function addSessionPimpinan(sessionId: string, personIds: string[]) {
  await db
    .insert(schema.sessionPimpinan)
    .values(personIds.map((personId) => ({ sessionId, personId })));
}

/**
 * Add one Staff member to a Perjadin's Group — the way they come to write it (ADR-0048). The PIC is
 * already a member through `addPerjadin`.
 */
export async function addGroupMember(perjadinId: string, personId: string) {
  await db.insert(schema.groupMember).values({ perjadinId, personId, role: "Staff", stream: null });
}

export type TransactionFixture = {
  perjadinId: string;
  amountIdr: number;
  description?: string;
  spentOn?: string;
  category?: TransactionCategory;
  /** Which cohort the spend served. Required on the column; defaults to `Siswa`, overridable. */
  participantType?: TransactionParticipantType;
  createdByPersonId: string;
};

/**
 * One line item on a trip.
 *
 * The default category matches the default description — a taxi is
 * `Transport Lokal Dalam Provinsi` — so a test that cares about neither still reads as a
 * plausible row rather than as `Lainnya` standing in for "unset".
 */
export async function addTransaction(fixture: TransactionFixture) {
  const [transaction] = await db
    .insert(schema.transaction)
    .values({
      perjadinId: fixture.perjadinId,
      spentOn: fixture.spentOn ?? "2026-09-02",
      description: fixture.description ?? "Transport lokal",
      amountIdr: fixture.amountIdr,
      category: fixture.category ?? "Transport Lokal Dalam Provinsi",
      participantType: fixture.participantType ?? "Siswa",
      createdByPersonId: fixture.createdByPersonId,
    })
    .returning();
  return transaction!;
}

export type EvidenceFixture = {
  transactionId: string;
  uploadedByPersonId: string;
  /** A test supplies one only when it asserts on the value. */
  driveFileId?: string;
};

/**
 * One receipt against a line item.
 *
 * The bytes are not part of this: `drive_file_id` names a file in the company Drive and the row is
 * the only thing the query layer reads, so a unique string is all a test of the acquittal needs. A
 * test that needs the file itself lands it in a `FakeDrive` first (`support/drive.ts`).
 */
export async function addTransactionEvidence(fixture: EvidenceFixture) {
  const [evidence] = await db
    .insert(schema.transactionEvidence)
    .values({
      transactionId: fixture.transactionId,
      driveFileId: fixture.driveFileId ?? randomUUID(),
      contentType: "image/jpeg",
      byteSize: 120_000,
      uploadedByPersonId: fixture.uploadedByPersonId,
    })
    .returning();
  return evidence!;
}

export type ActivityLogFixture = {
  perjadinId: string;
  actorPersonId: string;
  actorEmail: string;
  action: ActivityLogAction;
  details: Record<string, unknown>;
  searchText?: string;
  occurredAt?: Date;
  backfilled?: boolean;
};

/**
 * One Activity Log entry, written directly so a test of `/log`'s read can choose when it happened.
 * A test of what a write logs calls the write instead.
 */
export async function addActivityLogEntry(fixture: ActivityLogFixture) {
  const [entry] = await db
    .insert(schema.activityLog)
    .values({
      perjadinId: fixture.perjadinId,
      actorPersonId: fixture.actorPersonId,
      actorEmail: fixture.actorEmail,
      action: fixture.action,
      details: fixture.details,
      searchText: fixture.searchText ?? "",
      backfilled: fixture.backfilled ?? false,
      ...(fixture.occurredAt ? { occurredAt: fixture.occurredAt } : {}),
    })
    .returning();
  return entry!;
}

/**
 * Each test starts from a known set of rows and leaves none behind.
 *
 * The list names the tables a fixture writes directly. Several of them are already
 * reachable by `cascade` from another entry — `school` from `cluster`, `transaction`
 * from `perjadin` — and they are named anyway, because a truncate list that reads as
 * "what the tests populate" survives a fixture being deleted, while one pruned to the
 * cascade minimum quietly stops covering a table the day its parent leaves.
 *
 * Every table a fixture writes is named here. `session_feedback_token` was the last one
 * `cascade` reached without a fixture of its own; `addFeedbackToken` now writes it, so it is
 * named below like `transaction_evidence` — a fixture writes it, so the rule above names it even
 * though `cascade` from `public."session"` already reaches it. A new table that nothing
 * references and no fixture writes needs no entry; one a fixture writes does. The other three
 * evaluation tables are named below because fixtures write them directly.
 *
 * `session_teacher_name` was **dropped in #318** and leaves this list with the table: an online
 * Session's two Pengajar are cohort-named columns on `session` itself now, not side-table rows, so
 * there is nothing to truncate. (Its predecessor `session_teacher` had already been dropped whole in
 * T3 (#153).) `perjadin_evaluation` is named even though no fixture writes one: the Perjadin
 * Evaluation write-path tests file them directly, and `cascade` from `public."perjadin"` reaches it,
 * so naming it is for that reason and not for a fixture.
 * `perjadin_document` and `perjadin_document_folder` are named for `perjadin_evaluation`'s reason:
 * the document tests write them directly, though `cascade` from `public."perjadin"` reaches both.
 * `perjadin_feedback_token` is named for the fixture reason `session_feedback_token` is:
 * `addPerjadinFeedbackToken` writes it (ADR-0024), even though `cascade` from `public."perjadin"`
 * already reaches it.
 *
 * `preparation_item` is named, and then refilled from `test_support`: `cascade` from `cluster` and
 * `perjadin` empties it anyway, and with it the items migration 0043 wrote, which every test should
 * see as a real database does. Its hides, wordings and ticks go with it by cascade.
 *
 * `public."session"` and `better_auth."session"` are both here and both qualified.
 * That collision is the whole reason Better Auth was given a Postgres schema of its
 * own — `session` is a teaching occasion at one School.
 */
export async function resetDatabase() {
  await db.execute(sql`
    truncate
      better_auth."user",
      better_auth."session",
      better_auth."account",
      better_auth."verification",
      public."person",
      public."person_grant",
      public."province",
      public."cluster",
      public."sub_cluster",
      public."school",
      public."session",
      public."session_material",
      public."class_record",
      public."session_record",
      public."participant_feedback",
      public."participant_feedback_import",
      public."session_feedback_token",
      public."perjadin_evaluation",
      public."perjadin_feedback_token",
      public."perjadin",
      public."group_member",
      public."transaction",
      public."transaction_evidence",
      public."assessment_completion",
      public."assessment_date",
      public."preparation_card",
      public."preparation_checklist_item",
      public."drive_connection",
      public."keuangan_source",
      public."activity_log",
      public."perjadin_document",
      public."perjadin_document_folder",
      public."preparation_item"
    restart identity cascade
  `);
  await db.execute(
    sql`insert into public."preparation_item" select * from test_support."preparation_item"`,
  );
}

/**
 * Which constraint refused a write, or `null` if nothing did.
 *
 * **Named rather than asserted as "it threw"**, because *some* constraint firing proves
 * nothing: the rows these tests insert satisfy several CHECKs and a composite foreign key
 * each, so a test that only knew it was rejected would pass against the wrong rule.
 *
 * **Two places to look, and both are needed.** Drizzle wraps a failed *statement*, so the
 * driver's error sits one level down under `cause`. A DEFERRED constraint fails at
 * **COMMIT** instead — which is not a statement — so that error arrives unwrapped. Reading
 * only `cause` makes a deferred refusal indistinguishable from no refusal at all, which is
 * a test that passes while proving the opposite of what it claims.
 */
export function constraintOf(error: unknown): string | null {
  const wrapped = error as { constraint_name?: string; cause?: { constraint_name?: string } };
  return wrapped.cause?.constraint_name ?? wrapped.constraint_name ?? null;
}

/** `constraintOf` against a write in flight: the name that refused it, or `null`. */
export async function refusedBy(write: Promise<unknown>): Promise<string | null> {
  return write.then(() => null, constraintOf);
}

/**
 * `offset` days from today **in WIB**, `YYYY-MM-DD` — the calendar every dated rule is reckoned in
 * (`todayInWib`), so a fixture on a boundary lands exactly on it. `en-CA` renders ISO.
 */
export function wibDaysFromToday(offset: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

/** The company's 14 Preparation Items (0043, ADR-0045), in order, word for word. */
export const COMPANY_PREPARATION_ITEMS = [
  "Pembagian keberangkatan/Pendamping",
  "Fiksasi Dosen/Narasumber oleh PIC Dosen",
  "Pembuatan grup koordinasi keberangkatan",
  "Fiksasi itinerary oleh Ibu Direktur",
  "Komunikasi dengan pihak sekolah oleh Pak Rahmat/Fandy di antaranya terkait kesiapan sekolah, fasilitas, dan lainnya",
  "Menginformasikan kepada Ketua Rombongan (Dosen) oleh Pak Rahmat/Fandy",
  "Itinerary disebarkan kepada dosen kelompok melalui Grup Keberangkatan",
  "Pemesanan Hotel",
  "Pemesanan Tiket Pesawat/Kereta/Travel",
  "Barang bawaan sudah aman (RBL/Modul)",
  "Kelengkapan dokumen sudah aman (SPPD dan Daftar Hadir Peserta/Pendamping/Narasumber)",
  "Uang pegangan konsumsi sudah diterima",
  "Kirim CV Narasumber ke pihak sekolah",
  "Drive dokumentasi kegiatan dan laporan keuangan harian berupa spreadsheet/lainnya beserta dengan drive upload bukti pembelian",
];

/** The six items 0043 retired, in their old order, for a Perjadin that ended before the cutover. */
export const RETIRED_PREPARATION_ITEMS = [
  "SK Perjalanan",
  "Tiket / transportasi PP",
  "Booking penginapan",
  "Konfirmasi dengan pihak transportasi lokal",
  "Konfirmasi dengan para Pendamping",
  "Narasumber sudah lengkap",
];
