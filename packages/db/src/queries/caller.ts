import type { Grant, Role } from "@sugt/domain";

/**
 * Who is asking. **Named types, one per kind of caller, not one type with optional fields.**
 *
 * A single type carrying optional fields would turn "is this a Staff caller" into a
 * runtime shape check — which is precisely what the composite foreign keys avoid
 * everywhere else in this schema, and the same argument applies one layer up. So the
 * arms are separate types, and a query narrows by **naming the arm it accepts in its
 * signature** rather than by inspecting a value it was handed.
 *
 * | Caller                   | Is                                                      | May read                        | May write                   |
 * | ------------------------ | ------------------------------------------------------- | ------------------------------- | --------------------------- |
 * | `Person`                 | somebody signed in whose `person` row is still `active` | delivery; money only if Staff   | their own records           |
 * | `ServiceCaller`          | `@sugt/public`, holding `AGGREGATES_SECRET`             | the two aggregate payloads      | nothing                     |
 * | `UnifiedDashboardCaller` | the company's Unified Dashboard, with a verified JWT    | the Programme summary; no money | nothing                     |
 * | `ParticipantToken`       | a live Session feedback token                           | nothing                         | `participant_feedback` only |
 * | `PerjadinToken`          | a live Perjadin feedback token                          | nothing                         | `perjadin_evaluation` only  |
 * | `CronCaller`             | Vercel Cron, holding `CRON_SECRET`                      | the company Drive's bookkeeping | the same; nothing else      |
 *
 * See `docs/data-model.md`, *what the database does not hold*.
 */
export type Caller =
  | Person
  | ServiceCaller
  | UnifiedDashboardCaller
  | ParticipantToken
  | PerjadinToken
  | CronCaller;

/**
 * Somebody signed in, whose `person` row is still `active`.
 *
 * **Constructing one requires an active Person, and that is the revocation
 * mechanism.** The lookup is `where lower(email) = $1 and active`, and it lives in
 * `@sugt/internal` rather than here: resolving is what *produces* the caller these
 * queries are checked against, so it cannot itself be one of them, and Better Auth's
 * two hooks need it before any Person exists. **This package resolves nobody.** It
 * takes a Person it is given, and the app has exactly one way to give it one.
 *
 * Why that matters more than it sounds: **a Next.js layout does not run before a
 * Server Action.** The signed-in layout calls `requirePerson()` too, but a
 * layout-only check protects reads and leaves every write open. A query that takes a
 * `Person` is what closes it. See the amendment on
 * [#24](https://github.com/mafiefa02/sugt/issues/24).
 *
 * `role` is write-once — six composite foreign keys into `person (id, role)` default
 * to `NO ACTION` — so a Person's stored Role never changes. **The one here can still differ from it
 * between two requests**: while an Administrator has the Pimpinan View on, resolution hands over
 * `role: "Pimpinan"` and no Grants, under their own `id` (#624, ADR-0028). So take the Role from the
 * caller you were given, never from an earlier request or by looking the `id` up again.
 *
 * `grants` is the **second, additive access axis** (ADR-0028), threaded onto the caller exactly
 * as `role` is: resolution reads it once per request and hands it here, so a guard that takes a
 * `Person` has the grants in hand and stays synchronous (`hasGrant`/`requireGrant` in
 * `./staff-only.ts`). Grants are **Staff-only** — a Pimpinan resolves with an empty list because
 * the assign path refuses a non-Staff target, and an Administrator with the Pimpinan View on because
 * resolution sets theirs aside — so a non-empty `grants` implies `role === "Staff"`,
 * but the guard never trusts that implication: it asserts the role itself first.
 */
export type Person = {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  /** The Grants this Person has for this request, read at resolution. Empty for anyone with none — never `null`. */
  grants: readonly Grant[];
};

