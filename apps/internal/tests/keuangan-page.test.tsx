import Page from "-/app/(app)/keuangan/page";
import { fetchLpjWorkbook, type LpjWorkbookResult, readLpjWorkbook } from "-/lib/keuangan/workbook";
import { requirePerson } from "-/lib/person";
import { db, schema } from "@sugt/db";
import { keuanganSourceForRead, setKeuanganSource, type Person } from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { addPerson, resetDatabase } from "./support/fixtures";
import { lpjWorkbook } from "./support/lpj";

/**
 * **`/keuangan`, the page** (#550, #600): a read-only view of Finance's LPJ workbook, one tab at a
 * time.
 *
 * The stored source is real: `setKeuanganSource` writes it to the test database and the page reads it
 * through the real `keuanganSourceForRead`, wrapped only to count its calls. The workbook fetch is
 * stubbed, since the sheet is the one thing no test can reach, but what it answers is the real
 * reader's result for a made-up `.xlsx` (`readLpjWorkbook`, tested on its own). So this file pins what
 * the page does with them: who reaches it, what it reads and in which order, and what it renders.
 * Made-up data only: the repo is public.
 */

vi.mock("-/lib/person", () => ({ requirePerson: vi.fn() }));
// The tab strip navigates with `useRouter`, which needs a mounted app router; nothing is clicked here.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: () => undefined }),
}));
vi.mock("@sugt/db/queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@sugt/db/queries")>();
  return { ...actual, keuanganSourceForRead: vi.fn(actual.keuanganSourceForRead) };
});
vi.mock("-/lib/keuangan/workbook", async (importOriginal) => ({
  ...(await importOriginal<typeof import("-/lib/keuangan/workbook")>()),
  fetchLpjWorkbook: vi.fn(),
}));

const FORBIDDEN = "NEXT_HTTP_ERROR_FALLBACK;403";

const person = (role: Role, grants: Grant[] = []): Person => ({
  id: "00000000-0000-4000-8000-000000000001",
  fullName: "Orang",
  email: "orang@itb.ac.id",
  role,
  grants,
});

/** An Administrator sets the source, as `/pengaturan` does; its time is pinned to 4 Nov. */
async function storeSource() {
  const admin = await addPerson({ fullName: "Ani", email: "ani@itb.ac.id", role: "Staff" });
  await setKeuanganSource(
    { ...admin, grants: ["Administrator"] },
    {
      url: "https://docs.google.com/spreadsheets/d/made-up-sheet/edit#gid=7",
      sheetId: "made-up-sheet",
    },
  );
  await db.update(schema.keuanganSource).set({ updatedAt: new Date("2026-11-04T03:00:00Z") });
}

/** The real reader's answer for the made-up workbook. */
const WORKBOOK: Promise<LpjWorkbookResult> = readLpjWorkbook(lpjWorkbook());

async function digestOf(call: Promise<unknown>) {
  const thrown = await call.then(
    () => null,
    (error: unknown) => error,
  );
  return (thrown as { digest?: string } | null)?.digest;
}

const render = async (tab?: string | string[]) =>
  renderToStaticMarkup(
    await Page({ searchParams: Promise.resolve(tab === undefined ? {} : { tab }) } as never),
  );

/** The page as `viewer` sees it, with the source set and the workbook reading cleanly. */
async function renderAs(viewer: Person, tab?: string | string[]) {
  vi.mocked(requirePerson).mockResolvedValue(viewer);
  await storeSource();
  vi.mocked(fetchLpjWorkbook).mockResolvedValue(await WORKBOOK);
  return render(tab);
}

beforeEach(async () => {
  await resetDatabase();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "1");
});

const TAB_LABELS = ["Rekap", "Blok A", "Blok B", "Blok C", "Blok D", "Blok E", "Blok F"];

/** The tab strip's labels, in order, and which one is selected. */
function strip(html: string) {
  const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]*)<\/button>/g)];
  return {
    labels: tabs.map(([, label]) => label),
    selected: tabs.filter(([tag]) => /aria-selected="true"/.test(tag!)).map(([, label]) => label),
  };
}

