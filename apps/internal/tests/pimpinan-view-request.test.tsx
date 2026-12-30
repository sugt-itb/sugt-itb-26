import { setPimpinanViewAction } from "-/app/(app)/pimpinan-view-actions";
import { setPosttestDatesAction } from "-/app/(app)/posttest/actions";
import { setPretestDatesAction } from "-/app/(app)/pretest/actions";
import SessionPage from "-/app/(app)/sesi/[id]/page";
import { getPerson, pimpinanViewSwitch, requirePerson, resolvePerson } from "-/lib/person";
import { PIMPINAN_VIEW_COOKIE } from "-/lib/pimpinan-view";
import {
  assessmentDates,
  createSubCluster,
  deleteTransaction,
  fileSessionRecord,
  isNotGrantedError,
  isNotStaffError,
  revokeGrant,
  setAssessmentCompletion,
} from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addCluster,
  addGrant,
  addOfflineSession,
  addPerjadin,
  addPerson,
  addProvince,
  addSchool,
  addTransaction,
  resetDatabase,
} from "./support/fixtures";
import { signInWithGoogle } from "./support/sign-in";

/**
 * **Tampilan Pimpinan through a real request** (#624): a real sign-in and the real Person resolution,
 * with only `next/headers` faked. What the server then does with that Person — each kind of write
 * refused, the Session page without a PIC's own form — is the point: the view is applied once, where
 * the Person is resolved, and everything after it already knows what a Pimpinan may do.
 */

type CookieOptions = Record<string, unknown>;
const request = {
  headers: new Headers(),
  jar: new Map<string, string>(),
  written: [] as { name: string; value: string; options: CookieOptions }[],
};

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => request.headers),
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      request.jar.has(name) ? { name, value: request.jar.get(name)! } : undefined,
    set: (name: string, value: string, options: CookieOptions) => {
      request.jar.set(name, value);
      request.written.push({ name, value, options });
    },
    delete: (name: string) => request.jar.delete(name),
  })),
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: () => undefined, refresh: () => undefined, replace: () => undefined }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const FORBIDDEN = "NEXT_HTTP_ERROR_FALLBACK;403";
const EMAIL = "rina@ditsama.itb.ac.id";

async function thrownBy(call: Promise<unknown>) {
  return call.then(
    () => null,
    (error: unknown) => error,
  );
}

async function digestOf(call: Promise<unknown>) {
  return ((await thrownBy(call)) as { digest?: string } | null)?.digest;
}

async function signIn(role: Role, grants: Grant[]) {
  const person = await addPerson({ fullName: "Rina Nurhayati", email: EMAIL, role });
  for (const grant of grants) await addGrant(person.id, grant);
  const { sessionCookie } = await signInWithGoogle({
    googleId: "google-rina",
    email: EMAIL,
    name: "Rina Nurhayati",
  });
  request.headers = new Headers({ cookie: sessionCookie! });
  return person;
}

const turnOnByHand = () => request.jar.set(PIMPINAN_VIEW_COOKIE, "on");