/**
 * `@sugt/public`, holding `AGGREGATES_SECRET`. No Person at all, and no way to get
 * one: the public app declares neither `@sugt/db` nor `better-auth`.
 *
 * This arm is the sibling `docs/data-model.md` left open — *"whether the Staff-only
 * choke point needs a sibling for 'no Person at all, but a valid secret'"*. It does,
 * and **the sibling is a type rather than a second guard**.
 *
 * The aggregates queries are [#37](https://github.com/mafiefa02/sugt/issues/37)'s
 * work. The type is declared here because the union is one decision and splitting it
 * across three tickets is how the arms drift apart.
 */
export type ServiceCaller = {
  /** Named so the type is not structurally empty, and so a log line says who called. */
  readonly kind: "service";
};

/**
 * The company's **Unified Dashboard**, presenting a JWT `@sugt/internal` verified (ADR-0057). No
 * Person at all: it is a machine reading the Programme summary for company leadership.
 *
 * **Not a `ServiceCaller`, and deliberately so.** That arm *means* `@sugt/public` — the public site
 * reading what anybody may see. This reader is behind the company's own login and reads the
 * aggregate Participant Feedback averages (#504), which ADR-0001 keeps away from the public site. One
 * arm for both would let a query opened to the Unified Dashboard open to the public site too, so it
 * gets its own, and a query it may read names it in its signature. It reads aggregates only: no
 * money, no narrative, no comment and no name.
 */
export type UnifiedDashboardCaller = {
  /** Named so the type is not structurally empty, and so a log line says who called. */
  readonly kind: "unified-dashboard";
};

/**
 * **Vercel Cron, holding `CRON_SECRET`** (#562): the daily Foto & Video copy, run with nobody signed
 * in. No Person at all. It reaches only the company Drive's own bookkeeping — the stored credential,
 * the token refresh, the footage folder ids and their claims, the copy lease and the per-Session
 * checked time — which are the app's housekeeping on the company account rather than anybody's write
 * (ADR-0063). A query it may use names it in its signature, through `DriveCaller`.
 */
export type CronCaller = {
  /** Named so the type is not structurally empty, and so a log line says who called. */
  readonly kind: "cron";
};

/**
 * **Who may use the company Drive's bookkeeping**: anyone signed in, or the daily cron (#562). The
 * arm the Drive housekeeping queries take, so the cron reaches them and nothing else.
 */
export type DriveCaller = Person | CronCaller;

/**
 * A live Session feedback token. **It reads nothing** — `docs/data-model.md` gives it
 * write access to `participant_feedback` and no read at all, so no read query will
 * ever accept this arm.
 *
 * The handler resolving the token needs the Session, and that resolution is an
 * internal step rather than a query taking a `ParticipantToken`: the token has to be
 * checked before there is a caller to check it as. See
 * [ADR-0012](../../../../docs/adr/0012-participants-write-through-a-short-lived-session-token.md)
 * and [#33](https://github.com/mafiefa02/sugt/issues/33).
 */
export type ParticipantToken = {
  readonly kind: "participant";
  /** The Session the token was issued for, already resolved and not cancelled. */
  sessionId: string;
};

/**
 * A live Perjadin feedback token — the same idea as `ParticipantToken`, one table over. **It reads
 * nothing**: `docs/data-model.md` gives it write access to `perjadin_evaluation` and no read at all,
 * so no read query will ever accept this arm.
 *
 * A Perjadin Evaluation used to be a signed-in write by a Group member; ADR-0024 retargeted it onto
 * the Participant Feedback token pattern so the name-based Narasumber and the record-only Pimpinan
 * — who have no login — can file too. The handler resolving the token needs the Perjadin, and that
 * resolution is an internal step (`apps/internal/src/lib/perjadin-feedback-token.ts`) rather than a
 * query taking a `PerjadinToken`: the token has to be checked before there is a caller to check it
 * as. See ADR-0012, ADR-0024 and [#167](https://github.com/mafiefa02/sugt/issues/167).
 */
export type PerjadinToken = {
  readonly kind: "perjadin";
  /** The Perjadin the token was issued for, already resolved. */
  perjadinId: string;
};