describe("who reaches /keuangan", () => {
  it.each([
    ["a Keuangan holder", person("Staff", ["Keuangan"])],
    ["an Administrator", person("Staff", ["Administrator"])],
    ["a Pimpinan", person("Pimpinan")],
  ])("opens for %s, reading the source and then the workbook", async (_, viewer) => {
    const html = await renderAs(viewer);

    expect(html).toContain("Rekap Anggaran Contoh");
    expect(keuanganSourceForRead).toHaveBeenCalledWith(viewer);
    expect(fetchLpjWorkbook).toHaveBeenCalledWith({ sheetId: "made-up-sheet" });
  });

  it.each([
    [[]],
    [["Perjadin Editor"]],
    [["Daring Editor"]],
    [["Dashboard Editor"]],
    [["Dashboard Viewer"]],
  ] as Grant[][][])(
    "answers 403 to a Staff holding %j, reading neither source nor workbook",
    async (grants) => {
      vi.mocked(requirePerson).mockResolvedValue(person("Staff", grants));

      await expect(digestOf(render())).resolves.toBe(FORBIDDEN);
      expect(keuanganSourceForRead).not.toHaveBeenCalled();
      expect(fetchLpjWorkbook).not.toHaveBeenCalled();
    },
  );
});

describe("with no source set", () => {
  it.each([
    ["an Administrator", person("Staff", ["Administrator"]), true],
    ["a Keuangan holder", person("Staff", ["Keuangan"]), false],
    ["a Pimpinan", person("Pimpinan"), false],
  ])(
    "shows %s the notice, and the /pengaturan link only to an Administrator",
    async (_, viewer, link) => {
      vi.mocked(requirePerson).mockResolvedValue(viewer);

      const html = await render();

      expect(html).toContain("Sumber data keuangan belum diatur.");
      expect(html.includes('href="/pengaturan"')).toBe(link);
      expect(html).not.toContain("<table");
      expect(html).not.toContain('role="tab"');
      expect(fetchLpjWorkbook).not.toHaveBeenCalled();
    },
  );
});

describe("the tab strip", () => {
  const admin = person("Staff", ["Administrator"]);

  it("lists Rekap and Blok A to F, with Rekap selected by default", async () => {
    expect(strip(await renderAs(admin))).toEqual({ labels: TAB_LABELS, selected: ["Rekap"] });
  });

  it.each([
    ["blok-a", "Blok A"],
    ["blok-f", "Blok F"],
    ["rekap", "Rekap"],
  ])("selects the tab ?tab=%s names", async (tab, label) => {
    expect(strip(await renderAs(admin, tab)).selected).toEqual([label]);
  });

  it.each([["nope"], ["BLOK-A"], [["blok-a", "blok-b"]]] as (string | string[])[][])(
    "falls back to Rekap for ?tab=%j",
    async (tab) => {
      const html = await renderAs(admin, tab);

      expect(strip(html).selected).toEqual(["Rekap"]);
      expect(html).toContain("Milestones 100%");
    },
  );

  it("shows a Blok tab's notice and none of the Rekap tab", async () => {
    const html = await renderAs(admin, "blok-c");

    expect(html).toContain("Tab Blok C belum tersedia.");
    expect(html).not.toContain("<table");
    expect(html).not.toContain("Milestones 100%");
  });
});