beforeEach(async () => {
  vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
  await resetDatabase();
  request.headers = new Headers();
  request.jar.clear();
  request.written = [];
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("who is asking, while the view is on", () => {
  it("is the Administrator themselves, as a Pimpinan with no Grants", async () => {
    const { id } = await signIn("Staff", ["Administrator"]);
    turnOnByHand();

    const asPimpinan = {
      id,
      fullName: "Rina Nurhayati",
      email: EMAIL,
      role: "Pimpinan",
      grants: [],
    };
    expect(await requirePerson()).toEqual(asPimpinan);
    expect(await getPerson()).toEqual(asPimpinan);
    expect(await pimpinanViewSwitch()).toEqual({ available: true, on: true });
  });

  it("stays the real Person in resolvePerson, which the Drive callback uses", async () => {
    await signIn("Staff", ["Administrator"]);
    turnOnByHand();

    expect(await resolvePerson(request.headers)).toMatchObject({
      role: "Staff",
      grants: ["Administrator"],
    });
  });

  it("ignores a cookie set by hand for a Pimpinan and for Staff without Administrator", async () => {
    await signIn("Pimpinan", []);
    turnOnByHand();
    expect(await requirePerson()).toMatchObject({ role: "Pimpinan", grants: [] });
    expect(await pimpinanViewSwitch()).toEqual({ available: false, on: false });

    await resetDatabase();
    await signIn("Staff", ["Perjadin Editor"]);
    expect(await requirePerson()).toMatchObject({ role: "Staff", grants: ["Perjadin Editor"] });
    expect(await pimpinanViewSwitch()).toEqual({ available: false, on: false });
  });

  it("ends for an Administrator whose Grant is revoked while it is on", async () => {
    const { id } = await signIn("Staff", ["Administrator", "Keuangan"]);
    turnOnByHand();
    const other = await addPerson({ fullName: "Lain", email: "lain@itb.ac.id", role: "Staff" });
    await revokeGrant({ ...other, grants: ["Administrator"] }, id, "Administrator");

    expect(await requirePerson()).toMatchObject({ role: "Staff", grants: ["Keuangan"] });
    expect(await pimpinanViewSwitch()).toEqual({ available: false, on: false });
  });

  it("is nobody, with no switch, when signed out", async () => {
    turnOnByHand();
    expect(await getPerson()).toBeNull();
    expect(await pimpinanViewSwitch()).toEqual({ available: false, on: false });
  });
});

describe("the server, while the view is on", () => {
  /** A trip whose Group the signed-in Administrator leads, with one delivered Session on it. */
  async function ownTrip(picPersonId: string) {
    const cluster = await addCluster({ slug: "alpha", name: "Cluster Alpha" });
    await addProvince("32", "Jawa Barat");
    const school = await addSchool({
      slug: "sman-1-bandung",
      name: "SMAN 1 Bandung",
      clusterId: cluster.id,
      provinceCode: "32",
    });
    const perjadin = await addPerjadin({ picPersonId });
    const session = await addOfflineSession({
      schoolId: school.id,
      heldOn: "2026-09-01",
      status: "delivered",
      perjadinId: perjadin.id,
    });
    return { cluster, school, perjadin, session };
  }

  type Caller = Awaited<ReturnType<typeof requirePerson>>;
  const ratings = { facilities: 9, turnout: 9, school_support: 9, timing: 9, coordination: 9 };

  it("refuses a Staff-only write, a Grant-guarded write and a Perjadin write", async () => {
    const { id } = await signIn("Staff", ["Administrator"]);
    const { cluster, school, perjadin, session } = await ownTrip(id);
    const line = await addTransaction({
      perjadinId: perjadin.id,
      amountIdr: 50_000,
      createdByPersonId: id,
    });
    const writes = {
      staffOnly: (caller: Caller) =>
        createSubCluster(caller, { clusterId: cluster.id, name: "Kelompok Baru" }),
      granted: (caller: Caller) =>
        setAssessmentCompletion(caller, {
          schoolId: school.id,
          stream: "STEM",
          participantType: "Siswa",
          kind: "pretest",
          done: true,
        }),
      record: (caller: Caller) =>
        fileSessionRecord(caller, {
          sessionId: session.id,
          ratings,
          problems: null,
          suggestions: null,
        }),
      perjadin: (caller: Caller) => deleteTransaction(caller, line.id),
    };

    turnOnByHand();
    const viewed = await requirePerson();
    expect(await thrownBy(writes.staffOnly(viewed))).toSatisfy(isNotStaffError);
    expect(await thrownBy(writes.granted(viewed))).toSatisfy(isNotGrantedError);
    expect(await thrownBy(writes.record(viewed))).toSatisfy(isNotStaffError);
    expect(await thrownBy(writes.perjadin(viewed))).toSatisfy(isNotStaffError);

    // The same four, by the same Person with the view off, all go through.
    request.jar.clear();
    const real = await requirePerson();
    for (const [name, write] of Object.entries(writes)) {
      expect(await thrownBy(write(real)), name).toBeNull();
    }
  });

  it("refuses the test-date Server Actions called directly", async () => {
    const { id } = await signIn("Staff", ["Administrator"]);
    const { school } = await ownTrip(id);
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "1");
    turnOnByHand();

    const input = {
      schoolId: school.id,
      dates: [{ stream: "STEM", heldOn: "2026-09-18" }],
    } as const;
    for (const save of [setPretestDatesAction, setPosttestDatesAction]) {
      expect(await thrownBy(save({ ...input, dates: [...input.dates] }))).toMatchObject({
        digest: FORBIDDEN,
      });
    }
    expect(await assessmentDates(await requirePerson())).toEqual([]);
  });

  it("offers an Administrator who is the PIC no form for their own Session Record", async () => {
    const { id } = await signIn("Staff", ["Administrator"]);
    const { session } = await ownTrip(id);
    const render = async () =>
      renderToStaticMarkup(
        await SessionPage({
          params: Promise.resolve({ id: session.id }),
          searchParams: Promise.resolve({}),
        }),
      );

    const form = ">Isi</button>";
    expect(await render()).toContain(form);
    turnOnByHand();
    const html = await render();
    expect(html).not.toContain(form);
    // Who still owes it stays on the page: a Pimpinan reads that.
    expect(html).toContain("Rina Nurhayati");
  });
});

describe("setPimpinanViewAction", () => {
  it("turns it on with a session cookie, and stays on a page a Pimpinan can open", async () => {
    await signIn("Staff", ["Administrator"]);

    await setPimpinanViewAction(true, "/feedback");

    expect(request.written).toEqual([
      { name: PIMPINAN_VIEW_COOKIE, value: "on", options: { path: "/", sameSite: "lax" } },
    ]);
    expect(await requirePerson()).toMatchObject({ role: "Pimpinan" });
  });

  it("lands on / from a page a Pimpinan cannot open, with the view on", async () => {
    await signIn("Staff", ["Administrator"]);

    expect(await digestOf(setPimpinanViewAction(true, "/orang"))).toMatch(
      /^NEXT_REDIRECT;replace;\/;/,
    );
    expect(request.jar.get(PIMPINAN_VIEW_COOKIE)).toBe("on");
  });

  it("refuses to turn on for anyone who is not an Administrator, and sets nothing", async () => {
    expect(await digestOf(setPimpinanViewAction(true, "/"))).toBe(FORBIDDEN);

    await signIn("Staff", ["Dashboard Editor"]);
    expect(await digestOf(setPimpinanViewAction(true, "/"))).toBe(FORBIDDEN);

    await resetDatabase();
    await signIn("Pimpinan", []);
    expect(await digestOf(setPimpinanViewAction(true, "/"))).toBe(FORBIDDEN);

    expect(request.written).toEqual([]);
  });

  it("turns off for anyone, and always stays on the page", async () => {
    await signIn("Staff", ["Administrator"]);
    turnOnByHand();
    await setPimpinanViewAction(false, "/pendamping");
    expect(request.jar.has(PIMPINAN_VIEW_COOKIE)).toBe(false);
    expect(await requirePerson()).toMatchObject({ role: "Staff", grants: ["Administrator"] });

    await resetDatabase();
    await signIn("Staff", []);
    turnOnByHand();
    await setPimpinanViewAction(false, "/");
    expect(request.jar.has(PIMPINAN_VIEW_COOKIE)).toBe(false);
  });
});
