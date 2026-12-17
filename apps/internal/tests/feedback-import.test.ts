import { db, schema } from "@sugt/db";
import {
  activityLogPage,
  activityLogRincian,
  deleteFeedbackImport,
  feedbackImportsForSession,
  importParticipantFeedback,
  type FeedbackImportRow,
} from "@sugt/db/queries";
import type { Grant, TimeZone } from "@sugt/domain";
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import {
  addCluster,
  addOfflineSession,
  addParticipantFeedback,
  addPerjadin,
  addPerson,
  addProvince,
  addSchool,
  addSession,
  refusedBy,
  resetDatabase,
  withGrant,
} from "./support/fixtures";

/**
 * **A Feedback Import** (#582, ADR-0065): one `.xlsx` of transcribed paper Participant Feedback for
 * one delivered offline Session and one Tipe Peserta, written as a batch and its rows. Only a
 * Perjadin Editor or an Administrator may import, list or delete one, and the query checks it. Every
 * name, School and comment here is made up: this repo is public.
 */

const SHA = "a".repeat(64);
const OTHER_SHA = "b".repeat(64);

function row(name: string, ratings: Partial<FeedbackImportRow["ratings"]> = {}): FeedbackImportRow {
  return {
    name,
    ratings: { hands_on_rbl: null, materials: 9, instructor: 8, relevance: 10, ...ratings },
    comments: { hands_on_rbl: null, materials: null, instructor: "Jelas sekali", relevance: null },
    answers: { knowledgeGain: "Bertambah", suggestions: null },
  };
}

async function staff(email: string, grants: Grant[] = []) {
  let person = await addPerson({ fullName: `Staf ${email}`, email, role: "Staff" });
  for (const grant of grants) person = await withGrant(person, grant);
  return person;
}

/** A delivered offline Session at a School in a Province on `zone`. */
async function offlineSession(
  opts: {
    zone?: TimeZone;
    status?: "arranged" | "delivered" | "cancelled";
    heldOn?: string;
    startsAt?: string;
  } = {},
) {
  const pic = await staff(`pic-${Math.random()}@itb.ac.id`);
  const zone = opts.zone ?? "WIB";
  const code = { WIB: "JB", WITA: "SS", WIT: "PA" }[zone];
  await addProvince(code, `Provinsi ${zone}`, zone);
  const cluster = await addCluster({ slug: `c-${Math.random()}`, name: "Cluster Contoh" });
  const school = await addSchool({
    slug: `sma-contoh-${Math.random()}`,
    name: "SMA Contoh 1",
    clusterId: cluster.id,
    provinceCode: code,
  });
  const perjadin = await addPerjadin({
    picPersonId: pic.id,
    startsOn: "2026-11-02",
    endsOn: "2026-11-06",
  });
  const session = await addOfflineSession({
    schoolId: school.id,
    perjadinId: perjadin.id,
    heldOn: opts.heldOn ?? "2026-11-03",
    startsAt: opts.startsAt ?? "08:00",
    status: opts.status ?? "delivered",
  });
  return { session, school, perjadin, pic };
}

function input(
  sessionId: string,
  overrides: Partial<Parameters<typeof importParticipantFeedback>[1]> = {},
) {
  return {
    sessionId,
    participantType: "Siswa" as const,
    fileName: "rekap.xlsx",
    fileSha256: SHA,
    rows: [
      row("Budi Contoh", { hands_on_rbl: 9 }),
      row("Ani Contoh", { hands_on_rbl: 7, relevance: null }),
    ],
    ...overrides,
  };
}

async function feedbackRows() {
  return db.select().from(schema.participantFeedback).orderBy(asc(schema.participantFeedback.name));
}

beforeEach(resetDatabase);