describe("the Rekap tab", () => {
  const admin = person("Staff", ["Administrator"]);

  /** The markup from `start` up to (not including) `end`. */
  const between = (html: string, start: string, end: string) =>
    html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));

  it("shows the as-of line, then both tables under their titles, in sheet order", async () => {
    const html = await renderAs(admin);

    expect(html).toContain("Realisasi 18 Nov 2026");
    const first = html.indexOf(">Rekap Anggaran Contoh<");
    const second = html.indexOf(">Milestones 100%<");
    expect(first).toBeGreaterThan(html.indexOf("Realisasi 18 Nov 2026"));
    expect(second).toBeGreaterThan(first);
    expect(html.match(/<table/g)).toHaveLength(2);
    for (const header of ["Blok", "Uraian", "Pagu RAB", "Realisasi", "Sisa", "Serapan", "Sumber"]) {
      expect(html).toContain(`>${header}</th>`);
    }
    const rows = ["Persiapan Contoh", "Pembelajaran Contoh", "Klaster Contoh", "Evaluasi Contoh"];
    const at = rows.map((row) => html.indexOf(row));
    expect(at.every((index) => index > first && index < second)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html.indexOf("Milestone Contoh")).toBeGreaterThan(second);
  });

  it("formats money to the rupiah and Serapan as a percentage with one decimal", async () => {
    const html = await renderAs(admin);

    const blokB = between(html, "Pembelajaran Contoh", "Klaster Contoh");
    expect(blokB).toContain("Rp2.000.000");
    expect(blokB).toContain("Rp2.500.000");
    expect(blokB).toContain("125,0%");
    expect(between(html, ">TOTAL<", "Sisa dana")).toContain("80,4%");
  });

  it("marks a negative Sisa and no other figure", async () => {
    const html = await renderAs(admin);

    expect(html).toMatch(/<[^>]*data-negative="true"[^>]*>-Rp500\.000</);
    expect(html.match(/data-negative="true"/g)).toHaveLength(1);
  });

  it("shows text in a money cell verbatim", async () => {
    const html = await renderAs(admin);

    const blokE = between(html, "Evaluasi Contoh", ">TOTAL<");
    expect(blokE).toContain(">#REF!<");
    expect(blokE).toContain(">=C9-D9<");
  });

  it("opens a cell's hyperlink in a new tab", async () => {
    vi.mocked(requirePerson).mockResolvedValue(admin);
    await storeSource();
    const workbook = structuredClone(await WORKBOOK);
    if (!workbook.ok || !workbook.workbook.rekap.ok) throw new Error("The fixture did not read");
    workbook.workbook.rekap.tab.tables[0].rows[0]!.cells.Sumber!.link =
      "https://drive.google.com/file/d/made-up/view";
    vi.mocked(fetchLpjWorkbook).mockResolvedValue(workbook);

    const html = await render();

    expect(html).toMatch(
      /<a[^>]*href="https:\/\/drive\.google\.com\/file\/d\/made-up\/view"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>Dana Contoh<\/a>/,
    );
    expect(html.match(/<a /g)).toHaveLength(1);
  });

  it("says where the figures come from and when the source was set, not by whom", async () => {
    const html = await renderAs(admin);

    expect(html).toContain("workbook LPJ Keuangan");
    expect(html).toContain("bukan Uang Perjalanan Terpakai");
    expect(html).toContain("Sumber diatur 4 Nov 2026");
    expect(html).not.toContain("Ani");
  });

  it("has no form, no export and no link to the spreadsheet", async () => {
    const html = await renderAs(admin);

    expect(html).not.toContain("<form");
    expect(html).not.toContain("made-up-sheet");
    expect(html).not.toContain("docs.google.com");
    expect(html).not.toMatch(/ekspor|unduh/i);
    expect(html).not.toContain("Blok B — Pembelajaran Luring");
  });
});

describe("a failed read", () => {
  const keuangan = person("Staff", ["Keuangan"]);

  it("fails the whole page with one generic banner when the workbook cannot be read", async () => {
    vi.mocked(requirePerson).mockResolvedValue(keuangan);
    await storeSource();
    vi.mocked(fetchLpjWorkbook).mockResolvedValue({
      ok: false,
      error: "Gagal memuat data keuangan dari spreadsheet",
      detail: "Spreadsheet menjawab dengan status 404.",
    });

    const html = await render();

    expect(html.match(/Gagal memuat data keuangan dari spreadsheet/g)).toHaveLength(1);
    expect(html).not.toContain("status 404");
    expect(html).not.toContain('role="tab"');
    expect(html).not.toContain("<table");
  });

  it("fails only the Rekap tab when it has drifted, keeping the strip and no part of the tab", async () => {
    vi.mocked(requirePerson).mockResolvedValue(keuangan);
    await storeSource();
    vi.mocked(fetchLpjWorkbook).mockResolvedValue({
      ok: true,
      workbook: {
        rekap: {
          ok: false,
          error: "Gagal memuat data keuangan dari spreadsheet",
          detail: 'Baris 5: kolom "Serapan" tidak ada di kepala tabel.',
        },
      },
    });

    const html = await render();

    expect(html).toContain("Gagal memuat data keuangan dari spreadsheet");
    expect(html).not.toContain("Baris 5");
    expect(strip(html)).toEqual({ labels: TAB_LABELS, selected: ["Rekap"] });
    expect(html).not.toContain("<table");
    expect(html).not.toContain("Rp");

    // Another tab still opens: the broken one fails alone.
    const blok = await render("blok-a");
    expect(blok).toContain("Tab Blok A belum tersedia.");
    expect(blok).not.toContain("Gagal memuat");
  });
});
