"use server";

import { requirePerson } from "-/lib/person";
import { staffSurface } from "-/lib/staff-surface";
import { setAssessmentCompletion, type SetAssessmentCompletionResult } from "@sugt/db/queries";
import { revalidatePath } from "next/cache";

import type { AssessmentBoxInput } from "../_assessment/assessment-derive";

/**
 * **The `/posttest` grid's one write** (#578) — `setPretestCompletionAction`'s twin, with `kind`
 * fixed to `"posttest"` on the server. The same `requireGrant(person, "Daring Editor")` inside the
 * write is the enforcement, and `staffSurface` turns its refusal into a 403.
 *
 * It revalidates `/posttest` and `/`. `/sekolah` and `/sekolah/[slug]` read the same rows but need
 * none: both render on every request.
 */
export async function setPosttestCompletionAction(
  input: AssessmentBoxInput,
): Promise<SetAssessmentCompletionResult> {
  const person = await requirePerson();

  const result = await staffSurface(() =>
    setAssessmentCompletion(person, { ...input, kind: "posttest" }),
  );
  revalidatePath("/posttest");
  revalidatePath("/");
  return result;
}
