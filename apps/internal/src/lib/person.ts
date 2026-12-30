import { hasGrant } from "@sugt/db/queries";
import { cookies, headers } from "next/headers";
import { cache } from "react";

import { auth } from "./auth";
import { findActivePersonByEmail, type Person } from "./invite-list";
import {
  PIMPINAN_VIEW_COOKIE,
  pimpinanView,
  type PimpinanView,
  type PimpinanViewSwitch,
} from "./pimpinan-view";

export type { Person };

/**
 * Who is asking. Three layers, and the memoisation sits in the middle one — which
 * matters and is easy to get subtly wrong.
 *
 *   1. `resolvePerson(headers)` — the pure resolution function. All the logic, no
 *      Next.js. This is the seam the tests drive. **Always the real Person**: the Drive
 *      callback uses it.
 *   2. `currentView()` — one zero-argument function wrapped in React's `cache()`,
 *      which reads `next/headers`, delegates to the first, and applies the Pimpinan View.
 *   3. `requirePerson()`, `getPerson()` and `pimpinanViewSwitch()` — all calling *that same*
 *      memoised function.
 *
 * **The Pimpinan View is applied here and nowhere else** (#624, ADR-0028). While an Administrator
 * has it on, the Person every page, route handler and Server Action gets is that Administrator with
 * a Pimpinan's Role and no Grants, so each existing guard already answers as it would for a Pimpinan.
 *
 * **The wrappers share one `cache()` entry rather than having one each.** Memoising
 * them separately would make a page that calls both take two round trips, which is
 * the whole reason the memoisation exists. Memoising `resolvePerson` directly does not
 * work either: `cache()` keys on argument identity, so it would only dedupe if
 * `headers()` happened to return a stable reference — not something to build on.
 */

/**
 * Resolve the Better Auth session and join to `person` on `active`, in one call.
 *
 * **The `active` predicate is not a detail — it is the revocation mechanism.** A
 * revoked Person resolves to nothing here on every request, including one they are
 * already mid-session for. `person` is our table, so this is a fresh read whatever
 * the library's session cache does.
 *
 * Two rows can share an address once one of them is revoked, and this deliberately
 * follows the *active* one rather than `user.person_id`: that column is pinned when
 * the sign-in identity is created, so after a revoke-and-re-add it names the dead row.
 * The address is what the invite list is keyed on, and it is what all three
 * enforcement points read.
 */
export async function resolvePerson(requestHeaders: Headers): Promise<Person | null> {
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return null;

  return findActivePersonByEmail(session.user.email);
}

/** The memoised read. One entry per request, shared by every caller below. */
const currentView = cache(async (): Promise<PimpinanView | null> => {
  const real = await resolvePerson(await headers());
  if (!real) return null;

  const cookie = (await cookies()).get(PIMPINAN_VIEW_COOKIE)?.value;
  return pimpinanView(real, hasGrant(real, "Administrator"), cookie);
});

/**
 * The current Person, or a thrown error.
 *
 * Every caller inside the signed-in layout tree has already passed the layout's own
 * check, so a null here is a bug — and a constraint that can only fire from a bug must
 * **not** get a friendly path, or somebody eventually builds a form that relies on it.
 */
export async function requirePerson(): Promise<Person> {
  const person = await getPerson();
  if (!person) {
    throw new Error(
      "requirePerson() found no active Person. Inside the signed-in tree this cannot " +
        "happen without a bug: the layout has already refused. Use getPerson() in the " +
        "one place that genuinely branches on signed in or not.",
    );
  }
  return person;
}

/**
 * The current Person, or `null`, for the few places that genuinely branch on "signed
 * in or not". The sign-in page is the main one.
 */
export async function getPerson(): Promise<Person | null> {
  return (await currentView())?.person ?? null;
}

/**
 * Whether the signed-in Person may use the Tampilan Pimpinan switch, and whether the view is on. The
 * one answer about the **real** Person: `hasGrant(person, "Administrator")` is false while the view
 * is on, so asking that instead would make the switch vanish. For the signed-in layout and the
 * switch's Server Action only; everything else asks who the Person is and what they may do.
 */
export async function pimpinanViewSwitch(): Promise<PimpinanViewSwitch> {
  const view = await currentView();
  return { available: view?.available ?? false, on: view?.on ?? false };
}
