import { and, asc, count, eq, ne, sql } from "drizzle-orm";

import { db } from "../client";
import { session, sessionMaterial } from "../schema/delivery";
import type { Person } from "./caller";
import { requireGrant, requireStaff } from "./staff-only";

/**
 * **Session Material** (#592), shown as _Materi_: the one shared list an online Session's Materi is
 * picked from. Reading it is open to anyone signed in, like every online Session field (ADR-0004).
 * Adding to it needs the Daring Editor Grant (ADR-0047), which an Administrator holds implicitly.
 *
 * Renaming and deleting one is an Administrator's alone (#594), on `/pengaturan`.
 *
 * Nothing here writes the Activity Log: online Sessions are not logged, and neither is their Materi.
 */

/** One Materi, as the picker lists it. */
export type SessionMaterialOption = {
  id: string;
  name: string;
};

/**
 * Every Materi, in name order regardless of case, so "aljabar" does not sort after "Zoologi". Open to
 * anyone signed in, so the caller is taken only to keep the shape every reader has.
 */
export async function sessionMaterials(_caller: Person): Promise<SessionMaterialOption[]> {
  return db
    .select({ id: sessionMaterial.id, name: sessionMaterial.name })
    .from(sessionMaterial)
    .orderBy(asc(sql`lower(${sessionMaterial.name})`), asc(sessionMaterial.id));
}

/**
 * What adding a Materi came to. `exists` is not a refusal: the picker selects the Materi that
 * already has that name, so typing "literasi data" when "Literasi Data" exists picks it.
 */
export type CreateSessionMaterialResult =
  | { kind: "created"; id: string; name: string }
  | { kind: "exists"; id: string; name: string }
  /** The name was empty, or only spaces. */
  | { kind: "blank" };

/** The name of the constraint that refused a write, read from both places a driver may put it. */
function constraintOf(error: unknown): string | null {
  const wrapped = error as { constraint_name?: string; cause?: { constraint_name?: string } };
  return wrapped.cause?.constraint_name ?? wrapped.constraint_name ?? null;
}

/** The Materi whose name matches, regardless of case, or `null`. */
async function materialNamed(name: string): Promise<SessionMaterialOption | null> {
  const [row] = await db
    .select({ id: sessionMaterial.id, name: sessionMaterial.name })
    .from(sessionMaterial)
    .where(eq(sql`lower(${sessionMaterial.name})`, sql`lower(${name})`));
  return row ?? null;
}

/**
 * Add one Materi to the shared list. Daring Editor-only (ADR-0047), checked here rather than on the
 * page, because a Server Action runs without the layout.
 *
 * The name is trimmed first; `session_material_name_check` refuses an untrimmed one, so this is
 * what makes " Literasi Data " a valid input. A name that already exists in any case comes back as
 * `exists`. The look-up handles the common case, and the caught unique violation handles two
 * people adding the same name at once.
 */
export async function createSessionMaterial(
  caller: Person,
  name: string,
): Promise<CreateSessionMaterialResult> {
  requireStaff(caller);
  requireGrant(caller, "Daring Editor");

  const trimmed = name.trim();
  if (trimmed === "") return { kind: "blank" };

  const existing = await materialNamed(trimmed);
  if (existing) return { kind: "exists", ...existing };

  try {
    const [created] = await db
      .insert(sessionMaterial)
      .values({ name: trimmed })
      .returning({ id: sessionMaterial.id, name: sessionMaterial.name });
    return { kind: "created", ...created! };
  } catch (error) {
    if (constraintOf(error) !== "session_material_name_lower_unique") throw error;
    const winner = await materialNamed(trimmed);
    if (!winner) throw error;
    return { kind: "exists", ...winner };
  }
}

/**
 * Whether a write was refused because its `materialId` names no Materi, read off the
 * `session_material_fk` violation. Shared by the arrange and update writes, which turn it into an
 * `unknown-material` outcome. The violation itself is the check, so a Materi deleted between the
 * picker loading and the submit is caught too.
 */
export function isUnknownMaterialError(error: unknown): boolean {
  return constraintOf(error) === "session_material_fk";
}

/** One Materi as `/pengaturan` lists it (#594): with how many Sessions use it. */
export type SessionMaterialUsage = {
  id: string;
  name: string;
  /** Sessions whose `material_id` is this Materi. Above zero, it cannot be deleted. */
  sessionCount: number;
};

/** How many Sessions use the Materi. `session_material_id_idx` serves the lookup. */
async function sessionsUsing(materialId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(session)
    .where(eq(session.materialId, materialId));
  return row!.n;
}

