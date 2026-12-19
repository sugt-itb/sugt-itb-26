import { asc, eq, sql } from "drizzle-orm";

import { db } from "../client";
import { sessionMaterial } from "../schema/delivery";
import type { Person } from "./caller";
import { requireGrant, requireStaff } from "./staff-only";

/**
 * **Session Material** (#592), shown as _Materi_: the one shared list an online Session's Materi is
 * picked from. Reading it is open to anyone signed in, like every online Session field (ADR-0004).
 * Adding to it needs the Daring Editor Grant (ADR-0047), which an Administrator holds implicitly.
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
