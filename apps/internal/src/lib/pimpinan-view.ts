import type { Person } from "@sugt/db/queries";

/**
 * **Tampilan Pimpinan — the Pimpinan View** (#624): an Administrator seeing and using the app as a
 * Pimpinan would, as themselves. This is its cookie, the rule it applies and where turning it on
 * lands. A plain module that imports only types, so the sign-out button can use the cookie from the
 * browser and the rule is tested by value, as `sidebar-state.ts` is.
 *
 * **The cookie grants nothing.** It can only reduce what an Administrator can do, so it is not signed
 * and needs no protection from being set by hand: for anyone else it is ignored.
 */
const PIMPINAN_VIEW_COOKIE = "pimpinan_view";

/** The one value that means on. */
const ON = "on";

/**
 * What turning it on stores. **No `max-age` or `expires`**, so it is a session cookie and the view
 * ends with the browser session. A browser set to restore its last session may keep it; that is
 * accepted (`docs/product.md`).
 */
const PIMPINAN_VIEW_COOKIE_OPTIONS = { path: "/", sameSite: "lax" } as const;

/** Whether a cookie value turns the view on. Anything but the exact value is off. */
function parsePimpinanView(value: string | undefined): boolean {
  return value === ON;
}

/** The `document.cookie` assignment that ends the view, for signing out. */
function clearPimpinanViewCookie(): string {
  return `${PIMPINAN_VIEW_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

type PimpinanView = {
  /** Who the app treats as asking: the real Person, or the same one as a Pimpinan while it is on. */
  person: Person;
  /** Whether the real Person may use the switch. True while the view is on, so it stays visible. */
  available: boolean;
  on: boolean;
};

/** What the switch needs: whether this viewer has it, and whether the view is on. */
type PimpinanViewSwitch = Pick<PimpinanView, "available" | "on">;

/**
 * **The rule.** An Administrator whose cookie is on is the same Person — own `id`, name and email —
 * with a Pimpinan's Role and no Grants; anyone else is who they really are, whatever the cookie says.
 * `isAdministrator` is `hasGrant(real, "Administrator")`, passed in because the query package cannot
 * be imported into the browser.
 */
function pimpinanView(
  real: Person,
  isAdministrator: boolean,
  cookie: string | undefined,
): PimpinanView {
  const on = isAdministrator && parsePimpinanView(cookie);
  return {
    person: on ? { ...real, role: "Pimpinan", grants: [] } : real,
    available: isAdministrator,
    on,
  };
}

/**
 * Every page that refuses a Pimpinan: a 403, or `/pendamping`'s redirect. A new page that does the
 * same belongs here too. Missing one leaves whoever turns the view on there at the 403, which
 * renders outside the shell and so has no switch.
 */
const CLOSED_TO_PIMPINAN: ReadonlySet<string> = new Set([
  "/pendamping",
  "/pretest",
  "/posttest",
  "/orang",
  "/log",
  "/pengaturan",
  "/perjadin/baru",
  "/perjadin/pengaturan",
  "/sesi-daring/baru",
]);

/** Whether turning the view on from this page goes to `/` instead of staying. */
function landsOnDashboard(pathname: string): boolean {
  return CLOSED_TO_PIMPINAN.has(pathname);
}

export {
  clearPimpinanViewCookie,
  landsOnDashboard,
  ON as PIMPINAN_VIEW_ON,
  parsePimpinanView,
  PIMPINAN_VIEW_COOKIE,
  PIMPINAN_VIEW_COOKIE_OPTIONS,
  pimpinanView,
};
export type { PimpinanView, PimpinanViewSwitch };
