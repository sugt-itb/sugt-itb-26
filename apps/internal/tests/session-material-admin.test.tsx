import {
  deleteSessionMaterialAction,
  renameSessionMaterialAction,
} from "-/app/(app)/pengaturan/actions";
import Page from "-/app/(app)/pengaturan/page";
import {
  deleteRefusal,
  renameRefusal,
  usageLabel,
} from "-/app/(app)/pengaturan/session-materials-section";
import { requirePerson } from "-/lib/person";
import { db, schema } from "@sugt/db";
import type { Person } from "@sugt/db/queries";
import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { digestOf, FORBIDDEN } from "./support/drive";
import {
  addCluster,
  addPerson,
  addProvince,
  addSchool,
  addSession,
  addSessionMaterial,
  resetDatabase,
  withGrant,
} from "./support/fixtures";

/**
 * **Materi Sesi Daring on `/pengaturan`** (#594): an Administrator renames a Materi or deletes an
 * unused one. The section is rendered through the page, and the Server Actions run against a real
 * database. Every Materi name here is made up: the repository is public.
 */

vi.mock("-/lib/person", () => ({ requirePerson: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(async () => {
  await resetDatabase();
  vi.unstubAllEnvs();
  // `forbidden()` throws its 403 only with Next's auth interrupts on, as `next.config.ts` sets.
  vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "1");
});

async function administrator(): Promise<Person> {
  return withGrant(
    await addPerson({ fullName: "Admin Contoh", email: "admin@ditsama.itb.ac.id", role: "Staff" }),
    "Administrator",
  );
}

async function daringEditor(): Promise<Person> {
  return withGrant(
    await addPerson({ fullName: "Rina Nurhayati", email: "rina@ditsama.itb.ac.id", role: "Staff" }),
    "Daring Editor",
  );
}

/** One Materi used by one online Session, and one used by none. */
async function scene() {
  await addProvince("JB", "Jawa Barat");
  const cluster = await addCluster({ slug: "cluster-materi", name: "Cluster Materi" });
  const school = await addSchool({
    slug: "sma-contoh",
    name: "SMA Contoh",
    clusterId: cluster.id,
    provinceCode: "JB",
  });
  const used = await addSessionMaterial("Materi Terpakai");
  const unused = await addSessionMaterial("Materi Kosong");
  const online = await addSession({ schoolId: school.id, heldOn: "2026-01-15" });
  await db
    .update(schema.session)
    .set({ materialId: used.id })
    .where(eq(schema.session.id, online.id));
  return { used, unused, online };
}

const renderPage = async () =>
  renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) } as never));

/** The section's markup: from its title to the end of the page. */
const section = (html: string) => html.slice(html.indexOf("Materi Sesi Daring"));

describe("the Materi Sesi Daring section", () => {
  it("lists each Materi with its usage, and disables Hapus on one in use", async () => {
    vi.mocked(requirePerson).mockResolvedValue(await administrator());
    await scene();

    const html = section(await renderPage());

    expect(html).toContain("Materi Kosong");
    expect(html).toContain("Belum dipakai");
    expect(html).toContain("Materi Terpakai");
    expect(html).toContain("Dipakai 1 Sesi daring · tidak bisa dihapus");
    // Kosong sorts first, so the first Hapus is enabled and the second, on the used one, is not.
    const hapus = [...html.matchAll(/<button[^>]*>Hapus<\/button>/g)].map((m) => m[0]);
    expect(hapus).toHaveLength(2);
    expect(hapus[0]).not.toMatch(/\sdisabled=""/);
    expect(hapus[1]).toMatch(/\sdisabled=""/);
  });

  it("shows an empty state when there is no Materi", async () => {
    vi.mocked(requirePerson).mockResolvedValue(await administrator());

    expect(section(await renderPage())).toContain("Belum ada Materi.");
  });

  it("is behind the page's 403 for a Daring Editor without Administrator", async () => {
    vi.mocked(requirePerson).mockResolvedValue(await daringEditor());

    expect(await digestOf(renderPage())).toBe(FORBIDDEN);
  });
});

describe("the Materi Server Actions on /pengaturan", () => {
  it("renames a Materi, and deletes an unused one but not one in use", async () => {
    vi.mocked(requirePerson).mockResolvedValue(await administrator());
    const { used, unused } = await scene();

    expect(await renameSessionMaterialAction(used.id, " Materi Diperbaiki ")).toEqual({
      outcome: "renamed",
      name: "Materi Diperbaiki",
    });
    expect(await deleteSessionMaterialAction(used.id)).toEqual({
      outcome: "in-use",
      sessionCount: 1,
    });
    expect(await deleteSessionMaterialAction(unused.id)).toEqual({ outcome: "deleted" });
    expect((await db.select().from(schema.sessionMaterial)).map((m) => m.name)).toEqual([
      "Materi Diperbaiki",
    ]);
  });

  it("refuses a Daring Editor without Administrator with a 403, changing nothing", async () => {
    vi.mocked(requirePerson).mockResolvedValue(await daringEditor());
    const { used, unused } = await scene();

    expect(await digestOf(renameSessionMaterialAction(used.id, "Materi Lain"))).toBe(FORBIDDEN);
    expect(await digestOf(deleteSessionMaterialAction(unused.id))).toBe(FORBIDDEN);
    expect((await db.select().from(schema.sessionMaterial)).map((m) => m.name).sort()).toEqual([
      "Materi Kosong",
      "Materi Terpakai",
    ]);
  });
});

describe("what the section says", () => {
  it("names the usage, the clash and the reason a delete was refused", () => {
    expect(usageLabel(0)).toBe("Belum dipakai");
    expect(usageLabel(3)).toBe("Dipakai 3 Sesi daring");
    expect(renameRefusal({ outcome: "duplicate", name: "Materi Kosong" })).toBe(
      'Sudah ada Materi bernama "Materi Kosong". Pilih nama lain.',
    );
    expect(deleteRefusal({ outcome: "in-use", sessionCount: 3 })).toBe(
      "Materi ini tidak bisa dihapus: Dipakai 3 Sesi daring.",
    );
    expect(renameRefusal({ outcome: "blank" })).toBe("Nama Materi tidak boleh kosong.");
    expect(renameRefusal({ outcome: "not-found" })).toBe(
      "Materi ini sudah dihapus. Muat ulang halaman.",
    );
    expect(deleteRefusal({ outcome: "not-found" })).toBe(
      "Materi ini sudah dihapus. Muat ulang halaman.",
    );
  });
});
