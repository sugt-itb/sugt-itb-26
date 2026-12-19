import { asc, eq } from "drizzle-orm";

import { db } from "../client";
import { session } from "../schema/delivery";
import { province, school } from "../schema/reference";
import type { Person } from "./caller";
import type { SelectedSchool } from "./rosters";
import {
  isUnknownMaterialError,
  sessionMaterials,
  type SessionMaterialOption,
} from "./session-materials";
import { requireGrant, requireStaff } from "./staff-only";

/**
 * **Catat Sesi daring** — recording **one** online Session, for **one** School, as an event that has
 * **already happened** ([#70](https://github.com/mafiefa02/sugt/issues/70), #318). A third-party LMS
 * runs online delivery, so SUGT does not arrange an online Session and mark it delivered later — it
 * logs a Session that was delivered, in one step. The row is written **`status: 'delivered'`**
 * (#318, ADR-0036), collapsing the old arrange→deliver pair.
 *
 * Six of every ten Sessions are online and have no Perjadin, so this is the entry point for most of
 * the teaching in the Programme. An online Session carries **no PIC and no Stream** (#284, ADR-0035),
 * and its two Pengajar are **cohort-named columns** — one Siswa professor, one GTK-MS professor —
 * rather than a variable-length name list (#318, superseding ADR-0022).
 *
 * Staff-only, by the surface list rather than by ADR-0004 (see `./staff-only.ts`, which carries
 * both reasons). It matters more on a write than on a read: a Next.js layout does not run before
 * a Server Action, so `requireStaff` here is the only thing standing between a Teaching Team
 * member and a recorded Session. **It also needs the Daring Editor Grant** (ADR-0047): recording online
 * delivery is a deliberate choice of who does it, not every Staff member's.
 */

/**
 * What recording one online Session takes: a School, its date, its start and end time, and its two
 * cohort-named Pengajar. **No PIC, no Stream, no Peserta selector (#318): both cohorts are always
 * taught, one Pengajar each.**
 *
 * **`mode`, `perjadinId`, `status` and `cancelledReason` are absent by design** — there is no field
 * to set wrong. The write binds `mode = 'online'`, `status = 'delivered'` and no Perjadin, so
 * `session_offline_iff_perjadin` and `session_cancelled_iff_reason` are satisfied before a value is
 * bound.
 */
export type ArrangeOnlineSessionInput = {
  schoolId: string;
  /** `YYYY-MM-DD`. Must be today or in the past (#318) — an online Session is recorded after it happened. */
  heldOn: string;
  /**
   * Local wall-clock start time (`HH:MM`), always WIB for an online Session (#283) — the Zoom host is
   * in WIB, so the hour is a WIB wall-clock time nationally. `starts_at` is NOT NULL.
   */
  startsAt: string;
  /**
   * Local wall-clock end time (`HH:MM`), in the same zone as `startsAt`. Required for online at this
   * layer — the column is nullable so an offline row may omit it — and must be strictly after
   * `startsAt`, which the `session_ends_after_starts_check` CHECK backstops. `""` when the caller has
   * not chosen one; refused as `end-time-required`.
   */
  endsAt: string;
  /**
   * The Siswa Pengajar's name — one free-text name (#318), the online mirror of a Perjadin's
   * trip-scoped teacher names. Required; a blank one is refused as `pengajar-required`.
   */
  pengajarSiswaName: string;
  /** The GTK-MS Pengajar's name — one free-text name (#318). Required; blank is `pengajar-required`. */
  pengajarGtkMsName: string;
  /**
   * The Session's Materi (#592), a `session_material` id, or `null` for none. Optional in practice: a
   * Session may be recorded without one. An id naming no Materi is refused as `unknown-material`.
   */
  materialId: string | null;
};

/**
 * Why an online Session was not recorded.
 *
 * A refusal is a **user state**, not a bug, so it comes back as a value rather than a throw
 * ([#12](https://github.com/mafiefa02/sugt/issues/12)). `NotStaffError` and `NotGrantedError` are the
 * opposite case and still throw. **A date already holding a Session is not a refusal** (#531,
 * ADR-0058): a School may hold several online Sessions on one day, even at one start time.
 */
export type ArrangeOnlineSessionResult =
  | { outcome: "recorded"; sessionId: string }
  /**
   * A blank Siswa or GTK-MS Pengajar name. Both are required (#318); the not-null-for-online rule
   * lives at this layer (`session_online_pengajar_not_null` backstops it), so this is where a
   * hand-edited payload with a blank name is refused. The form guards both, so an ordinary submit
   * never reaches it.
   */
  | { outcome: "pengajar-required" }
  | { outcome: "end-time-required" }
  /** `ends_at` was not strictly after `starts_at` — the app-layer half of `session_ends_after_starts_check`. */
  | { outcome: "end-before-start" }
  /** `held_on` was in the future — an online Session is recorded after it happened (#318). */
  | { outcome: "future-date"; today: string }
  /**
   * `materialId` names no Materi (#592): a hand-edited request, or a Materi an Administrator deleted
   * after the form loaded it. Read off `session_material_fk`, not checked beforehand.
   */
  | { outcome: "unknown-material" };

/**
 * Today's date in **WIB** (`YYYY-MM-DD`) — the Programme's zone, the one an online Session's `held_on`
 * is a calendar day in. A future-date guard read in UTC would flip up to seven hours early against a
 * WIB date, so the "no future dates" rule is measured in the same zone the date is written in.
 */
function wibToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

