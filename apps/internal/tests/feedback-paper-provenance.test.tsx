import { participantFeedbackCsv } from "-/app/(app)/feedback/ekspor/feedback-csv";
import { GET as exportPeserta } from "-/app/(app)/feedback/ekspor/peserta/route";
import { FeedbackView } from "-/components/feedback-view";
import { requirePerson } from "-/lib/person";
import {
  DEFAULT_FEEDBACK_SORT,
  importParticipantFeedback,
  NO_FEEDBACK_FILTERS,
  NO_PARTICIPANT_FEEDBACK_SCOPE,
  participantFeedbackExport,
  participantFeedbackFigures,
  participantFeedbackPage,
  type ParticipantFeedbackRow,
  type Person,
} from "@sugt/db/queries";
import type { Grant } from "@sugt/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { parseCsv } from "./support/csv";
import {
  addCluster,
  addOfflineSession,
  addParticipantFeedback,
  addPerjadin,
  addPerson,
  addProvince,
  addSchool,
  resetDatabase,
  withGrant,
} from "./support/fixtures";
import { summary } from "./support/unified-dashboard";

/**
 * **Paper provenance on `/feedback`** (#585, ADR-0065): a Perjadin Editor or an Administrator can
 * tell a transcribed paper row from one a Participant entered through the link — a Kertas badge on
 * the card, a Sumber column in the Peserta CSV. Everyone else, a Pimpinan included, reads paper rows
 * exactly like link rows and never receives `source`. Made-up names and Schools only.
 */

vi.mock("-/lib/person", () => ({ requirePerson: vi.fn() }));
vi.mock("-/app/(app)/feedback/actions", () => ({
  loadParticipantFeedback: vi.fn(),
  loadParticipantFeedbackAverages: vi.fn(),
  loadParticipantFeedbackCharts: vi.fn(),
  loadPerjadinFeedback: vi.fn(),
  loadPerjadinFeedbackAverages: vi.fn(),
}));

async function person(email: string, fixture: { role?: "Staff" | "Pimpinan"; grants?: Grant[] }) {
  let found = await addPerson({
    fullName: `Orang ${email}`,
    email,
    role: fixture.role ?? "Staff",
  });
  for (const grant of fixture.grants ?? []) found = await withGrant(found, grant);
  return found as Person;
}

/** One delivered offline Session holding one link row ("Ani Daring") and one paper row ("Budi Lembar"). */
async function oneOfEach() {
  const editor = await person("editor@itb.ac.id", { grants: ["Perjadin Editor"] });
  await addProvince("JB", "Jawa Barat");
  const cluster = await addCluster({ slug: "c", name: "Cluster Contoh" });
  const school = await addSchool({
    slug: "sma-contoh-1",
    name: "SMA Contoh 1",
    clusterId: cluster.id,
    provinceCode: "JB",
  });
  const perjadin = await addPerjadin({
    picPersonId: editor.id,
    startsOn: "2026-11-02",
    endsOn: "2026-11-04",
  });
  const session = await addOfflineSession({
    schoolId: school.id,
    perjadinId: perjadin.id,
    heldOn: "2026-11-03",
    status: "delivered",
  });
  await addParticipantFeedback({ sessionId: session.id, classKind: "Student", name: "Ani Daring" });
  const imported = await importParticipantFeedback(editor, {
    sessionId: session.id,
    participantType: "Siswa",
    fileName: "rekap.xlsx",
    fileSha256: "e".repeat(64),
    rows: [
      {
        name: "Budi Lembar",
        ratings: { hands_on_rbl: null, materials: 8, instructor: null, relevance: null },
        comments: { hands_on_rbl: null, materials: null, instructor: null, relevance: null },
        answers: { knowledgeGain: null, suggestions: null },
      },
    ],
  });
  expect(imported.outcome).toBe("imported");
  return { editor };
}

const READ = {
  filters: NO_FEEDBACK_FILTERS,
  scope: NO_PARTICIPANT_FEEDBACK_SCOPE,
  sort: DEFAULT_FEEDBACK_SORT,
};

const byName = (rows: ParticipantFeedbackRow[]) =>
  Object.fromEntries(rows.map((row) => [row.name, row]));

async function others() {
  return [
    await person("plain@itb.ac.id", {}),
    await person("daring@itb.ac.id", { grants: ["Daring Editor", "Dashboard Editor"] }),
    await person("pimpinan@itb.ac.id", { role: "Pimpinan" }),
  ];
}

