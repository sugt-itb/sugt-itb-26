import { setPosttestCompletionAction } from "-/app/(app)/posttest/actions";
import PosttestPage from "-/app/(app)/posttest/page";
import { setPretestCompletionAction } from "-/app/(app)/pretest/actions";
import PretestPage from "-/app/(app)/pretest/page";
import { requirePerson } from "-/lib/person";
import { assessmentCompletions, type Person } from "@sugt/db/queries";
import type { Grant } from "@sugt/domain";
import { revalidatePath } from "next/cache";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { addCluster, addProvince, addSchool, resetDatabase } from "./support/fixtures";

/**
 * **`/pretest` and `/posttest`, each with its own Server Action** (#578). Both render the one shared
 * editor, so what is proved here is that each route reads and writes only its own `kind`, that the
 * kind is the server's to choose, and that a Person without the Grant cannot write by calling an
 * action directly.
 */

vi.mock("-/lib/person", () => ({ requirePerson: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const FORBIDDEN = "NEXT_HTTP_ERROR_FALLBACK;403";
const BOX = { stream: "STEM", participantType: "Siswa" } as const;

const ROUTES = [
  {
    path: "/pretest",
    title: "Pretest",
    kind: "pretest",
    action: setPretestCompletionAction,
    page: PretestPage,
  },
  {
    path: "/posttest",
    title: "Posttest",
    kind: "posttest",
    action: setPosttestCompletionAction,
    page: PosttestPage,
  },
] as const;

function signIn(grants: Grant[]): Person {
  const person: Person = {
    id: "00000000-0000-0000-0000-0000000000e1",
    fullName: "Dina",
    email: "dina@itb.ac.id",
    role: "Staff",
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

beforeEach(async () => {
  await resetDatabase();
  vi.clearAllMocks();
  vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "1");
});

describe.each(ROUTES)("$path", ({ path, title, kind, action, page }) => {
  it("shows each School under its Cluster with four boxes, none ticked at first", async () => {
    signIn(["Daring Editor"]);
    await aSchool();

    const { html, ticked, unticked } = await boxes(page);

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
