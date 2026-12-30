import { requirePerson } from "-/lib/person";
import { assessmentEditorData, hasGrant } from "@sugt/db/queries";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AssessmentEditor } from "../_assessment/assessment-editor";
import { setPosttestCompletionAction, setPosttestDatesAction } from "./actions";

export const metadata: Metadata = { title: "Posttest" };

/**
 * **Posttest** — where a grant-holder records which Schools have had their Posttest administered
 * (#578): `/pretest`'s grid for the other kind, over the one shared `AssessmentEditor`. A separate
 * route because the two are entered at different points in the Programme.
 *
 * **Nothing here orders the two.** A box can be ticked whether or not the School's Pretest is ticked
 * or its Sessions are delivered.
 *
 * Daring Editor-only, exactly as `/pretest` is: this `forbidden()` is the courtesy gate, and
 * `requireGrant` inside `setAssessmentCompletion` and `setAssessmentDates` is the enforcement.
 */
export default async function Page() {
  const person = await requirePerson();
  if (!hasGrant(person, "Daring Editor")) forbidden();

  const data = await assessmentEditorData(person, "posttest");

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-border px-4 py-5 sm:px-7">
        <h1 className="font-heading text-lg font-medium">Posttest</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tandai sekolah yang telah menyelesaikan Posttest, per Stream dan jenis peserta. Centang
          tersimpan otomatis. Tanggal Posttest diubah lewat tombol Ubah.
        </p>
      </header>

      <AssessmentEditor
        clusters={data.clusters}
        schools={data.schools}
        completions={data.completions}
        dates={data.dates}
        kind="posttest"
        setCompletion={setPosttestCompletionAction}
        setDates={setPosttestDatesAction}
      />
    </div>
  );
}