describe("who receives a row's source", () => {
  beforeEach(resetDatabase);

  it("is a Perjadin Editor or an Administrator, from the page and the export", async () => {
    const { editor } = await oneOfEach();
    const admin = await person("admin@itb.ac.id", { grants: ["Administrator"] });

    for (const caller of [editor, admin]) {
      const page = byName((await participantFeedbackPage(caller, { ...READ, cursor: null })).rows);
      expect(page["Ani Daring"]!.source).toBe("link");
      expect(page["Budi Lembar"]!.source).toBe("paper");

      const exported = byName(await participantFeedbackExport(caller, READ));
      expect(exported["Ani Daring"]!.source).toBe("link");
      expect(exported["Budi Lembar"]!.source).toBe("paper");
    }
  });

  it("is nobody else: the field is absent, not merely empty", async () => {
    await oneOfEach();

    for (const caller of await others()) {
      const page = (await participantFeedbackPage(caller, { ...READ, cursor: null })).rows;
      const exported = await participantFeedbackExport(caller, READ);
      expect(page).toHaveLength(2);
      for (const row of [...page, ...exported]) expect(row).not.toHaveProperty("source");
    }
  });

  it("is never the Unified Dashboard's, which counts paper rows like any other", async () => {
    const { editor } = await oneOfEach();

    const figures = await participantFeedbackFigures(editor, NO_PARTICIPANT_FEEDBACK_SCOPE);
    expect(figures).not.toHaveProperty("source");
    expect(figures.responseCount).toBe(2);

    // The payload as served to the Unified Dashboard: no source, and no breakdown by it.
    const payload = JSON.stringify(await summary());
    expect(payload).not.toMatch(/"source"|"paper"|"link"|Kertas|Tautan/);
  });
});

describe("the Peserta CSV", () => {
  beforeEach(resetDatabase);

  async function download(caller: Person) {
    vi.mocked(requirePerson).mockResolvedValue(caller);
    const response = await exportPeserta(new Request("http://localhost/feedback/ekspor/peserta"));
    // The file as sent, BOM included — `Response.text()` would strip it.
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(await response.arrayBuffer());
  }

  it("carries Sumber, after Tipe Peserta, for a Perjadin Editor and an Administrator", async () => {
    const { editor } = await oneOfEach();
    const admin = await person("admin@itb.ac.id", { grants: ["Administrator"] });

    for (const caller of [editor, admin]) {
      const [header, ...rows] = parseCsv(await download(caller));
      expect(header!.slice(3, 6)).toEqual(["Tipe Peserta", "Sumber", "Nama"]);
      const sumber = Object.fromEntries(rows.map((cells) => [cells[5], cells[4]]));
      expect(sumber).toEqual({ "Ani Daring": "Tautan", "Budi Lembar": "Kertas" });
    }
  });

  it("is unchanged for everyone else: the editor's file without its Sumber column", async () => {
    const { editor } = await oneOfEach();
    const editorFile = parseCsv(await download(editor));
    const sumber = editorFile[0]!.indexOf("Sumber");
    const withoutSumber = editorFile.map((cells) => cells.filter((_, index) => index !== sumber));

    for (const caller of await others()) {
      const csv = await download(caller);
      expect(parseCsv(csv)).toEqual(withoutSumber);
      // And byte for byte as the CSV was written before Sumber existed: no options, no `source`.
      const rows = await participantFeedbackExport(caller, READ);
      expect(csv).toBe(participantFeedbackCsv(rows));
    }
  });
});

describe("the Kertas badge on a Peserta card", () => {
  const base: ParticipantFeedbackRow = {
    id: "row",
    name: "Budi Contoh",
    classKind: "Student",
    schoolId: "school",
    schoolName: "SMA Contoh 1",
    sessionId: "session",
    sessionMode: "offline",
    sesi: 1,
    heldOn: "2026-11-03",
    startsAt: "08:00:00",
    timeZone: "WIB",
    handsOnRbl: 9,
    materials: 8,
    instructor: 7,
    relevance: 10,
    rowAverage: 8.5,
    handsOnRblComment: null,
    materialsComment: null,
    instructorComment: null,
    relevanceComment: null,
    knowledgeGain: null,
    suggestions: null,
    submittedOn: "2026-11-03",
    submittedAt: new Date("2026-11-03T03:15:00Z"),
  };

  function card(row: ParticipantFeedbackRow) {
    const html = renderToStaticMarkup(
      <FeedbackView
        participantFirstPage={{ rows: [row], nextCursor: null, total: 1 }}
        participantAverages={{ handsOnRbl: 9, instructor: 7, materials: 8, relevance: 10 }}
        participantSchools={[]}
        perjadinFirstPage={{ rows: [], nextCursor: null, total: 0 }}
        perjadinAverages={{
          lodging: 0,
          transport: 0,
          meals: 0,
          punctuality: 0,
          pendampingSupport: null,
        }}
        perjadinTrips={[]}
      />,
    );
    return html.slice(html.indexOf(">Budi Contoh<"));
  }

  it("marks a paper row", () => {
    expect(card({ ...base, source: "paper" })).toMatch(/data-slot="badge"[^>]*>Kertas</);
  });

  it("marks neither a link row nor a row whose source was withheld", () => {
    expect(card({ ...base, source: "link" })).not.toContain("Kertas");
    expect(card(base)).not.toContain("Kertas");
  });
});
