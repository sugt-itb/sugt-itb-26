import { delivery, scope, type ServiceCaller } from "@sugt/db/queries";
import { beforeEach, describe, expect, it } from "vitest";

import { addCluster, addProvince, addSchool, addSession, resetDatabase } from "./support/fixtures";

/**
 * **The aggregates payloads** — the two the public site reads, through the `ServiceCaller` arm.
 *
 * Unlike a `Person`, a `ServiceCaller` has no resolution seam to drive: the shared-secret gate that
 * mints one lives in the route handler, tested separately in `aggregates-routes.test.ts`. Here the
 * arm is constructed directly, because these assertions are about the SQL the two queries run, not
 * about the gate. What is asserted is the payload a public page renders, never a particular join.
 */
const service: ServiceCaller = { kind: "service" };

describe("the scope payload", () => {
  beforeEach(resetDatabase);

  it("carries the Clusters with Topic and Problem, and every School with province and Cluster", async () => {
    await addProvince("JB", "Jawa Barat");
    await addProvince("DKI", "DKI Jakarta");
    const alpha = await addCluster({
      slug: "alpha",
      name: "Cluster Alpha",
      topic: "Mitigasi Bencana",
      problem: "Peringatan dini banjir",
    });
    const beta = await addCluster({
      slug: "beta",
      name: "Cluster Beta",
      topic: "Ketahanan Pangan",
      problem: "Hama padi",
    });
    await addSchool({ slug: "sman-1", name: "SMAN 1", clusterId: alpha.id, provinceCode: "JB" });
    await addSchool({
      slug: "sman-2",
      name: "SMAN 2",
      clusterId: beta.id,
      provinceCode: "DKI",
      kabupatenKota: "Jakarta Pusat",
    });

    const payload = await scope(service);

    expect(payload.clusters).toEqual([
      {
        id: alpha.id,
        slug: "alpha",
        name: "Cluster Alpha",
        topic: "Mitigasi Bencana",
        problem: "Peringatan dini banjir",
      },
      {
        id: beta.id,
        slug: "beta",
        name: "Cluster Beta",
        topic: "Ketahanan Pangan",
        problem: "Hama padi",
      },
    ]);
    expect(payload.schools).toEqual([
      expect.objectContaining({
        slug: "sman-1",
        name: "SMAN 1",
        provinceCode: "JB",
        provinceName: "Jawa Barat",
        clusterId: alpha.id,
        clusterSlug: "alpha",
      }),
      expect.objectContaining({
        slug: "sman-2",
        name: "SMAN 2",
        kabupatenKota: "Jakarta Pusat",
        provinceCode: "DKI",
        provinceName: "DKI Jakarta",
        clusterId: beta.id,
        clusterSlug: "beta",
      }),
    ]);
  });

  it("sends no figures — `47 Sekolah · 16 provinsi` is derived from the School list", async () => {
    await addProvince("JB", "Jawa Barat");
    await addProvince("DKI", "DKI Jakarta");
    const alpha = await addCluster({ slug: "alpha", name: "Cluster Alpha" });
    await addSchool({ slug: "a", name: "A", clusterId: alpha.id, provinceCode: "JB" });
    await addSchool({ slug: "b", name: "B", clusterId: alpha.id, provinceCode: "JB" });
    await addSchool({ slug: "c", name: "C", clusterId: alpha.id, provinceCode: "DKI" });

    const payload = await scope(service);

    // No count field exists to disagree with the list; both figures are read off it.
    expect(payload).not.toHaveProperty("schoolCount");
    expect(payload).not.toHaveProperty("provinceCount");
    expect(payload.schools).toHaveLength(3);
    expect(new Set(payload.schools.map((s) => s.provinceCode)).size).toBe(2);
  });
});

describe("the delivery payload", () => {
  beforeEach(resetDatabase);

  it("carries a delivered total and a per-Cluster count, and counts delivered Sessions only", async () => {
    await addProvince("JB", "Jawa Barat");
    const alpha = await addCluster({ slug: "alpha", name: "Cluster Alpha" });
    const beta = await addCluster({ slug: "beta", name: "Cluster Beta" });
    const busy = await addSchool({
      slug: "s1",
      name: "S1",
      clusterId: alpha.id,
      provinceCode: "JB",
    });
    const other = await addSchool({
      slug: "s2",
      name: "S2",
      clusterId: beta.id,
      provinceCode: "JB",
    });

    await addSession({
      schoolId: busy.id,
      heldOn: "2026-09-01",
      status: "delivered",
    });
    await addSession({
      schoolId: busy.id,
      heldOn: "2026-09-08",
      status: "delivered",
    });
    await addSession({
      schoolId: busy.id,
      heldOn: "2026-09-15",
      status: "arranged",
    });
    await addSession({
      schoolId: busy.id,
      heldOn: "2026-09-22",
      status: "cancelled",
    });
    await addSession({
      schoolId: other.id,
      heldOn: "2026-09-02",
      status: "delivered",
    });

    const payload = await delivery(service);

    expect(payload.deliveredTotal).toBe(3);
    expect(payload.perCluster).toEqual([
      { clusterId: alpha.id, clusterSlug: "alpha", delivered: 2 },
      { clusterId: beta.id, clusterSlug: "beta", delivered: 1 },
    ]);
    // Per School is never exposed — no public surface needs it.
    expect(JSON.stringify(payload)).not.toContain(busy.id);
  });

  it("reports zero for a Cluster nobody has reached, rather than dropping it", async () => {
    await addProvince("JB", "Jawa Barat");
    const alpha = await addCluster({ slug: "alpha", name: "Cluster Alpha" });
    await addSchool({ slug: "s1", name: "S1", clusterId: alpha.id, provinceCode: "JB" });

    const payload = await delivery(service);

    expect(payload.deliveredTotal).toBe(0);
    expect(payload.perCluster).toEqual([
      { clusterId: alpha.id, clusterSlug: "alpha", delivered: 0 },
    ]);
  });
});

describe("the ServiceCaller arm", () => {
  beforeEach(resetDatabase);

  it("refuses no one by role — the ServiceCaller reads on its own arm", async () => {
    // The arm is the check: there is no Person or Role here to narrow further, so both payloads take
    // it and neither runs `requireStaff`.
    await expect(scope(service)).resolves.toBeTruthy();
    await expect(delivery(service)).resolves.toBeTruthy();
  });
});
