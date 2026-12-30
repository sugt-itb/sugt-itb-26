import { requirePerson } from "-/lib/person";
import { assessmentEditorData, hasGrant } from "@sugt/db/queries";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AssessmentEditor } from "../_assessment/assessment-editor";
import { setPretestCompletionAction, setPretestDatesAction } from "./actions";

export const metadata: Metadata = { title: "Pretest" };

/**
 * **Pretest** — where a grant-holder records which Schools have had their Pretest administered, per
 * Stream and participant-type (ticket #247). Four boxes a School: STEM·Siswa, STEM·GTK-MS,
 * Research·Siswa, Research·GTK-MS. Presence of a box = done. The School's Pretest dates are edited in
 * the same row (#628), and neither affects the other. `/posttest` is the same grid for the
 * other kind (#578), over the one shared `AssessmentEditor`.
 *
 * **The page is Daring Editor-only.** The Dashboard (`/`) redirects a grant-less Staff to `/pendamping`
 * (#322, ADR-0037); this surface goes further — it is a data-entry tool with nothing to show a
 * non-holder — so it gates *rendering* on the Daring Editor Grant (an Administrator implies it, `hasGrant`)
 * and `forbidden()`s everyone else into a 403. That is a courtesy gate: `requireGrant` inside
 * `setAssessmentCompletion` and `setAssessmentDates` is the real enforcement, since a layout does not
 * run before a Server Action. The sidebar hides the link from the same non-holders
 * (`sidebar-items.ts`), so the 403 is only ever reached by a direct URL.
 */
export default async function Page() {
  const person = await requirePerson();
  if (!hasGrant(person, "Daring Editor")) forbidden();

  const data = await assessmentEditorData(person, "pretest");

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-border px-4 py-5 sm:px-7">
        <h1 className="font-heading text-lg font-medium">Pretest</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tandai sekolah yang telah menyelesaikan Pretest, per Stream dan jenis peserta. Centang
          tersimpan otomatis. Tanggal Pretest diubah lewat tombol Ubah.
        </p>
      </header>

      <AssessmentEditor
        clusters={data.clusters}
        schools={data.schools}
        completions={data.completions}
        dates={data.dates}
        kind="pretest"
        setCompletion={setPretestCompletionAction}
        setDates={setPretestDatesAction}
      />
    </div>
  );
}
