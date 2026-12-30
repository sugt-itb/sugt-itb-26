import type { AssessmentKind } from "@sugt/domain";
import { asc } from "drizzle-orm";

import { db } from "../client";
import { cluster, school } from "../schema/reference";
import { assessmentCompletions, type AssessmentCompletion } from "./assessment-completion";
import { assessmentDates, type AssessmentDate } from "./assessment-dates";
import type { Person } from "./caller";

/**
 * **The `/pretest` and `/posttest` editors' payload** (tickets #247, #578, #628). The one round
 * trip behind the grant-gated grid: the four Clusters, all forty-seven Schools with their Cluster, and
 * of the one `kind` asked for, the completions already ticked and the Assessment Dates.
 *
 * **Reading is open** to any signed-in Person, like the Dashboard's rows — each page gates
 * *rendering* on the Daring Editor Grant as a courtesy, but the read itself carries no guard (the
 * writes do, in `setAssessmentCompletion` and `setAssessmentDates`). It reuses the tested
 * `assessmentCompletions` and `assessmentDates` reads and keeps only the rows of `kind`, so a grid
 * cannot accidentally reflect the other assessment's rows.
 *
 * The `scope` aggregate returns the same Cluster+School shape, but it takes a `ServiceCaller` (the
 * public wire contract) — an internal page holding a `Person` needs its own read, so this is it,
 * ordered the way the grid renders: Clusters by name, Schools by name within each.
 */
export type AssessmentCluster = { id: string; name: string };
export type AssessmentSchool = { id: string; name: string; clusterId: string };

export type AssessmentEditorData = {
  clusters: AssessmentCluster[];
  schools: AssessmentSchool[];
  /** The already-ticked boxes, as bare tuples. Every `kind` is the one asked for. */
  completions: AssessmentCompletion[];
  /** Every School's dates for this test. Every `kind` is the one asked for. */
  dates: AssessmentDate[];
};

export async function assessmentEditorData(
  caller: Person,
  kind: AssessmentKind,
): Promise<AssessmentEditorData> {
  const clusters = await db
    .select({ id: cluster.id, name: cluster.name })
    .from(cluster)
    .orderBy(asc(cluster.name), asc(cluster.id));

  const schools = await db
    .select({ id: school.id, name: school.name, clusterId: school.clusterId })
    .from(school)
    .orderBy(asc(school.name), asc(school.id));

  const completions = (await assessmentCompletions(caller)).filter((c) => c.kind === kind);

  const dates = (await assessmentDates(caller)).filter((d) => d.kind === kind);

  return { clusters, schools, completions, dates };
}