describe("who may import", () => {
  it("refuses Staff without the Grant, and a Pimpinan", async () => {
    const { session } = await offlineSession();
    const plain = await staff("plain@itb.ac.id");
    const dashboard = await staff("dash@itb.ac.id", ["Dashboard Editor"]);
    const pimpinan = await addPerson({
      fullName: "Pimpinan Contoh",
      email: "pimpinan@itb.ac.id",
      role: "Pimpinan",
    });

    for (const caller of [plain, dashboard, pimpinan]) {
      await expect(importParticipantFeedback(caller, input(session.id))).rejects.toMatchObject({
        name: "NotGrantedError",
      });
      await expect(feedbackImportsForSession(caller, session.id)).rejects.toMatchObject({
        name: "NotGrantedError",
      });
    }
    expect(await feedbackRows()).toEqual([]);
  });

  it("admits a Perjadin Editor and an Administrator", async () => {
    const { session } = await offlineSession();
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const admin = await staff("admin@itb.ac.id", ["Administrator"]);

    await expect(importParticipantFeedback(editor, input(session.id))).resolves.toMatchObject({
      outcome: "imported",
      rowCount: 2,
    });
    await expect(
      importParticipantFeedback(admin, input(session.id, { fileSha256: OTHER_SHA })),
    ).resolves.toMatchObject({ outcome: "imported", rowCount: 2 });
  });

  it("refuses a Group member who is not a Perjadin Editor", async () => {
    const { session, pic } = await offlineSession();
    await expect(importParticipantFeedback(pic, input(session.id))).rejects.toMatchObject({
      name: "NotGrantedError",
    });
  });
});

describe("which Sessions take an import", () => {
  it("refuses an online Session", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    await addProvince("JB", "Jawa Barat");
    const cluster = await addCluster({ slug: "c", name: "Cluster Contoh" });
    const school = await addSchool({
      slug: "sma-contoh-1",
      name: "SMA Contoh 1",
      clusterId: cluster.id,
      provinceCode: "JB",
    });
    const online = await addSession({
      schoolId: school.id,
      heldOn: "2026-10-01",
      status: "delivered",
    });

    await expect(importParticipantFeedback(editor, input(online.id))).resolves.toEqual({
      outcome: "session-online",
    });
    expect(await feedbackRows()).toEqual([]);
  });

  it.each(["arranged", "cancelled"] as const)("refuses an %s Session", async (status) => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const { session } = await offlineSession({ status });

    await expect(importParticipantFeedback(editor, input(session.id))).resolves.toEqual({
      outcome: "session-not-delivered",
    });
    expect(await feedbackRows()).toEqual([]);
  });

  it("refuses a file with no rows", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const { session } = await offlineSession();

    await expect(
      importParticipantFeedback(editor, input(session.id, { rows: [] })),
    ).resolves.toEqual({ outcome: "no-rows" });
  });

  it("refuses the same file twice on one Session, and takes it on another", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const first = await offlineSession();
    const second = await offlineSession();

    await importParticipantFeedback(editor, input(first.session.id));
    await expect(importParticipantFeedback(editor, input(first.session.id))).resolves.toEqual({
      outcome: "duplicate-file",
    });
    await expect(
      importParticipantFeedback(editor, input(second.session.id)),
    ).resolves.toMatchObject({
      outcome: "imported",
    });
    expect(await feedbackRows()).toHaveLength(4);
  });

  it("refuses a blank name rather than storing it", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const { session } = await offlineSession();

    await expect(
      importParticipantFeedback(editor, input(session.id, { rows: [row("Budi"), row("   ")] })),
    ).rejects.toThrow(/name/);
    expect(await feedbackRows()).toEqual([]);
    expect(await db.select().from(schema.participantFeedbackImport)).toEqual([]);
  });
});

