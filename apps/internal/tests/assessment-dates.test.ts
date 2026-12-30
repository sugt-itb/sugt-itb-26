import {
  assessmentCompletions,
  assessmentDates,
  isNotGrantedError,
  setAssessmentCompletion,
  setAssessmentDates,
  type Person,
} from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { beforeEach, describe, expect, it } from "vitest";

import { addCluster, addProvince, addSchool, resetDatabase } from "./support/fixtures";

/**
 * **Assessment Dates — the data layer** (#626, ADR-0068): the open read, and the one Daring
 * Editor-guarded write that replaces a School's dates for one test. The callers are hand-built, for
 * the reason `assessment-completion.test.ts` gives.
 */
function caller(grants: Grant[], role: Role = "Staff"): Person {
  return {
    id: "00000000-0000-0000-0000-0000000000e1",
    fullName: "Orang",
    email: "orang@ditsama.itb.ac.id",
    role,
    grants,
  };
}

const editor = caller(["Daring Editor"]);

let schoolId: string;
let otherSchoolId: string;

beforeEach(async () => {
  await resetDatabase();
  const province = await addProvince("32", "Jawa Barat");
  const cluster = await addCluster({ slug: "klaster", name: "Klaster Satu" });
  const school = (slug: string) =>
    addSchool({ slug, name: slug, clusterId: cluster.id, provinceCode: province.code });
  schoolId = (await school("sekolah-satu")).id;
  otherSchoolId = (await school("sekolah-dua")).id;
});

/** This School's stored dates as short lines, for reading at a glance. */
async function stored(id = schoolId) {
  return (await assessmentDates(editor))
    .filter((row) => row.schoolId === id)
    .map((row) => `${row.kind} ${row.stream} ${row.heldOn}`);
}

const pretest = (dates: { stream: "STEM" | "Research"; heldOn: string }[], id = schoolId) =>
  setAssessmentDates(editor, { schoolId: id, kind: "pretest", dates });

describe("assessmentDates", () => {
  it("is empty before any date is set, and open to a Pimpinan and to Staff with no Grant", async () => {
    expect(await assessmentDates(caller([], "Pimpinan"))).toEqual([]);
    await pretest([{ stream: "STEM", heldOn: "2026-09-18" }]);

    const row = { schoolId, kind: "pretest", stream: "STEM", heldOn: "2026-09-18" };
    expect(await assessmentDates(caller([], "Pimpinan"))).toEqual([row]);
    expect(await assessmentDates(caller([]))).toEqual([row]);
  });

  it("reads in one stable order, whatever order they were saved in", async () => {
    await setAssessmentDates(editor, {
      schoolId,
      kind: "pretest",
      dates: [
        { stream: "STEM", heldOn: "2026-09-19" },
        { stream: "Research", heldOn: "2026-09-20" },
        { stream: "STEM", heldOn: "2026-09-18" },
      ],
    });
    await setAssessmentDates(editor, {
      schoolId,
      kind: "posttest",
      dates: [{ stream: "STEM", heldOn: "2026-12-04" }],
    });

    expect(await stored()).toEqual([
      "posttest STEM 2026-12-04",
      "pretest Research 2026-09-20",
      "pretest STEM 2026-09-18",
      "pretest STEM 2026-09-19",
    ]);
  });
});

