# Grants are a second, additive access axis, separate from the write-once Role

The internal tool had one access axis: a Person's **Role**, exactly one per Person and **write-once**
([ADR-0013](./0013-people-are-added-in-the-tool-and-their-role-is-write-once.md), enforced by the
composite `(id, role)` foreign keys), widened once to admit a read-only **Pimpinan**
([ADR-0025](./0025-pimpinan-is-a-second-signed-in-read-only-person-role.md)). This adds a **second**
axis — a **Grant** — that is optional, revocable, and one a Person may hold several of, without
touching the Role at all.

## Why not widen the Role

The obvious move is to add `Administrator` and `Monitoring Editor` to `ROLES`. It is the wrong move
three times over:

- **A Role is exactly one; these are not.** A Person who administers Grants is still a working
  **Staff** member who plans Perjadin and writes money. Folding "administers Grants" into the Role
  would force a choice between `Staff` and `Administrator` for someone who is plainly both, and the
  same Person may also edit Monitoring — two capabilities at once, which a single-valued Role cannot
  express.
- **A Role is write-once; these are revocable.** The seven composite `(id, role)` foreign keys
  default to `NO ACTION`, so a Person's Role cannot change once they have been used anywhere — that
  is the whole point of ADR-0013, and it is load-bearing. A capability you must be able to **revoke**
  on a Tuesday cannot live on the one column the schema forbids updating.
- **Widening `ROLES` would ripple through the `(id, role)` keys.** Those keys pin `'Staff'`
  deliberately (a PIC, a Session-Record filer, a Story author is Staff). A new role value risks
  satisfying — or having to be excluded from — each of them, which is exactly the blast radius
  ADR-0025 kept small by widening only `person_role_check` and leaving every composite key pinned.

So the second axis is a **separate table**, not a wider CHECK.

## The decision

A **Grant** is a `person_grant` row: `(person_id, grant)`, unique, with a CHECK naming the two values
`GRANTS` holds (`Administrator`, `Monitoring Editor`) exactly as `person_role_check` names the Role
values, widened the same way when a third Grant is added. Holding the row **is** the capability;
deleting it is a revocation. A Person may hold several, so it is a child table, not a column.

Three properties define it:

- **Staff-only.** A Grant is a Staff capability. `requireGrant` asserts `role === 'Staff'` **before**
  any grant check, and the assign path refuses a non-Staff target, so no Grant can ever be held by a
  **Pimpinan** — which is what keeps a Grant from ever punching through "a Pimpinan writes nothing"
  (ADR-0025). A Pimpinan resolves with an empty grant list regardless of what rows exist.
- **Administrator implies every Grant.** An `Administrator` satisfies any grant check without holding
  that grant's own row. It is the administering Grant — it assigns and revokes any Grant on any Staff
  Person, including making another Administrator — so it necessarily sits above the others.
- **Additive.** Grants only ever _add_ capability to a Staff Person; they never subtract from what the
  Role already allows, and their absence is the default (no rows, no extra capability).

  > Amended 2026-10-08: planning a Perjadin and online Session writes moved from the Staff Role to the
  > Editor Grant ([ADR-0047](./0047-planning-a-perjadin-and-online-sessions-need-the-editor-grant.md)).
  > See the amendment at the foot.

The guard lives beside `requireStaff` in the `@sugt/db` choke point, as `hasGrant` / `requireGrant`,
throwing a distinguishable `NotGrantedError` (`sugtErrorCode = "sugt/not-granted"`, discriminated on
the property, not `instanceof`, for the reason on `NotStaffError`) that `staffSurface()` translates
into a **403** — the same server-side translation, for the same reason, as the Staff-only refusal. A
Grant-guarded write opens with `requireGrant` exactly as a Staff-only one opens with `requireStaff`.

The current Person's Grants are **threaded onto the caller** at resolution, the same as `role`:
`findActivePersonByEmail` reads them in one round trip and hands them on, so the guard is synchronous
and any surface can decide what to render from `person.grants`.

## The `person.id` FK target, not `(id, role)`

`person_grant.person_id` references `person.id` — the plain primary key — **not** the composite
`(id, role)`. Two reasons:

- A `person_grant` row must not be able to **rewrite history** or ride the write-once Role. Pointing
  at `(id, role)` would tie a Grant to a Role value and drag it into the write-once machinery; pointing
  at `id` keeps the two axes independent, which is the entire point of a second axis.
- **Staff-only is enforced in the guard and the assign path, not the FK.** A composite key _could_
  pin `'Staff'` the way `perjadin_pimpinan` pins `'Pimpinan'`, but that would couple the Grant to the
  write-once Role again and give the false impression that the database, rather than the application,
  is what keeps a Grant off a Pimpinan. The rule is one the application owns, stated once in
  `requireGrant` and once on the assign path, and `docs/data-model.md` already lists Staff-only rules
  as application-enforced.

`on delete cascade` lets a revoked-and-deleted Person take their grants with them.

## The bootstrap

The first Administrator is seeded **outside the tool**, in the committed `founding-staff.example.sql`
template: a trailing `insert into person_grant (person_id, grant) select id, 'Administrator' from
person where role = 'Staff'`. There is otherwise no one who could grant it — administering Grants is
itself an Administrator-only act — so it is bootstrapped the same way the founding Staff themselves
are added outside the tool. The tail carries **no emails**: it rides whichever Staff rows the
gitignored `founding-staff.sql` inserts, and runs after `db:migrate` so the table already exists.

## Consequences

