import type { AssessmentKind } from "@sugt/domain";
import { asc } from "drizzle-orm";

import { db } from "../client";
import { cluster, school } from "../schema/reference";
import { assessmentCompletions, type AssessmentCompletion } from "./assessment-completion";
import type { Person } from "./caller";

/**
 * **The `/pretest` and `/posttest` editors' payload** (tickets #247, #578). The one round trip behind
 * the grant-gated completion grid: the four Clusters, all forty-seven Schools with their Cluster, and
 * the completions of the one `kind` asked for that are already ticked.
 *
 * **Reading is open** to any signed-in Person, like the Dashboard's rows — each page gates
 * *rendering* on the Daring Editor Grant as a courtesy, but the read itself carries no guard (the
 * write does, via `setAssessmentCompletion`). It reuses the tested `assessmentCompletions` read and
 * keeps only the rows of `kind`, so a grid cannot accidentally reflect the other assessment's rows.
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

  return { clusters, schools, completions };
}
