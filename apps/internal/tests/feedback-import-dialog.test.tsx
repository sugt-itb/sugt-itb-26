import {
  commitFeedbackImportAction,
  deleteFeedbackImportAction,
  previewFeedbackImportAction,
} from "-/app/(app)/sesi/[id]/feedback-import-actions";
import { FeedbackImportPanel } from "-/components/feedback-import-panel";
import { feedbackImportsShownTo } from "-/lib/feedback-import/shown-to";
import { MAX_FEEDBACK_IMPORT_BYTES } from "-/lib/feedback-import/template";
import { requirePerson } from "-/lib/person";
import { db, schema } from "@sugt/db";
import { sessionDetail, type Person } from "@sugt/db/queries";
import type { Grant } from "@sugt/domain";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import writeExcelFile from "write-excel-file/node";

import {
  addCluster,
  addOfflineSession,
  addPerjadin,
  addPerson,
  addProvince,
  addSchool,
  addSession,
  resetDatabase,
  withGrant,
} from "./support/fixtures";

/**
 * **Detail Sesi's Impor feedback kertas** (#584, ADR-0065): a Perjadin Editor or Administrator
 * checks an AI-filled `.xlsx` (preview), then imports it (commit), and can delete a batch. Each
 * Server Action re-reads the file itself — commit never trusts the rows a preview showed — and
 * refuses everyone without the Grant. Every name here is made up: this repo is public.
 */

