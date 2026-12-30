import type {
  AssessmentBoxInput,
  AssessmentDatesInput,
} from "-/app/(app)/_assessment/assessment-derive";
import DashboardPage from "-/app/(app)/page";
import { setPosttestCompletionAction, setPosttestDatesAction } from "-/app/(app)/posttest/actions";
import PosttestPage, { metadata as posttestMetadata } from "-/app/(app)/posttest/page";
import { setPretestCompletionAction, setPretestDatesAction } from "-/app/(app)/pretest/actions";
import PretestPage, { metadata as pretestMetadata } from "-/app/(app)/pretest/page";
import { requirePerson } from "-/lib/person";
import { assessmentCompletions, assessmentDates, type Person } from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { revalidatePath } from "next/cache";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { addCluster, addProvince, addSchool, resetDatabase } from "./support/fixtures";

/**
 * **`/pretest` and `/posttest`, each with its own Server Actions** (#578, #628). Both render the
 * one shared editor, so what is proved here is that each route reads and writes only its own `kind`,
 * that the kind is the server's to choose, and that a Person without the Grant cannot write by calling
 * an action directly.
 */

vi.mock("-/lib/person", () => ({ requirePerson: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}));

const FORBIDDEN = "NEXT_HTTP_ERROR_FALLBACK;403";
const BOX = { stream: "STEM", participantType: "Siswa" } as const;

const ROUTES = [
  {
    path: "/pretest",
    title: "Pretest",
    kind: "pretest",
    action: setPretestCompletionAction,
    setDates: setPretestDatesAction,
    page: PretestPage,
    metadata: pretestMetadata,
  },
  {
    path: "/posttest",
    title: "Posttest",
    kind: "posttest",
    action: setPosttestCompletionAction,
    setDates: setPosttestDatesAction,
    page: PosttestPage,
    metadata: posttestMetadata,
  },
] as const;

function signIn(grants: Grant[], role: Role = "Staff"): Person {
  const person: Person = {
    id: "00000000-0000-0000-0000-0000000000e1",
    fullName: "Dina",
    email: "dina@itb.ac.id",
    role,
    grants,
  };
  vi.mocked(requirePerson).mockResolvedValue(person);
  return person;
}

/** One School with no Sessions and no completions. */
async function aSchool() {
  const province = await addProvince("32", "Jawa Barat");
  const cluster = await addCluster({ slug: "alpha", name: "Alpha" });
  const school = await addSchool({
    slug: "sma-bandung",
    name: "SMA Bandung",
    clusterId: cluster.id,
    provinceCode: province.code,
  });
  return school.id;
}

/** The accessible names of a page's boxes, split by whether each is ticked. */
async function boxes(page: () => Promise<React.ReactElement>) {
  const html = renderToStaticMarkup(await page());
  const tags = html.match(/<[^>]*role="checkbox"[^>]*>/g) ?? [];
  const named = (ticked: boolean) =>
    tags
      .filter((tag) => tag.includes(`aria-checked="${ticked}"`))
      .map((tag) => /aria-label="([^"]*)"/.exec(tag)?.[1]);
  return { html, ticked: named(true), unticked: named(false) };
}

type GridActions = {
  setCompletion: (input: AssessmentBoxInput) => Promise<unknown>;
  setDates: (input: AssessmentDatesInput) => Promise<unknown>;
};

/** The Server Actions a page hands the grid — what its controls call, which static markup cannot show. */
function gridActionsOf(node: unknown): GridActions | null {
  if (typeof node !== "object" || node === null || !("props" in node)) return null;
  const props = node.props as Partial<GridActions> & { children?: unknown };
  if (props.setCompletion && props.setDates) return props as GridActions;
  for (const child of [props.children].flat()) {
    const found = gridActionsOf(child);
    if (found) return found;
  }
  return null;
}

beforeEach(async () => {
  await resetDatabase();
  vi.clearAllMocks();
  vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "1");
});

