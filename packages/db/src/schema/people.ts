import type { Grant, Role } from "@sugt/domain";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Identity. Better Auth's `user` is a sign-in credential; **`person` is the human**,
 * and every domain foreign key in this schema points at `person.id`.
 *
 * The reason is concrete: a Group is assembled when a Perjadin is planned, and a
 * professor may be named to it months before they first sign in. A domain that
 * FKs into `user` cannot express that.
 */

/**
 * `person` **is** the invite list. There is no separate invite table: a row here is
 * an invitation, and `active = false` is a revocation that preserves every
 * historical reference to that person.
 *
 * `unique (id, role)` looks pointless beside a primary key on `id`. It is not — it
 * is the target of the composite foreign keys elsewhere in this schema, and it is
 * what lets "the PIC is Staff" and "only Staff file Session Records" be declarative
 * constraints instead of triggers. **Do not drop it.**
 *
 * **A Person is now Staff OR Pimpinan** (#179). T3 (#153) had left `'Staff'` the only role
 * once `session_teacher` was dropped and the `Teaching Team` role retired; `person_role_check`
 * now widens to `role in ('Staff', 'Pimpinan')` to admit a second signed-in, read-only principal.
 * **Only that one CHECK widens.** The composite FKs behind the working positions —
 * `group_member`, `perjadin.pic` and `session_record` — each
 * still pin `role = 'Staff'`, so the widened role can never satisfy one: a Pimpinan is kept out of
 * every working position (Group member, PIC, Session-Record filer) by exactly those
 * untouched composite keys, which is what makes the role record-only (ADR-0025). `class_record`'s
 * composite FK still pins `'Teaching Team'` in the DDL, but that table is now dead (its FK is
 * unsatisfiable, Class Records deferred both modes), so nothing satisfies it. The other two are
 * `session_footage`'s uploader, pinned to `'Staff'`, and `session_pimpinan`, pinned to `'Pimpinan'`.
 *
 * None of these composite keys declares `on update`, so all default to `NO ACTION` —
 * which makes `role` **write-once** once a Person has been used anywhere. A wrong role is
 * corrected by revoking the row and creating a new Person, which is why
 * `person_email_key` is partial (`where active`) — see
 * `docs/adr/0013-people-are-added-in-the-tool-and-their-role-is-write-once.md`.
 */
export const person = pgTable(
  "person",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull(),
    // `person_role_check` names exactly the values `ROLES` holds — now `'Staff'` or `'Pimpinan'`
    // (#179: a second signed-in, read-only role; T3/#153 had retired `Teaching Team`). `$type` off
    // it replaces a hand-copied `ROLE_VALUES` array that nothing ever read.
    role: text("role").$type<Role>().notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("person_role_check", sql`${t.role} in ('Staff', 'Pimpinan')`),
    /**
     * Case-insensitive, and **partial**: at most one *active* Person per email
     * address, any number of revoked ones.
     *
     * Both halves are load-bearing. Better Auth lowercases the address before the
     * sign-in hooks see it, so the lookup those hooks make is
     * `where lower(email) = $1 and active` — the `lower()` is what makes the first
     * half of that unambiguous, and `where active` is what makes the second half
     * unambiguous. Without the predicate a revoke-and-re-add is impossible, because
     * the revoked row still holds the address.
     */
    uniqueIndex("person_email_key")
      .on(sql`lower(${t.email})`)
      .where(sql`${t.active}`),
    unique("person_id_role_key").on(t.id, t.role),
  ],
);

/**
 * A **Grant** a Person holds — the second, additive access axis beside the write-once `role`
 * (ADR-0028). A row is a capability granted; deleting it is a revocation. A Person may hold
 * several, so this is a child table rather than a column on `person`.
 *
 * **The foreign key targets `person.id`, not the composite `(id, role)`.** Grants must never
 * rewrite the write-once role or ride one of the `(id, role)` keys that pin `'Staff'` (ADR-0013),
 * so this points at the plain primary key and `on delete cascade` lets a revoked-and-deleted
 * Person take their grants with them. **Staff-only is not enforced here** — a `person.id` FK cannot
 * express it — but in the guard: `requireGrant` asserts `role === 'Staff'` first, and the
 * assign path refuses a non-Staff target. This keeps a Grant from ever punching through
 * "a Pimpinan writes nothing" (ADR-0025) without a composite key this table deliberately avoids.
 *
 * `unique (person_id, grant)` makes "a Person holds a Grant at most once" a fact about the schema.
 * The CHECK names the `GRANTS` values character for character — the same pattern as
 * `person_role_check`, and widened the same way (`0018_widen_person_role_pimpinan.sql`) when a
 * future Grant is added. `$type<Grant>()` reads the column back as `Grant` rather than `string`.
 */
export const personGrant = pgTable(
  "person_grant",
  {
    personId: uuid("person_id")
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    grant: text("grant").$type<Grant>().notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("person_grant_person_id_grant_key").on(t.personId, t.grant),
    check(
      "person_grant_grant_check",
      sql`${t.grant} in ('Administrator', 'Perjadin Editor', 'Daring Editor', 'Dashboard Editor', 'Dashboard Viewer', 'Keuangan')`,
    ),
  ],
);