vi.mock("-/lib/person", () => ({ requirePerson: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const FORBIDDEN = "NEXT_HTTP_ERROR_FALLBACK;403";

const HEADERS = [
  "nama",
  "skor-rbl",
  "komentar-rbl",
  "skor-materi",
  "komentar-materi",
  "skor-narasumber",
  "komentar-narasumber",
  "skor-relevansi",
  "komentar-relevansi",
  "pengetahuan",
  "saran",
] as const;

type Line = Partial<Record<(typeof HEADERS)[number], string | number>>;

async function xlsx(lines: Line[]): Promise<Uint8Array<ArrayBuffer>> {
  const data = [
    [...HEADERS],
    ...lines.map((line) => HEADERS.map((header) => line[header] ?? null)),
  ];
  return Uint8Array.from(await writeExcelFile(data as never).toBuffer());
}

const CLEAN: Line[] = [
  { nama: "Budi Contoh", "skor-rbl": 9, "skor-materi": 8, "komentar-materi": "Jelas" },
  { nama: "Ani Contoh", "skor-materi": 7, "skor-relevansi": 10 },
];

function form(
  sessionId: string,
  bytes: Uint8Array<ArrayBuffer>,
  participantType = "Siswa",
  fileName = "rekap.xlsx",
) {
  const data = new FormData();
  data.set("sessionId", sessionId);
  data.set("participantType", participantType);
  data.set("file", new File([bytes], fileName));
  return data;
}

async function signIn(fixture: { email: string; role?: "Staff" | "Pimpinan"; grants?: Grant[] }) {
  let person = await addPerson({
    fullName: `Orang ${fixture.email}`,
    email: fixture.email,
    role: fixture.role ?? "Staff",
  });
  for (const grant of fixture.grants ?? []) person = await withGrant(person, grant);
  vi.mocked(requirePerson).mockResolvedValue(person);
  return person as Person;
}

async function offlineSession(status: "arranged" | "delivered" | "cancelled" = "delivered") {
  const pic = await addPerson({ fullName: "PIC Contoh", email: "pic@itb.ac.id", role: "Staff" });
  await addProvince("JB", "Jawa Barat", "WIB");
  const cluster = await addCluster({ slug: "alpha", name: "Alpha" });
  const school = await addSchool({
    slug: "sma-contoh",
    name: "SMA Contoh 1",
    clusterId: cluster.id,
    provinceCode: "JB",
  });
  const perjadin = await addPerjadin({
    picPersonId: pic.id,
    startsOn: "2026-11-02",
    endsOn: "2026-11-06",
  });
  return addOfflineSession({
    schoolId: school.id,
    perjadinId: perjadin.id,
    heldOn: "2026-11-03",
    startsAt: "08:00",
    status,
  });
}

async function counts() {
  const [rows, batches] = await Promise.all([
    db.select().from(schema.participantFeedback),
    db.select().from(schema.participantFeedbackImport),
  ]);
  return { rows: rows.length, batches: batches.length };
}

async function digestOf(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    return (error as { digest?: string }).digest ?? String(error);
  }
  return "resolved";
}

beforeEach(async () => {
  // What `experimental.authInterrupts` sets in a build, so `forbidden()` throws its 403 here too.
  vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "1");
  await resetDatabase();
  vi.mocked(revalidatePath).mockClear();
});

describe("who may call the actions", () => {
  it("refuses Staff without the Grant and a Pimpinan, writing nothing", async () => {
    const session = await offlineSession();
    const bytes = await xlsx(CLEAN);

    for (const fixture of [
      { email: "plain@itb.ac.id" },
      { email: "dash@itb.ac.id", grants: ["Dashboard Editor"] as Grant[] },
      { email: "pimpinan@itb.ac.id", role: "Pimpinan" as const },
    ]) {
      await signIn(fixture);
      expect(await digestOf(previewFeedbackImportAction(form(session.id, bytes)))).toBe(FORBIDDEN);
      expect(await digestOf(commitFeedbackImportAction(form(session.id, bytes)))).toBe(FORBIDDEN);
      expect(
        await digestOf(
          deleteFeedbackImportAction(session.id, "00000000-0000-0000-0000-000000000000"),
        ),
      ).toBe(FORBIDDEN);
    }

    expect(await counts()).toEqual({ rows: 0, batches: 0 });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("lets an Administrator import without holding Perjadin Editor itself", async () => {
    const session = await offlineSession();
    await signIn({ email: "admin@itb.ac.id", grants: ["Administrator"] });

    const result = await commitFeedbackImportAction(form(session.id, await xlsx(CLEAN)));

    expect(result).toMatchObject({ outcome: "imported", rowCount: 2 });
  });
});

describe("preview", () => {
  it("returns every parser error and writes nothing", async () => {
    const session = await offlineSession();
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });

    const result = await previewFeedbackImportAction(
      form(
        session.id,
        await xlsx([
          { nama: "Budi Contoh", "skor-materi": "6 & 7" },
          { nama: "", "skor-materi": 5 },
        ]),
      ),
    );

    expect(result.outcome).toBe("errors");
    const messages = result.outcome === "errors" ? result.errors.map((e) => e.message) : [];
    expect(messages).toContain('Baris 2 · skor-materi: "6 & 7" bukan bilangan bulat 1–10');
    expect(messages.some((message) => message.startsWith("Baris 3"))).toBe(true);
    expect(await counts()).toEqual({ rows: 0, batches: 0 });
  });

  it("returns a clean file's rows, as they will be stored, and writes nothing", async () => {
    const session = await offlineSession();
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });

    const result = await previewFeedbackImportAction(form(session.id, await xlsx(CLEAN)));

    expect(result.outcome).toBe("clean");
    const rows = result.outcome === "clean" ? result.rows : [];
    expect(rows.map((row) => row.name)).toEqual(["Budi Contoh", "Ani Contoh"]);
    expect(rows[0]!.ratings).toEqual({
      hands_on_rbl: 9,
      materials: 8,
      instructor: null,
      relevance: null,
    });
    expect(await counts()).toEqual({ rows: 0, batches: 0 });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refuses a file over 1 MB before reading it", async () => {
    const session = await offlineSession();
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });
    const big = new Uint8Array(MAX_FEEDBACK_IMPORT_BYTES + 1);

    expect(await previewFeedbackImportAction(form(session.id, big))).toEqual({
      outcome: "too-large",
    });
    expect(await commitFeedbackImportAction(form(session.id, big))).toEqual({
      outcome: "too-large",
    });
    expect(await counts()).toEqual({ rows: 0, batches: 0 });
  });

  it("parses for the Tipe Peserta chosen: RBL filled under GTK-MS is an error", async () => {
    const session = await offlineSession();
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });

    const result = await previewFeedbackImportAction(form(session.id, await xlsx(CLEAN), "GTK-MS"));

    expect(result.outcome).toBe("errors");
  });

  it("throws on a Tipe Peserta outside the two, which no screen can send", async () => {
    const session = await offlineSession();
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });

    await expect(
      previewFeedbackImportAction(form(session.id, await xlsx(CLEAN), "Guru")),
    ).rejects.toThrow();
  });
});

describe("commit", () => {
  it("re-reads the file itself and writes its rows, then revalidates the page and /feedback", async () => {
    const session = await offlineSession();
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });

    const result = await commitFeedbackImportAction(
      form(session.id, await xlsx(CLEAN), "Siswa", "kelas-x.xlsx"),
    );

    expect(result).toMatchObject({ outcome: "imported", rowCount: 2 });
    const [batch] = await db.select().from(schema.participantFeedbackImport);
    expect(batch).toMatchObject({
      fileName: "kelas-x.xlsx",
      participantType: "Siswa",
      rowCount: 2,
    });
    expect(batch!.fileSha256).toMatch(/^[0-9a-f]{64}$/);
    const rows = await db.select().from(schema.participantFeedback);
    expect(rows.map((row) => row.name).sort()).toEqual(["Ani Contoh", "Budi Contoh"]);
    expect(revalidatePath).toHaveBeenCalledWith(`/sesi/${session.id}`);
    expect(revalidatePath).toHaveBeenCalledWith("/feedback");
  });

  it("refuses a file with errors and writes nothing, whatever a preview said", async () => {
    const session = await offlineSession();
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });

    const result = await commitFeedbackImportAction(
      form(session.id, await xlsx([{ nama: "Budi Contoh", "skor-materi": 11 }])),
    );

    expect(result.outcome).toBe("errors");
    expect(await counts()).toEqual({ rows: 0, batches: 0 });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("passes the query's own refusal back: an arranged Session is not delivered", async () => {
    const session = await offlineSession("arranged");
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });

    expect(await commitFeedbackImportAction(form(session.id, await xlsx(CLEAN)))).toEqual({
      outcome: "session-not-delivered",
    });
    expect(await counts()).toEqual({ rows: 0, batches: 0 });
  });
});