/**
 * Record one delivered online Session. A single insert now (#318) — no side table to write, so no
 * transaction: the two Pengajar are columns on the row. Nothing guards against an accidental
 * duplicate (#531, ADR-0058); it counts as delivered until `deleteOnlineSession` removes it.
 */
export async function arrangeOnlineSession(
  caller: Person,
  input: ArrangeOnlineSessionInput,
): Promise<ArrangeOnlineSessionResult> {
  requireStaff(caller);
  // Recording an online Session needs the Daring Editor Grant (ADR-0047).
  // `requireStaff` stays first, so a Pimpinan is refused as non-Staff.
  requireGrant(caller, "Daring Editor");

  // Both Pengajar are required (#318); trimmed here so a name of spaces reads as blank. The
  // not-null-for-online CHECK is the backstop — this gives a value the form renders instead.
  const pengajarSiswaName = input.pengajarSiswaName.trim();
  const pengajarGtkMsName = input.pengajarGtkMsName.trim();
  if (pengajarSiswaName === "" || pengajarGtkMsName === "") return { outcome: "pengajar-required" };

  // `starts_at`/`ends_at` are both zero-padded `HH:MM`, so a lexicographic compare is chronological.
  // The `session_ends_after_starts_check` CHECK is the backstop; refusing here gives a value the form
  // can render rather than a thrown constraint.
  if (input.endsAt === "") return { outcome: "end-time-required" };
  if (input.endsAt <= input.startsAt) return { outcome: "end-before-start" };

  // No future dates (#318): an online Session is recorded after it happened. Measured in WIB, the
  // zone `held_on` is a day in. The form caps its date input at today too; this catches a
  // hand-edited payload.
  const today = wibToday();
  if (input.heldOn > today) return { outcome: "future-date", today };

  try {
    const [created] = await db
      .insert(session)
      .values({
        schoolId: input.schoolId,
        mode: "online",
        status: "delivered",
        heldOn: input.heldOn,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        pengajarSiswaName,
        pengajarGtkMsName,
        materialId: input.materialId,
      })
      .returning({ id: session.id });

    return { outcome: "recorded", sessionId: created!.id };
  } catch (error) {
    if (isUnknownMaterialError(error)) return { outcome: "unknown-material" };
    throw error;
  }
}

/** A School the screen can arrange a Session at, as a picker or a heading names it. */
export type SchoolOption = SelectedSchool;

/**
 * The columns a `SchoolOption` renders, selected the same way by both reads below. `timeZone` comes
 * from the School's Province, so both reads join `province` on `province.code = school.province_code`
 * (#165) — the form labels its time input with the zone the moment a School is picked.
 */
const SCHOOL_OPTION_COLUMNS = {
  id: school.id,
  name: school.name,
  kabupatenKota: school.kabupatenKota,
  timeZone: province.timeZone,
};

/**
 * What the standalone screen renders before anything is written: every School for the picker. **No
 * Staff roster any more (#284): an online Session has no PIC, so there is no person to pick.** Its
 * Pengajar are session-scoped free-text names typed on the form, never People chosen from a list.
 */
export type ArrangeOnlineSessionForm = {
  /** Every School, in name order, for the picker the standalone screen leads with. */
  schools: SchoolOption[];
  /** Every Materi, for the optional Materi picker (#593). */
  materials: SessionMaterialOption[];
};

/** Every School, in name order, for the standalone screen's School picker. */
async function pickableSchools(): Promise<SchoolOption[]> {
  return db
    .select(SCHOOL_OPTION_COLUMNS)
    .from(school)
    .innerJoin(province, eq(province.code, school.provinceCode))
    .orderBy(asc(school.name));
}

/**
 * The standalone screen's payload: the Schools to pick from. Daring Editor-only (ADR-0047), like the write it
 * feeds, so a caller without the Grant reaching the URL directly is refused server-side (a 403) rather
 * than shown a form.
 */
export async function arrangeOnlineSessionForm(caller: Person): Promise<ArrangeOnlineSessionForm> {
  requireStaff(caller);
  // Recording an online Session needs the Daring Editor Grant (ADR-0047).
  // `requireStaff` stays first, so a Pimpinan is refused as non-Staff.
  requireGrant(caller, "Daring Editor");

  const [schools, materials] = await Promise.all([pickableSchools(), sessionMaterials(caller)]);

  return { schools, materials };
}

/** What the Detail Sekolah entry point renders: the one School it is on. */
export type ArrangeOnlineSessionAt = {
  school: SchoolOption;
  /** Every Materi, for the optional Materi picker (#593). */
  materials: SessionMaterialOption[];
};

/**
 * The second entry point, on Detail Sekolah — where you already are when thinking about one
 * School. Keyed on the School's `slug`, the way that page is. Daring Editor-only (ADR-0047), so Detail
 * Sekolah calls it only for a Daring Editor and renders the affordance only when it returns; `null` when the
 * slug names no School, which its caller has already ruled out but which this read does not
 * assume.
 */
export async function arrangeOnlineSessionAt(
  caller: Person,
  slug: string,
): Promise<ArrangeOnlineSessionAt | null> {
  requireStaff(caller);
  // The embedded form's read is Daring Editor-only like the write it feeds (ADR-0047).
  requireGrant(caller, "Daring Editor");

  const [[row], materials] = await Promise.all([
    db
      .select(SCHOOL_OPTION_COLUMNS)
      .from(school)
      .innerJoin(province, eq(province.code, school.provinceCode))
      .where(eq(school.slug, slug)),
    sessionMaterials(caller),
  ]);
  if (!row) return null;

  return { school: row, materials };
}
