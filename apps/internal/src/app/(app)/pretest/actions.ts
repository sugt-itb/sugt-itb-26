"use server";

import { requirePerson } from "-/lib/person";
import { staffSurface } from "-/lib/staff-surface";
import {
  setAssessmentCompletion,
  type SetAssessmentCompletionResult,
  setAssessmentDates,
  type SetAssessmentDatesResult,
} from "@sugt/db/queries";
import { revalidatePath } from "next/cache";

import type { AssessmentBoxInput, AssessmentDatesInput } from "../_assessment/assessment-derive";

/**
 * **The `/pretest` grid's tick** — tick or un-tick a Pretest box, behind
 * `requireGrant(person, "Daring Editor")` inside the `@sugt/db` write (ADR-0028, #246).
 * `staffSurface` turns a non-holder's `NotGrantedError` into a 403 — the page hides the grid from
 * non-holders and its route gate refuses them, but a layout does not run before a Server Action, so
 * this guard is the real enforcement even against a direct call.
 *
 * `kind` is fixed to `"pretest"` here, on the server: the browser never sends it, and `/posttest` has
 * its own action (#578). On success it revalidates `/pretest` (so a reload reflects the true state
 * and the optimistic UI falls back to it) and `/` (the Dashboard, whose card and table read the same
 * rows).
 */
export async function setPretestCompletionAction(
  input: AssessmentBoxInput,
): Promise<SetAssessmentCompletionResult> {
  const person = await requirePerson();

  const result = await staffSurface(() =>
    setAssessmentCompletion(person, { ...input, kind: "pretest" }),
  );
  revalidatePath("/pretest");
  revalidatePath("/");
  return result;
}

/**
 * **The `/pretest` grid's Ubah tanggal** (#628) — make one School's Pretest dates exactly the list
 * sent. The guard, the 403 and the fixed `kind` are as above; `kind` comes after the spread, so a
 * forged one is overwritten. A date ticks no box and changes no progress figure, so what it
 * revalidates is `/pretest` and `/kalender`, not the Dashboard.
 */
export async function setPretestDatesAction(
  input: AssessmentDatesInput,
): Promise<SetAssessmentDatesResult> {
  const person = await requirePerson();

  const result = await staffSurface(() =>
    setAssessmentDates(person, { ...input, kind: "pretest" }),
  );
  revalidatePath("/pretest");
  revalidatePath("/kalender");
  return result;
}