describe.each(ROUTES)("$path dates", ({ path, title, kind, setDates, page }) => {
  const other = ROUTES.find((route) => route.kind !== kind)!;
  const day = (stream: "STEM" | "Research", heldOn: string) => ({ stream, heldOn });
  const FORM = [day("STEM", "2026-09-19"), day("STEM", "2026-09-18")];

  /** The Tanggal cell's text, one string per Stream. */
  async function tanggal(render = page) {
    const html = renderToStaticMarkup(await render());
    const cell = /<ul[^>]*>(.*?)<\/ul>/.exec(html)?.[1] ?? "";
    return [...cell.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(([, line]) =>
      line!.replace(/<[^>]*>/g, ""),
    );
  }

  it("shows a dash per Stream, then the saved dates, with a button naming the School", async () => {
    signIn(["Daring Editor"]);
    const schoolId = await aSchool();
    expect(await tanggal()).toEqual(["STEM —", "Riset —"]);

    await setDates({ schoolId, dates: FORM });

    expect(await tanggal()).toEqual(["STEM 2026-09-18, 2026-09-19", "Riset —"]);
    expect(await tanggal(other.page)).toEqual(["STEM —", "Riset —"]);
    const html = renderToStaticMarkup(await page());
    expect(html).toContain(`aria-label="Ubah tanggal ${title} SMA Bandung"`);
    expect(html).toContain("Tanggal</th>");
    // The Cluster's heading spans the School, the four boxes and the dates.
    expect(html).toContain('colSpan="6"');
  });

  it("changes and clears its own dates, leaving the other test's and every box alone", async () => {
    const person = signIn(["Administrator"]);
    const schoolId = await aSchool();
    await gridActionsOf(await page())!.setCompletion({ schoolId, ...BOX, done: true });
    const ticked = await assessmentCompletions(person);
    await other.setDates({ schoolId, dates: [day("STEM", "2026-12-04")] });
    const kept = { schoolId, kind: other.kind, ...day("STEM", "2026-12-04") };

    // Through the action the page hands the grid, so a save on this page is saved as this kind.
    const save = gridActionsOf(await page())!.setDates;
    expect(await save({ schoolId, dates: FORM })).toEqual({ outcome: "saved" });
    await save({ schoolId, dates: [day("Research", "2027-01-02")] });
    const stored = await assessmentDates(person);
    expect(stored).toHaveLength(2);
    expect(stored).toContainEqual({ schoolId, kind, ...day("Research", "2027-01-02") });
    expect(stored).toContainEqual(kept);

    await save({ schoolId, dates: [] });
    expect(await assessmentDates(person)).toEqual([kept]);
    expect(await assessmentCompletions(person)).toEqual(ticked);
  });

  it("revalidates itself and the Kalender", async () => {
    signIn(["Daring Editor"]);
    await setDates({ schoolId: await aSchool(), dates: FORM });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[path], ["/kalender"]]);
  });

  it("fixes the kind on the server, whatever the browser sends", async () => {
    const person = signIn(["Daring Editor"]);
    const schoolId = await aSchool();
    const forged = { schoolId, dates: [day("STEM", "2026-09-18")], kind: other.kind };
    await setDates(forged);
    expect(await assessmentDates(person)).toEqual([
      { schoolId, kind, ...day("STEM", "2026-09-18") },
    ]);
  });

  it.each([
    ["Staff without Daring Editor", ["Perjadin Editor", "Dashboard Editor", "Keuangan"], "Staff"],
    ["a Pimpinan", [], "Pimpinan"],
  ] as const)(
    "answers 403 to a direct call by %s, and writes nothing",
    async (_who, grants, role) => {
      const person = signIn([...grants], role);
      const schoolId = await aSchool();
      await expect(setDates({ schoolId, dates: FORM })).rejects.toMatchObject({
        digest: FORBIDDEN,
      });
      expect(await assessmentDates(person)).toEqual([]);
    },
  );
});

