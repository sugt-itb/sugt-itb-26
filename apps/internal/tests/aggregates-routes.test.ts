import { GET as deliveryRoute } from "-/app/api/aggregates/delivery/route";
import { GET as scopeRoute } from "-/app/api/aggregates/scope/route";
import { beforeEach, describe, expect, it } from "vitest";

import { addCluster, addProvince, addSchool, resetDatabase } from "./support/fixtures";

/**
 * **The aggregates route handlers** — the shared-secret gate in front of the two payloads.
 *
 * The handlers are exercised the way `sign-in.ts` exercises the auth handler: a real `Request` in,
 * a real `Response` out, no Next.js server and no browser. What these prove is the gate and the
 * edge work the query tests cannot — the 401 on a wrong or missing secret (so the routes are never
 * browser-reachable) and the `version` stamp.
 */
const SECRET = "test-aggregates-secret";
const ORIGIN = "http://localhost:3001";
const authed = (path: string) =>
  new Request(`${ORIGIN}${path}`, { headers: { authorization: `Bearer ${SECRET}` } });

async function oneSchool() {
  await addProvince("JB", "Jawa Barat");
  const cluster = await addCluster({ slug: "alpha", name: "Cluster Alpha" });
  return addSchool({ slug: "sman-1", name: "SMAN 1", clusterId: cluster.id, provinceCode: "JB" });
}

describe("the aggregates gate", () => {
  beforeEach(resetDatabase);

  it("401s a request with no Authorization header — the routes are never browser-reachable", async () => {
    const res = await scopeRoute(new Request(`${ORIGIN}/api/aggregates/scope`));
    expect(res.status).toBe(401);
  });

  it("401s a wrong secret, on every route", async () => {
    const wrong = () => new Request(`${ORIGIN}/x`, { headers: { authorization: "Bearer nope" } });
    expect((await scopeRoute(wrong())).status).toBe(401);
    expect((await deliveryRoute(wrong())).status).toBe(401);
  });

  it("serves the scope payload with a version and no derived counts, to a valid secret", async () => {
    await oneSchool();

    const res = await scopeRoute(authed("/api/aggregates/scope"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.version).toBe(1);
    expect(body.clusters).toHaveLength(1);
    expect(body.schools[0]).toMatchObject({ slug: "sman-1", provinceName: "Jawa Barat" });
  });

  it("serves the delivery payload with a version", async () => {
    await oneSchool();
    const res = await deliveryRoute(authed("/api/aggregates/delivery"));
    const body = await res.json();
    expect(body).toMatchObject({ version: 1, deliveredTotal: 0 });
    expect(body.perCluster).toHaveLength(1);
  });
});