- The two named Grants land now; **Monitoring Editor's write path** (Monitoring Preparation) and the
  **/orang Grant-management UI** are sibling tickets that build on this primitive.
- Adding a third Grant is a widened CHECK plus a `GRANTS` / `GRANT_LABELS` entry — the same shape as
  adding a Role value, and the `Record<Grant, string>` label map forces the new key at compile time.
- Nothing about the Role changes: a Person is still `Staff` or `Pimpinan`, still write-once, still
  pinned by the composite keys. Grants sit entirely beside it.

## Amendment (2026-09-21): `Monitoring Editor` → `Editor`

The second named Grant, ratified above as **`Monitoring Editor`**, is renamed to **`Editor`** — both
its stored value (the `GRANTS` const, the `GRANT_LABELS` label, the `person_grant_grant_check` CHECK)
and its UI label. The set stays two, `["Administrator", "Editor"]`; the capability is unchanged (it
still gates writing Preparation Cards). A migration drops the old CHECK, backfills
`UPDATE person_grant SET grant='Editor' WHERE grant='Monitoring Editor'`, then adds the new CHECK — the
backfill must sit **between** drop and add because the old CHECK forbids `'Editor'` and the new one
forbids `'Monitoring Editor'`.

The rename is the first step of **"Monitoring" retiring from the ubiquitous language**: the surface
becomes **Dashboard** (Monitoring → `/`, Beranda → `/beranda`) and the feature it edits is the
**Preparation Cards** — the surface swap is its own follow-on ticket, **#265**, which this rename
unblocks. The body above keeps the original `Monitoring Editor` name as the point-in-time record of
what was first ratified; the running tool — its `GRANTS` value, guards, gates and UI labels — now
names the Grant `Editor` throughout. Earlier ADRs that mention `Monitoring Editor` in passing
(e.g. [ADR-0031](./0031-pretest-posttest-completion-is-tracked-as-delivery-not-outcomes.md)) are left
as their own point-in-time records.

## Amendment (2026-10-08): some writes move from the Staff Role to the Editor Grant

"Additive" no longer holds without exception. Planning a Perjadin and recording, editing or deleting an
online Session now need the **Editor** Grant
([ADR-0047](./0047-planning-a-perjadin-and-online-sessions-need-the-editor-grant.md), #438): those
writes moved from the Staff Role to the Grant, so a Staff member without it can no longer do them. The
three properties otherwise stand — a Grant is Staff-only, never reaches a Pimpinan, and never lets a
Pimpinan write; an Administrator still implies every Grant.

## Amendment (2026-10-12): Editor splits in three, and Keuangan is added

The Grant set is now six — Administrator, Keuangan, Perjadin Editor, Daring Editor, Dashboard Editor
and Dashboard Viewer ([ADR-0052](./0052-editor-splits-into-perjadin-daring-and-dashboard-editor.md), #469). **Editor** is retired: its reach is split between Perjadin, Daring
and Dashboard Editor, and the migration gave every Editor all three. **No Grant implies another**,
except that Administrator still implies every Grant and Dashboard Editor implies Dashboard Viewer.

## Amendment (2026-10-12): an Administrator cannot lock themselves out

An Administrator **cannot revoke their own Administrator Grant** (`revokeGrant` answers
`own-administrator`; `/orang` locks the chip) **nor deactivate themselves**
([#470](https://github.com/sugt-itb/sugt-itb-26/issues/470)). So no Administrator removes their own
access; only another Administrator can, which keeps the bootstrap above a one-off in practice. (Two
Administrators revoking each other at the same moment could still leave none — the seed then
restores one.) On `/orang` the Grants are now a searchable multi-select with chips, not checkboxes.

## Amendment (2026-11-03): Keuangan is retired

The Grant set is now five: Administrator, Perjadin Editor, Daring Editor, Dashboard Editor and Dashboard
Viewer ([ADR-0059](./0059-programme-wide-money-is-not-in-the-app.md), #533). The migration deleted every
Keuangan row, including the record of who held it.

## Amendment (2026-11-17): Keuangan returns

The Grant set is six again: Administrator, Perjadin Editor, Daring Editor, Dashboard Editor, Dashboard
Viewer and **Keuangan**, which reads `/keuangan` ([ADR-0064](./0064-keuangan-displays-the-block-b-tab-of-finances-spreadsheet.md), [#549](https://github.com/sugt-itb/sugt-itb-26/issues/549)). The migration only widens the CHECK;
the holders #533 deleted are not restored. Keuangan implies nothing, and a Pimpinan reads the page by
Role, not by holding it.

## Amendment (2026-12-30): the Pimpinan View sets an Administrator's Grants aside

An Administrator can turn on **Tampilan Pimpinan** to see and use the app as a Pimpinan would
([#624](https://github.com/sugt-itb/sugt-itb-26/issues/624)). While it is on, their Grants are set aside
and their Role reads as `Pimpinan` **for that request**; the stored Role and Grants do not change, so the
Role stays write-once. Only an Administrator's own session cookie turns it on, and it only ever takes
capability away, so the cookie needs no protection and is ignored for anyone else.

It is applied **where the Person is resolved** (`apps/internal/src/lib/person.ts`), not page by page. The
guards above already take their answer from the Person they are handed, so one change there reaches every
page, export and Server Action, and a page added later is covered without knowing the view exists. A
check per page would be cosmetic wherever one was missed: the button hidden and the write still allowed.
The one list to keep is of the pages a Pimpinan cannot open (`apps/internal/src/lib/pimpinan-view.ts`),
which decides only where turning the view on lands, never what it allows.