/**
 * Every Materi with its Session count, in name order regardless of case, for `/pengaturan`'s Materi
 * Sesi Daring section. Administrator-only (#594), like the page.
 */
export async function sessionMaterialsWithUsage(caller: Person): Promise<SessionMaterialUsage[]> {
  requireStaff(caller);
  requireGrant(caller, "Administrator");

  return db
    .select({
      id: sessionMaterial.id,
      name: sessionMaterial.name,
      sessionCount: count(session.id),
    })
    .from(sessionMaterial)
    .leftJoin(session, eq(session.materialId, sessionMaterial.id))
    .groupBy(sessionMaterial.id)
    .orderBy(asc(sql`lower(${sessionMaterial.name})`), asc(sessionMaterial.id));
}

/** What renaming a Materi came to. */
export type RenameSessionMaterialResult =
  | { outcome: "renamed"; name: string }
  /** The new name was empty, or only spaces. */
  | { outcome: "blank" }
  /** Another Materi already has that name, regardless of case. There is no merge. */
  | { outcome: "duplicate"; name: string }
  /** No Materi has that id: a stale page, or another Administrator deleted it. */
  | { outcome: "not-found" };

/** Another Materi than `exceptId` whose name matches, regardless of case. */
async function otherMaterialNamed(name: string, exceptId: string) {
  const [row] = await db
    .select({ name: sessionMaterial.name })
    .from(sessionMaterial)
    .where(
      and(
        eq(sql`lower(${sessionMaterial.name})`, sql`lower(${name})`),
        ne(sessionMaterial.id, exceptId),
      ),
    );
  return row ?? null;
}

/**
 * Rename one Materi (#594). Administrator-only. Every Session that uses it, past ones included, shows
 * the new name at once, because a Session points at the Materi rather than copying its name.
 *
 * The rules are #592's: trimmed, not empty, unique regardless of case. A clash names the other
 * Materi. Changing only the case of a Materi's own name is allowed. The look-up handles the common
 * case, and the caught unique violation handles a clash that lands between the look-up and the write.
 */
export async function renameSessionMaterial(
  caller: Person,
  id: string,
  name: string,
): Promise<RenameSessionMaterialResult> {
  requireStaff(caller);
  requireGrant(caller, "Administrator");

  const trimmed = name.trim();
  if (trimmed === "") return { outcome: "blank" };

  const clash = await otherMaterialNamed(trimmed, id);
  if (clash) return { outcome: "duplicate", name: clash.name };

  try {
    const [renamed] = await db
      .update(sessionMaterial)
      .set({ name: trimmed })
      .where(eq(sessionMaterial.id, id))
      .returning({ name: sessionMaterial.name });
    return renamed ? { outcome: "renamed", name: renamed.name } : { outcome: "not-found" };
  } catch (error) {
    if (constraintOf(error) !== "session_material_name_lower_unique") throw error;
    const winner = await otherMaterialNamed(trimmed, id);
    if (!winner) throw error;
    return { outcome: "duplicate", name: winner.name };
  }
}

/** What deleting a Materi came to. */
export type DeleteSessionMaterialResult =
  | { outcome: "deleted" }
  /** Sessions still use it, so `session_material_fk` (`on delete restrict`) keeps it. */
  | { outcome: "in-use"; sessionCount: number }
  /** No Materi has that id: a stale page, or another Administrator deleted it first. */
  | { outcome: "not-found" };

/**
 * Hard-delete one Materi that no Session uses (#594). Administrator-only. A Materi in use is refused
 * with its count, read first for the sentence and read again when the restrict FK refuses a delete
 * that raced a Session being given this Materi.
 */
export async function deleteSessionMaterial(
  caller: Person,
  id: string,
): Promise<DeleteSessionMaterialResult> {
  requireStaff(caller);
  requireGrant(caller, "Administrator");

  const using = await sessionsUsing(id);
  if (using > 0) return { outcome: "in-use", sessionCount: using };

  try {
    const [deleted] = await db
      .delete(sessionMaterial)
      .where(eq(sessionMaterial.id, id))
      .returning({ id: sessionMaterial.id });
    return deleted ? { outcome: "deleted" } : { outcome: "not-found" };
  } catch (error) {
    // The restrict FK, seen from this side: a Session took this Materi after the count above.
    if (constraintOf(error) !== "session_material_fk") throw error;
    return { outcome: "in-use", sessionCount: await sessionsUsing(id) };
  }
}
