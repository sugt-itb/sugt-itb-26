import { updateOnlineSessionAction } from "-/app/(app)/sesi-daring/[id]/actions";
import {
  arrangeOnlineSessionAction,
  createSessionMaterialAction,
} from "-/app/(app)/sesi-daring/baru/actions";
import { ArrangeOnlineSessionForm } from "-/components/arrange-online-session-form";
import {
  ADD_MATERIAL_VALUE,
  materialOptions,
  withMaterial,
} from "-/components/material-combobox-options";
import { OnlineSessionDirectoryList } from "-/components/online-session-directory-list";
import { OnlineSessionFields } from "-/components/online-session-fields";
import { requirePerson } from "-/lib/person";
import { db, schema } from "@sugt/db";
import type { DirectoryOnlineSession, OnlineSessionDetail, Person } from "@sugt/db/queries";
import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { digestOf, FORBIDDEN } from "./support/drive";
import {
  addCluster,
  addPerson,
  addProvince,
  addSchool,
  addSessionMaterial,
  resetDatabase,
  withGrant,
} from "./support/fixtures";

/**
 * **Materi on the online Session screens** (#593): the picker on Catat Sesi daring and Ubah Sesi,
 * the detail row and the table column. The Server Actions are driven against a real database; the
 * picker's option list is checked through its pure seam, and the read-only surfaces are rendered.
 * Every Materi name here is made up: the repository is public.
 */

