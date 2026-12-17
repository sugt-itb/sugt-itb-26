import { participantFeedbackCsv } from "-/app/(app)/feedback/ekspor/feedback-csv";
import { FeedbackView } from "-/components/feedback-view";
import {
  DEFAULT_FEEDBACK_SORT,
  importParticipantFeedback,
  NO_FEEDBACK_FILTERS,
  NO_PARTICIPANT_FEEDBACK_SCOPE,
  participantFeedbackAverages,
  participantFeedbackFigures,
  participantFeedbackPage,
  schoolDetail,
  type FeedbackImportRow,
  type ParticipantFeedbackRow,
} from "@sugt/db/queries";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { parseCsv } from "./support/csv";
import {
  addCluster,
  addOfflineSession,
  addPerjadin,
  addPerson,
  addProvince,
  addSchool,
  resetDatabase,
  withGrant,
} from "./support/fixtures";

/**
 * **Every reader is safe for a missing Rating** (#582). A paper row may leave a Rating blank; no
 * reader counts it as 0, no row average turns NULL, and the card and CSV show it as missing. Made-up
 * names and Schools only.
 */

vi.mock("-/app/(app)/feedback/actions", () => ({
  loadParticipantFeedback: vi.fn(),
  loadParticipantFeedbackAverages: vi.fn(),
  loadParticipantFeedbackCharts: vi.fn(),
  loadPerjadinFeedback: vi.fn(),
  loadPerjadinFeedbackAverages: vi.fn(),
}));

function paperRow(name: string, ratings: Partial<FeedbackImportRow["ratings"]>): FeedbackImportRow {
  return {
    name,
    ratings: { hands_on_rbl: null, materials: null, instructor: null, relevance: null, ...ratings },
    comments: { hands_on_rbl: null, materials: null, instructor: null, relevance: null },
    answers: { knowledgeGain: null, suggestions: null },
  };
}

/** One delivered offline Session at `SMA Contoh 1`, with `rows` imported onto it as Siswa. */
async function importedOnto(rows: FeedbackImportRow[]) {
  const editor = await withGrant(
    await addPerson({ fullName: "Editor Contoh", email: "editor@itb.ac.id", role: "Staff" }),
    "Perjadin Editor",
  );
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
  const result = await importParticipantFeedback(editor, {
    sessionId: session.id,
    participantType: "Siswa",
    fileName: "rekap.xlsx",
    fileSha256: "f".repeat(64),
    rows,
  });
  expect(result.outcome).toBe("imported");
  return { editor, school, session };
}

describe("a paper row missing a Rating, read from the database", () => {
  beforeEach(resetDatabase);

  it("averages over the Ratings present and is matched by no bound on the missing one", async () => {
    const { editor } = await importedOnto([
      paperRow("Budi Contoh", { materials: 9, instructor: 6 }),
    ]);
    const read = (filters = NO_FEEDBACK_FILTERS) =>
      participantFeedbackPage(editor, {
        filters,
        scope: NO_PARTICIPANT_FEEDBACK_SCOPE,
        cursor: null,
        sort: DEFAULT_FEEDBACK_SORT,
      });

    const [row] = (await read()).rows;
    expect(row).toMatchObject({ relevance: null, handsOnRbl: null, rowAverage: 7.5 });

    for (const value of ["le7", "gt7"] as const) {
      expect((await read({ ...NO_FEEDBACK_FILTERS, relevance: value })).rows).toEqual([]);
    }
    expect((await read({ ...NO_FEEDBACK_FILTERS, reviewType: "gt7" })).rows).toHaveLength(1);
  });

  it("leaves the missing Rating out of the averages rather than counting it 0", async () => {
    const { editor } = await importedOnto([
      paperRow("Budi Contoh", { materials: 9, instructor: 6 }),
      paperRow("Ani Contoh", { materials: 7, instructor: 8, relevance: 10 }),
    ]);

    await expect(
      participantFeedbackFigures(editor, NO_PARTICIPANT_FEEDBACK_SCOPE),
    ).resolves.toEqual({
      responseCount: 2,
      handsOnRbl: null,
      materials: 8,
      instructor: 7,
      relevance: 10,
    });
  });

  it("gives the cards no average, not 0.0, for an Aspect no response in scope Rated", async () => {
    const { editor } = await importedOnto([
      paperRow("Budi Contoh", { materials: 9, instructor: 6 }),
    ]);

    await expect(
      participantFeedbackAverages(editor, NO_PARTICIPANT_FEEDBACK_SCOPE),
    ).resolves.toEqual({ handsOnRbl: null, materials: 9, instructor: 6, relevance: null });
  });

  it("counts only the Ratings given on the School's page, and finds the concern among them", async () => {
    const { editor } = await importedOnto([paperRow("Budi Contoh", { instructor: 6 })]);

    const detail = await schoolDetail(editor, "sma-contoh-1");
    expect(detail!.sessions[0]).toMatchObject({
      ratingsFiled: 1,
      concern: { aspect: "instructor", rating: 6 },
    });
  });
});

const row: ParticipantFeedbackRow = {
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
  materials: null,
  instructor: 6,
  relevance: null,
  rowAverage: 7.5,
  handsOnRblComment: null,
  materialsComment: null,
  instructorComment: null,
  relevanceComment: null,
  knowledgeGain: null,
  suggestions: null,
  submittedOn: "2026-11-03",
  submittedAt: new Date("2026-11-03T03:15:00Z"),
};

describe("a paper row missing a Rating, on screen and in the CSV", () => {
  it("shows '—' on the card for each missing Rating", () => {
    const html = renderToStaticMarkup(
      <FeedbackView
        participantFirstPage={{ rows: [row], nextCursor: null, total: 1 }}
        participantAverages={{ handsOnRbl: 9, instructor: 6, materials: 0, relevance: 0 }}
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
    const start = html.indexOf(">Budi Contoh<");
    const card = html.slice(start);

    expect(card).toMatch(/Materi<\/span><span[^>]*>—</);
    expect(card).toMatch(/Relevansi<\/span><span[^>]*>—</);
    expect(card).toMatch(/Narasumber<\/span><span[^>]*>6</);
  });

  it("writes an empty cell for each missing Rating", () => {
    const [header, values] = parseCsv(participantFeedbackCsv([row]));
    const cell = (column: string) => values![header!.indexOf(column)];

    expect(cell("Materi")).toBe("");
    expect(cell("Relevansi")).toBe("");
    expect(cell("Narasumber")).toBe("6");
    expect(cell("Rata-rata")).toBe("7.5");
  });
});
