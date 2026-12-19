import { db, schema } from "@sugt/db";
import {
  arrangeOnlineSession,
  arrangeOnlineSessionAt,
  arrangeOnlineSessionForm,
  createSessionMaterial,
  deleteSessionMaterial,
  isNotGrantedError,
  isNotStaffError,
  onlineSessionDetail,
  onlineSessionDirectory,
  renameSessionMaterial,
  sessionMaterials,
  sessionMaterialsWithUsage,
  updateOnlineSession,
  type Person,
} from "@sugt/db/queries";
import type { Role } from "@sugt/domain";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import {
  addCluster,
  addOfflineSession,
  addPerjadin,
  addPerson,
  addProvince,
  addSchool,
  addSession,
  addSessionMaterial,
  refusedBy,
  resetDatabase,
  withGrant,
} from "./support/fixtures";

/**
 * **Session Material** (#592), shown as _Materi_: what an online Session taught, picked from one
 * shared list. The database holds four rules (trimmed, unique regardless of case, online only, and no
 * deleting one in use) and the queries add the Grant and the typed outcomes. Every name here is made
 * up: the repository is public.
 */

const UNKNOWN_ID = "00000000-0000-4000-8000-00000000abcd";

async function daringEditor(): Promise<Person> {
  return withGrant(
    await addPerson({ fullName: "Rina Nurhayati", email: "rina@ditsama.itb.ac.id", role: "Staff" }),
    "Daring Editor",
  );
}

async function administrator(): Promise<Person> {
  return withGrant(
    await addPerson({ fullName: "Admin Contoh", email: "admin@ditsama.itb.ac.id", role: "Staff" }),
    "Administrator",
  );
}

async function plainStaff(): Promise<Person> {
  return addPerson({ fullName: "Staf Biasa", email: "staf@ditsama.itb.ac.id", role: "Staff" });
}

