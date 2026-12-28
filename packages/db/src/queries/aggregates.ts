import { asc, eq } from "drizzle-orm";

import { db } from "../client";
import { session } from "../schema/delivery";
import { cluster, province, school } from "../schema/reference";
import type { ServiceCaller } from "./caller";
import { deliveredSessionCount, onDeliveredSessions } from "./delivered-sessions";

/**
 * **The aggregates** — the two payloads `@sugt/public` reads, and the one part of the query layer
 * whose caller is the [`ServiceCaller`](./caller.ts) arm rather than a `Person`. There is no
 * Staff-only choke point here and no role check: the arm *is* the check, and the shared-secret gate
 * that produces it lives in `@sugt/internal`'s route handlers, which is the only place a
 * `ServiceCaller` is ever minted (`docs/adr/0008-…`).
 *
 * **These two functions sit in one module, against the one-function-per-surface grain**, because
 * they are not two internal screens — they are one external contract with two payloads split by
 * lifetime (ADR-0008's endpoint contract: scope changes ~never, delivery accrues weekly).
 *
 * The `version` integer each payload carries is stamped in `@sugt/internal`, not here: it is a fact
 * about the wire contract, not about the database.
 */

/** One of the four Clusters, with the Topic it works on and the Problem it addresses. */
export type ScopeCluster = {
  id: string;
  slug: string;
  name: string;
  topic: string;
  problem: string;
};

/**
 * One School with where it is and which Cluster it belongs to. **No count travels beside this
 * list** — `47 Sekolah · 16 provinsi` is `schools.length` and the number of distinct
 * `provinceCode`s, derived by the reader, never a figure sent alongside that could disagree with
 * the list it summarises.
 */
export type ScopeSchool = {
  id: string;
  slug: string;
  name: string;
  kabupatenKota: string;
  provinceCode: string;
  provinceName: string;
  clusterId: string;
  clusterSlug: string;
};

/** The scope payload's data: the four Clusters and all forty-seven Schools. */
export type ScopeData = {
  clusters: ScopeCluster[];
  schools: ScopeSchool[];
};

/** One Cluster's delivered-Session count. **Per Cluster, never per School** — no public surface needs a School's own figure, so none is exposed here. */
export type ClusterDelivery = {
  clusterId: string;
  clusterSlug: string;
  delivered: number;
};

/**
 * The delivery payload's data: the delivered total and the same figure split by Cluster.
 *
 * **No denominator travels.** Total possible Sessions is `TOTAL_SESSIONS_PER_SCHOOL` in
 * `@sugt/domain` times the School count the scope payload already carries, computed by the reader —
 * the same reasoning `./delivered-sessions.ts` gives for keeping the denominator out of Coverage.
 * Arranged and cancelled Sessions count for nothing, by that module's rule.
 */
export type DeliveryData = {
  deliveredTotal: number;
  perCluster: ClusterDelivery[];
};

/**
 * The scope payload: the four Clusters, and all forty-seven Schools with province and Cluster. Two
 * queries because the two lists are independent — a Cluster fold like Coverage's would only nest
 * one inside the other, and the public Cluster and School pages want them flat.
 */
export async function scope(_caller: ServiceCaller): Promise<ScopeData> {
  const clusters = await db
    .select({
      id: cluster.id,
      slug: cluster.slug,
      name: cluster.name,
      topic: cluster.topic,
      problem: cluster.problem,
    })
    .from(cluster)
    .orderBy(asc(cluster.name), asc(cluster.id));

  const schools = await db
    .select({
      id: school.id,
      slug: school.slug,
      name: school.name,
      kabupatenKota: school.kabupatenKota,
      provinceCode: province.code,
      provinceName: province.name,
      clusterId: cluster.id,
      clusterSlug: cluster.slug,
    })
    .from(school)
    // Both inner: `province_code` and `cluster_id` are NOT NULL, so neither is ever a School with
    // no Province or no Cluster to render.
    .innerJoin(province, eq(province.code, school.provinceCode))
    .innerJoin(cluster, eq(cluster.id, school.clusterId))
    .orderBy(asc(school.name), asc(school.id));

  return { clusters, schools };
}

/**
 * The delivery payload: the delivered total and the delivered count per Cluster. One query grouped
 * by Cluster; the total is the sum of those counts, which is exact because every delivered Session's
 * School has a Cluster (`school.cluster_id` is NOT NULL).
 */
export async function delivery(_caller: ServiceCaller): Promise<DeliveryData> {
  const perCluster = await db
    .select({
      clusterId: cluster.id,
      clusterSlug: cluster.slug,
      delivered: deliveredSessionCount,
    })
    .from(cluster)
    .innerJoin(school, eq(school.clusterId, cluster.id))
    // The delivered filter is in the JOIN, not a WHERE, so a Cluster that has delivered nothing
    // still appears at zero rather than dropping out — the reason `./delivered-sessions.ts` gives.
    .leftJoin(session, onDeliveredSessions)
    .groupBy(cluster.id)
    .orderBy(asc(cluster.name), asc(cluster.id));

  const deliveredTotal = perCluster.reduce((sum, row) => sum + row.delivered, 0);
  return { deliveredTotal, perCluster };
}