describe("setAssessmentDates", () => {
  it("makes the stored dates exactly the list: adding, removing and clearing", async () => {
    expect(
      await pretest([
        { stream: "STEM", heldOn: "2026-09-18" },
        { stream: "Research", heldOn: "2026-09-18" },
      ]),
    ).toEqual({ outcome: "saved" });

    await pretest([
      { stream: "STEM", heldOn: "2026-09-18" },
      { stream: "STEM", heldOn: "2026-09-25" },
    ]);
    expect(await stored()).toEqual(["pretest STEM 2026-09-18", "pretest STEM 2026-09-25"]);

    expect(await pretest([])).toEqual({ outcome: "saved" });
    expect(await stored()).toEqual([]);
  });

  it("stores a repeated date once, and takes any date, past or future", async () => {
    await pretest([
      { stream: "STEM", heldOn: "2031-02-28" },
      { stream: "STEM", heldOn: "2019-01-01" },
      { stream: "STEM", heldOn: "2031-02-28" },
    ]);
    expect(await stored()).toEqual(["pretest STEM 2019-01-01", "pretest STEM 2031-02-28"]);
  });

  it("leaves the other test's dates and other Schools' alone", async () => {
    await setAssessmentDates(editor, {
      schoolId,
      kind: "posttest",
      dates: [{ stream: "STEM", heldOn: "2026-12-04" }],
    });
    await pretest([{ stream: "STEM", heldOn: "2026-09-18" }], otherSchoolId);

    await pretest([{ stream: "STEM", heldOn: "2026-09-19" }]);
    await pretest([]);

    expect(await stored()).toEqual(["posttest STEM 2026-12-04"]);
    expect(await stored(otherSchoolId)).toEqual(["pretest STEM 2026-09-18"]);
  });

  it("leaves the completion boxes as they were", async () => {
    const box = { schoolId, stream: "STEM", participantType: "Siswa", kind: "pretest" } as const;
    await setAssessmentCompletion(editor, { ...box, done: true });

    await pretest([{ stream: "Research", heldOn: "2026-09-18" }]);
    await pretest([]);

    expect(await assessmentCompletions(editor)).toEqual([box]);
  });

  it("answers an unknown School with a typed outcome, a malformed id included", async () => {
    const dates = [{ stream: "STEM", heldOn: "2026-09-18" }] as const;
    for (const id of ["00000000-0000-4000-8000-000000000000", "bukan-uuid"]) {
      expect(await pretest([...dates], id)).toEqual({ outcome: "no-such-school" });
      expect(await pretest([], id)).toEqual({ outcome: "no-such-school" });
    }
  });

  it.each(["2026-02-30", "2026-13-01", "2026-9-18", "18-09-2026", "", "0000-01-01", "infinity"])(
    "answers the invalid date %j with a typed outcome, and changes nothing",
    async (heldOn) => {
      await pretest([{ stream: "STEM", heldOn: "2026-09-18" }]);

      expect(
        await pretest([
          { stream: "STEM", heldOn: "2026-09-19" },
          { stream: "STEM", heldOn },
        ]),
      ).toEqual({ outcome: "invalid-date" });
      expect(await stored()).toEqual(["pretest STEM 2026-09-18"]);
    },
  );

  it("keeps exactly one of two lists saved at once, never a mix", async () => {
    for (let round = 0; round < 10; round += 1) {
      const lists = [
        [
          { stream: "STEM", heldOn: "2026-09-18" },
          { stream: "Research", heldOn: "2026-09-18" },
        ],
        [
          { stream: "STEM", heldOn: "2026-09-25" },
          { stream: "Research", heldOn: "2026-09-25" },
        ],
      ] as const;
      const results = await Promise.all(lists.map((dates) => pretest([...dates])));
      expect(results).toEqual([{ outcome: "saved" }, { outcome: "saved" }]);

      const days = new Set((await stored()).map((line) => line.split(" ")[2]));
      expect(await stored()).toHaveLength(2);
      expect(days.size).toBe(1);
    }
  });

  it("refuses a Pimpinan, Staff with no Grant, and Staff holding another one", async () => {
    const refused = [
      caller(["Daring Editor"], "Pimpinan"),
      caller([]),
      caller(["Perjadin Editor", "Dashboard Editor", "Dashboard Viewer", "Keuangan"]),
    ];
    for (const person of refused) {
      const refusal = await setAssessmentDates(person, {
        schoolId,
        kind: "pretest",
        dates: [{ stream: "STEM", heldOn: "2026-09-18" }],
      }).catch((error: unknown) => error);
      expect(isNotGrantedError(refusal)).toBe(true);
    }
    expect(await stored()).toEqual([]);
  });

  it("lets an Administrator write: Administrator implies Daring Editor", async () => {
    const result = await setAssessmentDates(caller(["Administrator"]), {
      schoolId,
      kind: "posttest",
      dates: [{ stream: "Research", heldOn: "2026-12-04" }],
    });
    expect(result).toEqual({ outcome: "saved" });
  });
});
