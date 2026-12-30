import {
  assessmentEditorData,
  setAssessmentCompletion,
  setAssessmentDates,
  type Person,
} from "@sugt/db/queries";
import type { Grant } from "@sugt/domain";
import { beforeEach, describe, expect, it } from "vitest";

import { addCluster, addProvince, addSchool, resetDatabase } from "./support/fixtures";

/**
 * **The `/pretest` and `/posttest` editors' read** (#247, #578) — `assessmentEditorData` returns the
 * Clusters, the Schools with their Cluster, and the already-ticked completions and Assessment Dates
 * **of the one kind asked for**, open to any signed-in Person (the page gates rendering, not the
 * read). The writes it composes with are guarded, and covered in `assessment-completion.test.ts` and
 * `assessment-dates.test.ts`.
 */
function caller(grants: Grant[], id = "00000000-0000-0000-0000-0000000000e1"): Person {
  return { id, fullName: "Orang", email: "orang@ditsama.itb.ac.id", role: "Staff", grants };
}

/** Two Clusters and three Schools, so grouping and ordering are observable. */
async function seedSchools() {
  const province = await addProvince("32", "Jawa Barat");
  const alpha = await addCluster({ slug: "alpha", name: "Alpha" });
  const beta = await addCluster({ slug: "beta", name: "Beta" });
  const bandung = await addSchool({
    slug: "sma-bandung",
    name: "SMA Bandung",
    clusterId: alpha.id,
    provinceCode: province.code,
  });
  const cimahi = await addSchool({
    slug: "sma-cimahi",
    name: "SMA Cimahi",
    clusterId: alpha.id,
    provinceCode: province.code,
  });
  const depok = await addSchool({
    slug: "sma-depok",
    name: "SMA Depok",
    clusterId: beta.id,
    provinceCode: province.code,
  });
  return { alpha, beta, bandung, cimahi, depok };
}

describe("assessmentEditorData", () => {
  beforeEach(resetDatabase);

  it("returns clusters and schools name-ordered, with no completions before any tick", async () => {
    const { alpha, beta, bandung, cimahi, depok } = await seedSchools();
    const data = await assessmentEditorData(caller([]), "pretest");

    expect(data.clusters.map((c) => c.name)).toEqual(["Alpha", "Beta"]);
    expect(data.schools.map((s) => [s.name, s.clusterId])).toEqual([
      ["SMA Bandung", alpha.id],
      ["SMA Cimahi", alpha.id],
      ["SMA Depok", beta.id],
    ]);
    // Referenced so the ids are meaningful in the assertion above.
    expect([bandung.id, cimahi.id, depok.id]).toHaveLength(3);
    expect(data.completions).toEqual([]);
  });

  it("returns only the completions of the kind asked for", async () => {
    const { bandung, cimahi } = await seedSchools();
    const editor = caller(["Daring Editor"]);
    const pretest = {
      schoolId: bandung.id,
      stream: "STEM",
      participantType: "Siswa",
      kind: "pretest",
    } as const;
    const posttest = {
      schoolId: cimahi.id,
      stream: "Research",
      participantType: "GTK-MS",
      kind: "posttest",
    } as const;

    await setAssessmentCompletion(editor, { ...pretest, done: true });
    await setAssessmentCompletion(editor, { ...posttest, done: true });

    expect((await assessmentEditorData(caller([]), "pretest")).completions).toEqual([pretest]);
    expect((await assessmentEditorData(caller([]), "posttest")).completions).toEqual([posttest]);
  });

  it("returns only the Assessment Dates of the kind asked for", async () => {
    const { bandung } = await seedSchools();
    const editor = caller(["Daring Editor"]);
    const row = { schoolId: bandung.id, stream: "STEM" } as const;
    for (const [kind, heldOn] of [
      ["pretest", "2026-09-18"],
      ["posttest", "2026-12-04"],
    ] as const) {
      await setAssessmentDates(editor, {
        schoolId: bandung.id,
        kind,
        dates: [{ stream: "STEM", heldOn }],
      });
    }

    expect((await assessmentEditorData(caller([]), "pretest")).dates).toEqual([
      { ...row, kind: "pretest", heldOn: "2026-09-18" },
    ]);
    expect((await assessmentEditorData(caller([]), "posttest")).dates).toEqual([
      { ...row, kind: "posttest", heldOn: "2026-12-04" },
    ]);
  });

  it("reflects an un-tick by dropping the row from completions", async () => {
    const { bandung } = await seedSchools();
    const editor = caller(["Daring Editor"]);
    const box = {
      schoolId: bandung.id,
      stream: "Research",
      participantType: "GTK-MS",
      kind: "pretest",
    } as const;

    await setAssessmentCompletion(editor, { ...box, done: true });
    expect((await assessmentEditorData(caller([]), "pretest")).completions).toHaveLength(1);

    await setAssessmentCompletion(editor, { ...box, done: false });
    expect((await assessmentEditorData(caller([]), "pretest")).completions).toEqual([]);
  });
});