describe.each(ROUTES)("$path", ({ path, title, kind, action, page, metadata }) => {
  it("shows each School under its Cluster with four boxes, none ticked at first", async () => {
    signIn(["Daring Editor"]);
    await aSchool();

    const { html, ticked, unticked } = await boxes(page);

    expect(metadata.title).toBe(title);
    expect(html).toContain(`>${title}</h1>`);
    expect(html).toContain(`Tandai sekolah yang telah menyelesaikan ${title}, per Stream`);
    expect(html).toContain("Alpha");
    expect(ticked).toEqual([]);
    expect(unticked).toEqual([
      "SMA Bandung — STEM · Siswa",
      "SMA Bandung — STEM · GTK-MS",
      "SMA Bandung — Research · Siswa",
      "SMA Bandung — Research · GTK-MS",
    ]);
  });

  it("ticks and un-ticks its own kind, leaving the other kind's same box alone", async () => {
    const person = signIn(["Daring Editor"]);
    const schoolId = await aSchool();
    const other = ROUTES.find((route) => route.kind !== kind)!;

    // Nothing else is ticked and the School has no Session: neither is a condition.
    await action({ schoolId, ...BOX, done: true });
    expect(await assessmentCompletions(person)).toEqual([{ schoolId, ...BOX, kind }]);
    expect((await boxes(page)).ticked).toEqual(["SMA Bandung — STEM · Siswa"]);
    expect((await boxes(other.page)).ticked).toEqual([]);

    await other.action({ schoolId, ...BOX, done: true });
    await action({ schoolId, ...BOX, done: false });
    expect(await assessmentCompletions(person)).toEqual([{ schoolId, ...BOX, kind: other.kind }]);
  });

  it("hands the grid its own action, so a tick on this page is saved as this kind", async () => {
    const person = signIn(["Daring Editor"]);
    const schoolId = await aSchool();

    await gridActionsOf(await page())!.setCompletion({ schoolId, ...BOX, done: true });

    expect(await assessmentCompletions(person)).toEqual([{ schoolId, ...BOX, kind }]);
  });

  it("fills its own table on the Dashboard, and not the other's", async () => {
    signIn(["Administrator"]);
    await action({ schoolId: await aSchool(), ...BOX, done: true });

    const dashboard = await DashboardPage({ searchParams: Promise.resolve({}) } as never);
    const html = renderToStaticMarkup(dashboard);

    /** One assessment table's body cells, found by its title. */
    const cells = (heading: string) => {
      const [, after] = html.split(`${heading} Terlaksana`);
      // `FractionCell` dims the denominator in its own span, so read the text without the tags.
      const body = after?.split("<tbody")[1]?.split("</tbody>")[0] ?? "";
      return [...body.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, cell]) =>
        cell!.replace(/<[^>]*>/g, ""),
      );
    };
    const other = ROUTES.find((route) => route.kind !== kind)!;
    expect(cells(title)).toEqual(["Alpha", "1/1", "0/1", "0/1", "0/1"]);
    expect(cells(other.title)).toEqual(["Alpha", "0/1", "0/1", "0/1", "0/1"]);
  });

  it("revalidates itself and the Dashboard", async () => {
    signIn(["Daring Editor"]);
    await action({ schoolId: await aSchool(), ...BOX, done: true });
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([[path], ["/"]]);
  });

  it("fixes the kind on the server, whatever the browser sends", async () => {
    const person = signIn(["Daring Editor"]);
    const schoolId = await aSchool();
    const forged = { schoolId, ...BOX, done: true, kind: "forged" };
    await action(forged);
    expect(await assessmentCompletions(person)).toEqual([{ schoolId, ...BOX, kind }]);
  });

  it("answers 403 to a direct call without the Grant, and writes nothing", async () => {
    const person = signIn(["Perjadin Editor", "Dashboard Editor", "Keuangan"]);
    const schoolId = await aSchool();
    await expect(action({ schoolId, ...BOX, done: true })).rejects.toMatchObject({
      digest: FORBIDDEN,
    });
    expect(await assessmentCompletions(person)).toEqual([]);
  });
});