describe("what an import writes", () => {
  it("writes nothing when one row is refused partway through", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const { session } = await offlineSession();

    // Hands-on RBL on a GTK-MS row: the second row fails its CHECK after the batch and Log are queued.
    await expect(
      importParticipantFeedback(
        editor,
        input(session.id, {
          participantType: "GTK-MS",
          rows: [row("Guru Satu"), row("Guru Dua", { hands_on_rbl: 8 })],
        }),
      ),
    ).rejects.toThrow();

    expect(await feedbackRows()).toEqual([]);
    expect(await db.select().from(schema.participantFeedbackImport)).toEqual([]);
    expect(await db.select().from(schema.activityLog)).toEqual([]);
  });

  it("writes the batch, its paper rows and the Log entry", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const admin = await staff("admin@itb.ac.id", ["Administrator"]);
    const { session, perjadin } = await offlineSession();

    const result = await importParticipantFeedback(editor, input(session.id));
    if (result.outcome !== "imported") throw new Error(result.outcome);

    const [batch] = await db.select().from(schema.participantFeedbackImport);
    expect(batch).toMatchObject({
      id: result.importId,
      sessionId: session.id,
      participantType: "Siswa",
      fileName: "rekap.xlsx",
      fileSha256: SHA,
      rowCount: 2,
      importedByPersonId: editor.id,
    });

    const rows = await feedbackRows();
    expect(rows.map((r) => [r.name, r.classKind, r.source, r.importId])).toEqual([
      ["Ani Contoh", "Student", "paper", result.importId],
      ["Budi Contoh", "Student", "paper", result.importId],
    ]);
    expect(rows[0]).toMatchObject({
      handsOnRbl: 7,
      materials: 9,
      instructor: 8,
      relevance: null,
      instructorComment: "Jelas sekali",
      knowledgeGain: "Bertambah",
    });

    const log = await activityLogPage(admin, {
      q: "",
      aksi: null,
      dari: null,
      sampai: null,
      page: 1,
    });
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0]).toMatchObject({
      action: "feedback_imported",
      actorEmail: "editor@itb.ac.id",
      perjadin: { id: perjadin.id },
      details: {
        importId: result.importId,
        sessionId: session.id,
        heldOn: "2026-11-03",
        sesi: 1,
        schoolName: "SMA Contoh 1",
        participantType: "Siswa",
        fileName: "rekap.xlsx",
        rowCount: 2,
      },
    });
    expect(activityLogRincian(log.rows[0]!)).toBe(
      "SMA Contoh 1 · Sesi 1 Luring · Siswa · 2 tanggapan · rekap.xlsx",
    );
  });

  it("stores a GTK-MS batch's rows as GTK, with no Hands-on RBL", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const { session } = await offlineSession();

    await importParticipantFeedback(
      editor,
      input(session.id, { participantType: "GTK-MS", rows: [row("Guru Contoh")] }),
    );

    const [stored] = await feedbackRows();
    expect(stored).toMatchObject({ classKind: "GTK", handsOnRbl: null, source: "paper" });
  });

  it.each([
    ["WIB", "2026-11-03T03:15:00.000Z"],
    ["WITA", "2026-11-03T02:15:00.000Z"],
    ["WIT", "2026-11-03T01:15:00.000Z"],
  ] as const)("dates a %s School's rows at the Session's end", async (zone, expected) => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    // 08:00 local + 2h15m is 10:15 local, which is 03:15, 02:15 or 01:15 UTC.
    const { session } = await offlineSession({ zone, heldOn: "2026-11-03", startsAt: "08:00" });

    await importParticipantFeedback(editor, input(session.id));

    const rows = await feedbackRows();
    expect(rows.map((r) => r.submittedAt.toISOString())).toEqual([expected, expected]);
  });
});

describe("deleting an import", () => {
  it("removes exactly its rows, logs it and frees the file's hash", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const admin = await staff("admin@itb.ac.id", ["Administrator"]);
    const { session, perjadin } = await offlineSession();
    const link = await addParticipantFeedback({
      sessionId: session.id,
      classKind: "Student",
      name: "Lewat Tautan",
    });
    const kept = await importParticipantFeedback(
      editor,
      input(session.id, { fileSha256: OTHER_SHA }),
    );
    const gone = await importParticipantFeedback(editor, input(session.id));
    if (gone.outcome !== "imported" || kept.outcome !== "imported") throw new Error("not imported");

    await expect(deleteFeedbackImport(admin, gone.importId)).resolves.toEqual({
      outcome: "deleted",
    });

    const rows = await db.select().from(schema.participantFeedback);
    expect(rows.map((r) => r.importId).sort()).toEqual([kept.importId, kept.importId, null].sort());
    expect(rows.some((r) => r.id === link.id)).toBe(true);

    const log = await activityLogPage(admin, {
      q: "",
      aksi: "feedback-kertas",
      dari: null,
      sampai: null,
      page: 1,
    });
    expect(log.rows.map((r) => r.action)).toEqual([
      "feedback_import_deleted",
      "feedback_imported",
      "feedback_imported",
    ]);
    expect(log.rows[0]).toMatchObject({
      actorEmail: "admin@itb.ac.id",
      perjadin: { id: perjadin.id },
      details: {
        importId: gone.importId,
        fileName: "rekap.xlsx",
        rowCount: 2,
        schoolName: "SMA Contoh 1",
      },
    });

    await expect(importParticipantFeedback(editor, input(session.id))).resolves.toMatchObject({
      outcome: "imported",
    });
  });

  it("says not-found for an id that names no import", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    await expect(
      deleteFeedbackImport(editor, "00000000-0000-4000-8000-000000000000"),
    ).resolves.toEqual({ outcome: "not-found" });
  });

  it("refuses Staff without the Grant", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const plain = await staff("plain@itb.ac.id");
    const { session } = await offlineSession();
    const result = await importParticipantFeedback(editor, input(session.id));
    if (result.outcome !== "imported") throw new Error(result.outcome);

    await expect(deleteFeedbackImport(plain, result.importId)).rejects.toMatchObject({
      name: "NotGrantedError",
    });
    expect(await feedbackRows()).toHaveLength(2);
  });
});