describe("a byte-identical file on the same Session", () => {
  it("is refused at preview and at commit, and accepted again once its batch is deleted", async () => {
    const session = await offlineSession();
    await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });
    const bytes = await xlsx(CLEAN);

    const first = await commitFeedbackImportAction(form(session.id, bytes));
    expect(first.outcome).toBe("imported");

    // A different name for the same bytes is still the same file.
    expect(
      await previewFeedbackImportAction(form(session.id, bytes, "Siswa", "salinan.xlsx")),
    ).toEqual({ outcome: "duplicate-file" });
    expect(await commitFeedbackImportAction(form(session.id, bytes))).toEqual({
      outcome: "duplicate-file",
    });
    expect(await counts()).toEqual({ rows: 2, batches: 1 });

    vi.mocked(revalidatePath).mockClear();
    const importId = first.outcome === "imported" ? first.importId : "";
    expect(await deleteFeedbackImportAction(session.id, importId)).toEqual({ outcome: "deleted" });
    expect(await counts()).toEqual({ rows: 0, batches: 0 });
    expect(revalidatePath).toHaveBeenCalledWith(`/sesi/${session.id}`);
    expect(revalidatePath).toHaveBeenCalledWith("/feedback");

    expect((await previewFeedbackImportAction(form(session.id, bytes))).outcome).toBe("clean");
    expect((await commitFeedbackImportAction(form(session.id, bytes))).outcome).toBe("imported");
  });
});

describe("the section on Detail Sesi", () => {
  async function render(person: Person, sessionId: string) {
    const detail = await sessionDetail(person, sessionId);
    const imports = await feedbackImportsShownTo(person, detail!);
    if (imports === null) return "";
    return renderToStaticMarkup(
      <FeedbackImportPanel
        sessionId={detail!.id}
        status={detail!.status}
        imports={imports}
      />,
    );
  }

  it("is absent for Staff without the Grant and for a Pimpinan", async () => {
    const session = await offlineSession();
    for (const fixture of [
      { email: "plain@itb.ac.id" },
      { email: "pimpinan@itb.ac.id", role: "Pimpinan" as const },
    ]) {
      const person = await signIn(fixture);
      expect(await render(person, session.id)).toBe("");
    }
  });

  it("is absent on an online Session, even for an Administrator", async () => {
    const offline = await offlineSession();
    const online = await addSession({
      schoolId: offline.schoolId,
      heldOn: "2026-11-10",
      status: "delivered",
    });
    const person = await signIn({ email: "admin@itb.ac.id", grants: ["Administrator"] });

    expect(await render(person, online.id)).toBe("");
    expect(await render(person, offline.id)).toContain("Impor feedback kertas");
  });

  it("offers the template, the prompt and the upload on a delivered Session", async () => {
    const session = await offlineSession();
    const person = await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });

    const html = await render(person, session.id);

    expect(html).toContain("Impor feedback kertas");
    expect(html).toContain('href="/templat-impor-feedback.xlsx"');
    expect(html).toContain("Unduh templat");
    expect(html).toContain("Salin prompt AI");
    expect(html).toMatch(/<button[^>]*>Impor file<\/button>/);
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>Impor file/);
    expect(html).not.toContain("Tandai sesi terlaksana dulu");
  });

  it("is disabled with its reason on an arranged Session", async () => {
    const session = await offlineSession("arranged");
    const person = await signIn({ email: "admin@itb.ac.id", grants: ["Administrator"] });

    const html = await render(person, session.id);

    expect(html).toContain("Impor feedback kertas");
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Impor file<\/button>/);
    expect(html).toContain("Tandai sesi terlaksana dulu");
  });

  it("lists a cancelled Session's batches with Hapus, and offers no upload", async () => {
    const session = await offlineSession();
    const person = await signIn({ email: "editor@itb.ac.id", grants: ["Perjadin Editor"] });
    await commitFeedbackImportAction(form(session.id, await xlsx(CLEAN), "Siswa", "kelas-x.xlsx"));
    await db
      .update(schema.session)
      .set({ status: "cancelled", cancelledReason: "Sekolah libur" })
      .where(eq(schema.session.id, session.id));

    const html = await render(person, session.id);

    expect(html).toContain("kelas-x.xlsx");
    expect(html).toContain("2 tanggapan");
    expect(html).toContain("Orang editor@itb.ac.id");
    expect(html).toContain("Hapus");
    expect(html).not.toContain("Impor file");
  });
});