vi.mock("-/lib/person", () => ({ requirePerson: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

async function daringEditor(): Promise<Person> {
  return withGrant(
    await addPerson({ fullName: "Rina Nurhayati", email: "rina@ditsama.itb.ac.id", role: "Staff" }),
    "Daring Editor",
  );
}

async function oneSchool() {
  await addProvince("JB", "Jawa Barat");
  const cluster = await addCluster({ slug: "cluster-materi", name: "Cluster Materi" });
  return addSchool({
    slug: "sma-contoh",
    name: "SMA Contoh",
    clusterId: cluster.id,
    provinceCode: "JB",
  });
}

function input(schoolId: string, materialId: string | null) {
  return {
    schoolId,
    heldOn: "2026-01-15",
    startsAt: "09:30",
    endsAt: "11:00",
    pengajarSiswaName: "Pengajar Siswa",
    pengajarGtkMsName: "Pengajar GTK-MS",
    materialId,
  };
}

async function materialIdOf(sessionId: string) {
  const [row] = await db
    .select({ materialId: schema.session.materialId })
    .from(schema.session)
    .where(eq(schema.session.id, sessionId));
  return row!.materialId;
}

describe("the Materi Server Actions", () => {
  beforeEach(async () => {
    await resetDatabase();
    // `forbidden()` throws its 403 only with Next's auth interrupts on, as `next.config.ts` sets.
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "1");
  });

  it("records with a Materi added from the picker, edits it to another, then clears it", async () => {
    vi.mocked(requirePerson).mockResolvedValue(await daringEditor());
    const school = await oneSchool();
    const other = await addSessionMaterial("Materi Lain");

    const added = await createSessionMaterialAction("  Materi Baru ");
    if (added.kind !== "created") throw new Error(`not created: ${added.kind}`);
    const recorded = await arrangeOnlineSessionAction(input(school.id, added.id));
    if (recorded.outcome !== "recorded") throw new Error(`not recorded: ${recorded.outcome}`);
    expect(await materialIdOf(recorded.sessionId)).toBe(added.id);

    expect(await updateOnlineSessionAction(recorded.sessionId, input(school.id, other.id))).toEqual(
      { outcome: "updated" },
    );
    expect(await materialIdOf(recorded.sessionId)).toBe(other.id);

    expect(await updateOnlineSessionAction(recorded.sessionId, input(school.id, null))).toEqual({
      outcome: "updated",
    });
    expect(await materialIdOf(recorded.sessionId)).toBeNull();
  });

  it("selects the existing Materi for a name typed in another case, adding no row", async () => {
    vi.mocked(requirePerson).mockResolvedValue(await daringEditor());
    const existing = await addSessionMaterial("Materi Contoh");

    expect(await createSessionMaterialAction("MATERI contoh")).toEqual({
      kind: "exists",
      id: existing.id,
      name: "Materi Contoh",
    });
    expect(await db.select().from(schema.sessionMaterial)).toHaveLength(1);
  });

  it("refuses Staff without Daring Editor with a 403, writing nothing", async () => {
    vi.mocked(requirePerson).mockResolvedValue(
      await addPerson({ fullName: "Staf Biasa", email: "staf@ditsama.itb.ac.id", role: "Staff" }),
    );
    const school = await oneSchool();
    const material = await addSessionMaterial("Materi Contoh");

    expect(await digestOf(createSessionMaterialAction("Materi Lain"))).toBe(FORBIDDEN);
    expect(await digestOf(arrangeOnlineSessionAction(input(school.id, material.id)))).toBe(
      FORBIDDEN,
    );
    expect(await db.select().from(schema.sessionMaterial)).toHaveLength(1);
    expect(await db.select().from(schema.session)).toEqual([]);
  });
});

describe("the Materi picker's options", () => {
  const materials = [
    { id: "m-1", name: "Berpikir Kritis" },
    { id: "m-2", name: "Literasi Data" },
  ];

  it("lists every Materi, and offers no add item for an empty query", () => {
    expect(materialOptions(materials, "  ")).toEqual([
      { value: "m-1", label: "Berpikir Kritis" },
      { value: "m-2", label: "Literasi Data" },
    ]);
  });

  it("adds a last Tambah materi item for a name no Materi has", () => {
    expect(materialOptions(materials, "  Etika Riset ")).toEqual([
      { value: "m-1", label: "Berpikir Kritis" },
      { value: "m-2", label: "Literasi Data" },
      { value: ADD_MATERIAL_VALUE, label: 'Tambah materi "Etika Riset"' },
    ]);
  });

  it("offers no add item for an existing name in another case or with spaces", () => {
    expect(materialOptions(materials, " literasi DATA ")).toHaveLength(2);
  });

  it("keeps an added Materi in name order, and does not repeat an existing one", () => {
    const added = withMaterial(materials, { id: "m-3", name: "etika Riset" });
    expect(added.map((m) => m.name)).toEqual(["Berpikir Kritis", "etika Riset", "Literasi Data"]);
    expect(withMaterial(materials, { id: "m-2", name: "Literasi Data" })).toBe(materials);
  });
});

const detail: OnlineSessionDetail = {
  id: "5e5510a0-0000-4000-8000-000000000001",
  schoolId: "s-1",
  schoolName: "SMA Contoh",
  schoolSlug: "sma-contoh",
  heldOn: "2026-01-15",
  startsAt: "09:30:00",
  endsAt: "11:00:00",
  timeZone: "WIB",
  pengajarSiswaName: "Pengajar Siswa",
  pengajarGtkMsName: "Pengajar GTK-MS",
  status: "delivered",
  cancelledReason: null,
  materialId: "m-1",
  materialName: "Berpikir Kritis",
  schools: [],
  materials: [{ id: "m-1", name: "Berpikir Kritis" }],
};

/** The text of the `<dd>` after the `<dt>` labelled `label`. */
function rowValue(html: string, label: string): string | undefined {
  return new RegExp(`<dt[^>]*>${label}</dt><dd[^>]*>([^<]*)</dd>`).exec(html)?.[1];
}

describe("Materi on the read-only surfaces", () => {
  it("shows the Materi on the detail, or a dash, with no editing for a reader", () => {
    const reader = renderToStaticMarkup(
      <OnlineSessionFields
        session={detail}
        canEdit={false}
      />,
    );
    expect(rowValue(reader, "Materi")).toBe("Berpikir Kritis");
    expect(reader).not.toContain("Ubah Sesi");

    const none = renderToStaticMarkup(
      <OnlineSessionFields
        session={{ ...detail, materialId: null, materialName: null }}
        canEdit={false}
      />,
    );
    expect(rowValue(none, "Materi")).toBe("—");
  });

  it("offers an optional Materi field on Catat Sesi daring, reading Tanpa materi", () => {
    const html = renderToStaticMarkup(
      <ArrangeOnlineSessionForm
        school={{ id: "s-1", name: "SMA Contoh", kabupatenKota: "Kota Contoh", timeZone: "WIB" }}
        materials={[{ id: "m-1", name: "Berpikir Kritis" }]}
      />,
    );
    expect(html).toMatch(/<label[^>]*>Materi<\/label>/);
    expect(html).toContain('placeholder="Tanpa materi"');
  });

  it("adds a Materi column to the table, with a dash when none is set", () => {
    const row = (id: string, materialName: string | null): DirectoryOnlineSession => ({
      id,
      schoolName: "SMA Contoh",
      heldOn: "2026-01-15",
      startsAt: "09:30:00",
      endsAt: "11:00:00",
      status: "delivered",
      materialId: materialName === null ? null : "m-1",
      materialName,
    });
    const html = renderToStaticMarkup(
      <OnlineSessionDirectoryList
        sessions={[
          row("5e5510a0-0000-4000-8000-000000000001", "Berpikir Kritis"),
          row("5e5510a0-0000-4000-8000-000000000002", null),
        ]}
      />,
    );
    const headers = [...html.matchAll(/<th[^>]*>(?:<[^>]+>)*([^<]+)/g)].map((m) => m[1]);
    expect(headers).toContain("Materi");
    const cells = [...html.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]);
    expect(cells).toContain("Berpikir Kritis");
    expect(cells).toContain("—");
  });
});