describe("a Session's imports", () => {
  it("lists each batch newest first, with who imported it", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const { session } = await offlineSession();
    const other = await offlineSession();
    const first = await importParticipantFeedback(editor, input(session.id));
    const second = await importParticipantFeedback(
      editor,
      input(session.id, {
        fileSha256: OTHER_SHA,
        fileName: "guru.xlsx",
        participantType: "GTK-MS",
        rows: [row("Guru Contoh")],
      }),
    );
    await importParticipantFeedback(editor, input(other.session.id));
    if (first.outcome !== "imported" || second.outcome !== "imported")
      throw new Error("not imported");
    // Two imports in one test can share a clock tick; set them apart so "newest first" is testable.
    await db
      .update(schema.participantFeedbackImport)
      .set({ importedAt: new Date("2026-11-04T01:00:00Z") })
      .where(eq(schema.participantFeedbackImport.id, first.importId));

    const imports = await feedbackImportsForSession(editor, session.id);
    expect(imports).toEqual([
      {
        id: second.importId,
        fileName: "guru.xlsx",
        participantType: "GTK-MS",
        rowCount: 1,
        importedByName: "Staf editor@itb.ac.id",
        importedAt: expect.any(Date),
      },
      {
        id: first.importId,
        fileName: "rekap.xlsx",
        participantType: "Siswa",
        rowCount: 2,
        importedByName: "Staf editor@itb.ac.id",
        importedAt: new Date("2026-11-04T01:00:00Z"),
      },
    ]);
  });
});

describe("the database's own rules", () => {
  it("refuses a paper row with no import, and a link row with one", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const { session } = await offlineSession();
    const result = await importParticipantFeedback(editor, input(session.id));
    if (result.outcome !== "imported") throw new Error(result.outcome);
    const base = {
      sessionId: session.id,
      classKind: "GTK" as const,
      name: "Contoh",
      materials: 9,
      instructor: 9,
      relevance: 9,
    };

    expect(
      await refusedBy(db.insert(schema.participantFeedback).values({ ...base, source: "paper" })),
    ).toBe("participant_feedback_import_iff_paper_check");
    expect(
      await refusedBy(
        db.insert(schema.participantFeedback).values({ ...base, importId: result.importId }),
      ),
    ).toBe("participant_feedback_import_iff_paper_check");
  });

  it("requires all three Ratings on a link row and at least one on a paper row", async () => {
    const editor = await staff("editor@itb.ac.id", ["Perjadin Editor"]);
    const { session } = await offlineSession();
    const result = await importParticipantFeedback(editor, input(session.id));
    if (result.outcome !== "imported") throw new Error(result.outcome);
    const base = { sessionId: session.id, classKind: "Student" as const, name: "Contoh" };
    const paper = { ...base, source: "paper" as const, importId: result.importId };

    expect(
      await refusedBy(
        db.insert(schema.participantFeedback).values({ ...base, materials: 9, instructor: 9 }),
      ),
    ).toBe("participant_feedback_link_rates_all_check");
    expect(await refusedBy(db.insert(schema.participantFeedback).values(paper))).toBe(
      "participant_feedback_paper_rates_one_check",
    );
    expect(
      await refusedBy(db.insert(schema.participantFeedback).values({ ...paper, handsOnRbl: 6 })),
    ).toBeNull();
  });
});