/** A Pimpinan, hand-built: `requireStaff` refuses on the role alone. */
function pimpinan(): Person {
  return {
    id: "00000000-0000-0000-0000-000000000009",
    fullName: "Pimpinan Contoh",
    email: "pimpinan@itb.ac.id",
    role: "Pimpinan" as Role,
    grants: [],
  };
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

async function materialIdOf(sessionId: string) {
  const [row] = await db
    .select({ materialId: schema.session.materialId })
    .from(schema.session)
    .where(eq(schema.session.id, sessionId));
  return row!.materialId;
}

/** Waits until some backend is blocked on a lock: the racing insert, waiting on the held one. */
async function waitForALockWait() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const rows = await db.execute<{ waiting: number }>(
      sql`select count(*)::int as waiting from pg_stat_activity where wait_event_type = 'Lock'`,
    );
    if (rows[0]!.waiting > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("The racing insert never blocked on the held one.");
}

function arrangeInput(schoolId: string, materialId: string | null) {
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

describe("session_material: what the database holds", () => {
  beforeEach(resetDatabase);

  it("refuses a padded name and a blank one", async () => {
    expect(
      await refusedBy(db.insert(schema.sessionMaterial).values({ name: " Materi Contoh" })),
    ).toBe("session_material_name_check");
    expect(
      await refusedBy(db.insert(schema.sessionMaterial).values({ name: "Materi Contoh " })),
    ).toBe("session_material_name_check");
    expect(await refusedBy(db.insert(schema.sessionMaterial).values({ name: "" }))).toBe(
      "session_material_name_check",
    );
  });

  it("refuses a second name that differs only by case", async () => {
    await addSessionMaterial("Materi Contoh");

    expect(await refusedBy(addSessionMaterial("materi CONTOH"))).toBe(
      "session_material_name_lower_unique",
    );
  });

  it("refuses a Materi on an offline Session", async () => {
    const material = await addSessionMaterial("Materi Contoh");
    const pic = await plainStaff();
    const school = await oneSchool();
    const trip = await addPerjadin({ picPersonId: pic.id });
    const offline = await addOfflineSession({
      schoolId: school.id,
      heldOn: "2026-01-15",
      perjadinId: trip.id,
    });

    expect(
      await refusedBy(
        db
          .update(schema.session)
          .set({ materialId: material.id })
          .where(eq(schema.session.id, offline.id)),
      ),
    ).toBe("session_material_online_only");
  });

  it("refuses deleting a Materi a Session uses, and allows deleting an unused one", async () => {
    const used = await addSessionMaterial("Materi Terpakai");
    const unused = await addSessionMaterial("Materi Kosong");
    const school = await oneSchool();
    const online = await addSession({ schoolId: school.id, heldOn: "2026-01-15" });
    await db
      .update(schema.session)
      .set({ materialId: used.id })
      .where(eq(schema.session.id, online.id));

    expect(
      await refusedBy(
        db.delete(schema.sessionMaterial).where(eq(schema.sessionMaterial.id, used.id)),
      ),
    ).toBe("session_material_fk");
    expect(
      await refusedBy(
        db.delete(schema.sessionMaterial).where(eq(schema.sessionMaterial.id, unused.id)),
      ),
    ).toBeNull();
  });
});

describe("sessionMaterials", () => {
  beforeEach(resetDatabase);

  it("lists every Materi by name regardless of case, to anyone signed in", async () => {
    await addSessionMaterial("zoologi Dasar");
    await addSessionMaterial("Berpikir Kritis");
    await addSessionMaterial("aljabar Contoh");

    const names = (await sessionMaterials(pimpinan())).map((m) => m.name);

    expect(names).toEqual(["aljabar Contoh", "Berpikir Kritis", "zoologi Dasar"]);
  });
});

describe("createSessionMaterial", () => {
  beforeEach(resetDatabase);

  it("creates a trimmed Materi for a Daring Editor", async () => {
    const result = await createSessionMaterial(await daringEditor(), "  Materi Contoh  ");

    expect(result).toMatchObject({ kind: "created", name: "Materi Contoh" });
    expect((await sessionMaterials(pimpinan())).map((m) => m.name)).toEqual(["Materi Contoh"]);
  });

  it("lets an Administrator create one through the implied Grant", async () => {
    const result = await createSessionMaterial(await administrator(), "Materi Contoh");

    expect(result.kind).toBe("created");
  });

  it("returns the existing Materi for a name that differs only by case", async () => {
    const existing = await addSessionMaterial("Materi Contoh");

    const result = await createSessionMaterial(await daringEditor(), " materi contoh ");

    expect(result).toEqual({ kind: "exists", id: existing.id, name: "Materi Contoh" });
    expect(await sessionMaterials(pimpinan())).toHaveLength(1);
  });

  it("returns exists when another add of the name commits first", async () => {
    const editor = await daringEditor();
    // Hold an uncommitted insert of the name open. The query's look-up cannot see it, so it goes on
    // to insert, blocks on the unique index, and fails once this commits: the race, made certain.
    let commit!: () => void;
    const committing = new Promise<void>((resolve) => (commit = resolve));
    let held!: () => void;
    const holding = new Promise<void>((resolve) => (held = resolve));
    const winner = db.transaction(async (tx) => {
      await tx.insert(schema.sessionMaterial).values({ name: "Materi Serentak" });
      held();
      await committing;
    });
    await holding;

    const pending = createSessionMaterial(editor, "materi serentak");
    await waitForALockWait();
    commit();
    await winner;

    expect(await pending).toMatchObject({ kind: "exists", name: "Materi Serentak" });
    expect(await sessionMaterials(pimpinan())).toHaveLength(1);
  });

  it("returns blank for an empty or all-space name", async () => {
    const editor = await daringEditor();

    expect(await createSessionMaterial(editor, "")).toEqual({ kind: "blank" });
    expect(await createSessionMaterial(editor, "   ")).toEqual({ kind: "blank" });
    expect(await sessionMaterials(pimpinan())).toEqual([]);
  });

  it("refuses Staff without Daring Editor, and a Pimpinan", async () => {
    await expect(createSessionMaterial(await plainStaff(), "Materi Contoh")).rejects.toSatisfy(
      isNotGrantedError,
    );
    await expect(createSessionMaterial(pimpinan(), "Materi Contoh")).rejects.toSatisfy(
      isNotStaffError,
    );
    expect(await sessionMaterials(pimpinan())).toEqual([]);
  });
});

describe("setting a Session's Materi", () => {
  beforeEach(resetDatabase);

  it("arranges an online Session with a Materi, or with none", async () => {
    const editor = await daringEditor();
    const school = await oneSchool();
    const material = await addSessionMaterial("Materi Contoh");

    const withOne = await arrangeOnlineSession(editor, arrangeInput(school.id, material.id));
    const without = await arrangeOnlineSession(editor, arrangeInput(school.id, null));

    if (withOne.outcome !== "recorded" || without.outcome !== "recorded")
      throw new Error("not recorded");
    expect(await materialIdOf(withOne.sessionId)).toBe(material.id);
    expect(await materialIdOf(without.sessionId)).toBeNull();
  });

  it("refuses to arrange with an unknown Materi, writing nothing", async () => {
    const editor = await daringEditor();
    const school = await oneSchool();

    const result = await arrangeOnlineSession(editor, arrangeInput(school.id, UNKNOWN_ID));

    expect(result).toEqual({ outcome: "unknown-material" });
    expect(await db.select().from(schema.session)).toEqual([]);
  });

  it("sets, changes and clears the Materi on update", async () => {
    const editor = await daringEditor();
    const school = await oneSchool();
    const first = await addSessionMaterial("Materi Pertama");
    const second = await addSessionMaterial("Materi Kedua");
    const online = await addSession({ schoolId: school.id, heldOn: "2026-01-15" });
    const edit = (materialId: string | null) =>
      updateOnlineSession(editor, online.id, arrangeInput(school.id, materialId));

    expect(await edit(first.id)).toEqual({ outcome: "updated" });
    expect(await materialIdOf(online.id)).toBe(first.id);
    expect(await edit(second.id)).toEqual({ outcome: "updated" });
    expect(await materialIdOf(online.id)).toBe(second.id);
    expect(await edit(null)).toEqual({ outcome: "updated" });
    expect(await materialIdOf(online.id)).toBeNull();
  });

  it("refuses to update with an unknown Materi, keeping the old one", async () => {
    const editor = await daringEditor();
    const school = await oneSchool();
    const material = await addSessionMaterial("Materi Contoh");
    const online = await addSession({ schoolId: school.id, heldOn: "2026-01-15" });
    await updateOnlineSession(editor, online.id, arrangeInput(school.id, material.id));

    const result = await updateOnlineSession(
      editor,
      online.id,
      arrangeInput(school.id, UNKNOWN_ID),
    );

    expect(result).toEqual({ outcome: "unknown-material" });
    expect(await materialIdOf(online.id)).toBe(material.id);
  });
});

describe("reading a Session's Materi", () => {
  beforeEach(resetDatabase);

  it("carries the Materi list on every screen that offers the picker (#593)", async () => {
    const editor = await daringEditor();
    const school = await oneSchool();
    await addSessionMaterial("zoologi Dasar");
    await addSessionMaterial("Berpikir Kritis");
    const online = await addSession({ schoolId: school.id, heldOn: "2026-01-15" });
    const names = (list: { name: string }[]) => list.map((m) => m.name);

    expect(names((await arrangeOnlineSessionForm(editor)).materials)).toEqual([
      "Berpikir Kritis",
      "zoologi Dasar",
    ]);
    expect(names((await arrangeOnlineSessionAt(editor, school.slug))!.materials)).toEqual([
      "Berpikir Kritis",
      "zoologi Dasar",
    ]);
    const detail = await onlineSessionDetail(pimpinan(), online.id);
    if (detail.outcome !== "online") throw new Error("not online");
    expect(names(detail.session.materials)).toEqual(["Berpikir Kritis", "zoologi Dasar"]);
  });

  it("returns the current name on the detail and in the directory, and null when none", async () => {
    const editor = await daringEditor();
    const school = await oneSchool();
    const material = await addSessionMaterial("Materi Lama");
    const withOne = await addSession({ schoolId: school.id, heldOn: "2026-01-15" });
    const without = await addSession({ schoolId: school.id, heldOn: "2026-01-14" });
    await updateOnlineSession(editor, withOne.id, arrangeInput(school.id, material.id));
    // A rename reaches the Session: it points at the Materi rather than copying its name.
    await db
      .update(schema.sessionMaterial)
      .set({ name: "Materi Baru" })
      .where(eq(schema.sessionMaterial.id, material.id));

    const detail = await onlineSessionDetail(pimpinan(), withOne.id);
    const bare = await onlineSessionDetail(pimpinan(), without.id);
    if (detail.outcome !== "online" || bare.outcome !== "online") throw new Error("not online");
    expect(detail.session).toMatchObject({ materialId: material.id, materialName: "Materi Baru" });
    expect(bare.session).toMatchObject({ materialId: null, materialName: null });

    const rows = await onlineSessionDirectory(pimpinan());
    expect(rows.map((r) => [r.id, r.materialId, r.materialName])).toEqual([
      [withOne.id, material.id, "Materi Baru"],
      [without.id, null, null],
    ]);
  });
});

/** A held, uncommitted write, so a racing query blocks on it until `commit` is called. */
async function holdOpen(
  write: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<unknown>,
) {
  let commit!: () => void;
  const committing = new Promise<void>((resolve) => (commit = resolve));
  let held!: () => void;
  const holding = new Promise<void>((resolve) => (held = resolve));
  const done = db.transaction(async (tx) => {
    await write(tx);
    held();
    await committing;
  });
  await holding;
  return async () => {
    commit();
    await done;
  };
}

describe("managing Materi on /pengaturan (#594)", () => {
  beforeEach(resetDatabase);

  async function scene() {
    const admin = await administrator();
    const school = await oneSchool();
    const used = await addSessionMaterial("Materi Terpakai");
    const unused = await addSessionMaterial("materi Kosong");
    for (const heldOn of ["2026-01-14", "2026-01-15"]) {
      const online = await addSession({ schoolId: school.id, heldOn });
      await db
        .update(schema.session)
        .set({ materialId: used.id })
        .where(eq(schema.session.id, online.id));
    }
    return { admin, school, used, unused };
  }

  it("lists every Materi with how many Sessions use it, by name regardless of case", async () => {
    const { admin, used, unused } = await scene();

    expect(await sessionMaterialsWithUsage(admin)).toEqual([
      { id: unused.id, name: "materi Kosong", sessionCount: 0 },
      { id: used.id, name: "Materi Terpakai", sessionCount: 2 },
    ]);
  });

  it("renames a Materi, trimmed, and the new name shows on its Sessions", async () => {
    const { admin, used } = await scene();

    expect(await renameSessionMaterial(admin, used.id, "  Materi Diperbaiki ")).toEqual({
      outcome: "renamed",
      name: "Materi Diperbaiki",
    });
    const rows = await onlineSessionDirectory(admin);
    expect(rows.map((r) => r.materialName)).toEqual(["Materi Diperbaiki", "Materi Diperbaiki"]);
    const detail = await onlineSessionDetail(admin, rows[0]!.id);
    if (detail.outcome !== "online") throw new Error("not online");
    expect(detail.session.materialName).toBe("Materi Diperbaiki");
  });

  it("lets a Materi change only the case of its own name", async () => {
    const { admin, used } = await scene();

    expect(await renameSessionMaterial(admin, used.id, "MATERI TERPAKAI")).toEqual({
      outcome: "renamed",
      name: "MATERI TERPAKAI",
    });
  });

  it("refuses a rename onto another Materi's name in any case, naming it", async () => {
    const { admin, used } = await scene();

    expect(await renameSessionMaterial(admin, used.id, " MATERI kosong")).toEqual({
      outcome: "duplicate",
      name: "materi Kosong",
    });
    expect((await sessionMaterialsWithUsage(admin)).map((m) => m.name)).toContain(
      "Materi Terpakai",
    );
  });

  it("refuses a blank rename, and answers not-found for an unknown id", async () => {
    const { admin, used } = await scene();

    expect(await renameSessionMaterial(admin, used.id, "   ")).toEqual({ outcome: "blank" });
    expect(await renameSessionMaterial(admin, UNKNOWN_ID, "Materi Baru")).toEqual({
      outcome: "not-found",
    });
  });

  it("refuses a rename as duplicate when the clashing name commits first", async () => {
    const { admin, used } = await scene();
    const commit = await holdOpen((tx) =>
      tx.insert(schema.sessionMaterial).values({ name: "Materi Serentak" }),
    );

    const pending = renameSessionMaterial(admin, used.id, "materi serentak");
    await waitForALockWait();
    await commit();

    expect(await pending).toEqual({ outcome: "duplicate", name: "Materi Serentak" });
  });

  it("deletes an unused Materi, refuses one in use with its count, and answers not-found", async () => {
    const { admin, used, unused } = await scene();

    expect(await deleteSessionMaterial(admin, used.id)).toEqual({
      outcome: "in-use",
      sessionCount: 2,
    });
    expect(await deleteSessionMaterial(admin, unused.id)).toEqual({ outcome: "deleted" });
    expect(await deleteSessionMaterial(admin, unused.id)).toEqual({ outcome: "not-found" });
    expect((await sessionMaterialsWithUsage(admin)).map((m) => m.id)).toEqual([used.id]);
  });

  it("refuses a delete as in-use when a Session takes the Materi first", async () => {
    const { admin, school, unused } = await scene();
    const online = await addSession({ schoolId: school.id, heldOn: "2026-01-16" });
    const commit = await holdOpen((tx) =>
      tx
        .update(schema.session)
        .set({ materialId: unused.id })
        .where(eq(schema.session.id, online.id)),
    );

    const pending = deleteSessionMaterial(admin, unused.id);
    await waitForALockWait();
    await commit();

    expect(await pending).toEqual({ outcome: "in-use", sessionCount: 1 });
  });

  it("refuses a Daring Editor without Administrator, and a Pimpinan, on all three", async () => {
    const { used } = await scene();
    const editor = await daringEditor();

    await expect(sessionMaterialsWithUsage(editor)).rejects.toSatisfy(isNotGrantedError);
    await expect(renameSessionMaterial(editor, used.id, "Materi Lain")).rejects.toSatisfy(
      isNotGrantedError,
    );
    await expect(deleteSessionMaterial(editor, used.id)).rejects.toSatisfy(isNotGrantedError);
    await expect(sessionMaterialsWithUsage(pimpinan())).rejects.toSatisfy(isNotStaffError);
    await expect(renameSessionMaterial(pimpinan(), used.id, "Materi Lain")).rejects.toSatisfy(
      isNotStaffError,
    );
    await expect(deleteSessionMaterial(pimpinan(), used.id)).rejects.toSatisfy(isNotStaffError);
    const [row] = await db
      .select({ name: schema.sessionMaterial.name })
      .from(schema.sessionMaterial)
      .where(eq(schema.sessionMaterial.id, used.id));
    expect(row!.name).toBe("Materi Terpakai");
  });
});
