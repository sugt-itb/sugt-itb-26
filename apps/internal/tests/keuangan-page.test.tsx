import { BlokTable, toggled } from "-/app/(app)/keuangan/blok-view";
import Page from "-/app/(app)/keuangan/page";
import { fetchLpjWorkbook, type LpjWorkbookResult, readLpjWorkbook } from "-/lib/keuangan/workbook";
import { requirePerson } from "-/lib/person";
import { db, schema } from "@sugt/db";
import { keuanganSourceForRead, setKeuanganSource, type Person } from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { addPerson, resetDatabase } from "./support/fixtures";
import {
  blokBRows,
  blokBSheet,
  blokRows,
  blokSheet,
  detailRow,
  lpjWorkbook,
  REKAP_HEADER,
  rekapRows,
  rekapSheet,
} from "./support/lpj";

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

  it("shows a Blok tab and none of the Rekap tab", async () => {
    const html = await renderAs(admin, "blok-b");

    expect(strip(html).selected).toEqual(["Blok B"]);
    expect(html).toContain("Kelompok Contoh Satu");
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
    const rows = rekapRows();
    rows[4] = REKAP_HEADER.map((cell) => (cell === "Serapan" ? "Persen" : cell));
    vi.mocked(fetchLpjWorkbook).mockResolvedValue(
      await readLpjWorkbook(lpjWorkbook(rekapSheet(rows))),
    );

    const html = await render();

    expect(html).toContain("Gagal memuat data keuangan dari spreadsheet");
    expect(html).not.toContain("Baris 5");
    expect(strip(html)).toEqual({ labels: TAB_LABELS, selected: ["Rekap"] });
    expect(html).not.toContain("<table");
    expect(html).not.toContain("Rp");

    // Another tab still opens: the broken one fails alone.
    const blok = await render("blok-a");
    expect(blok).toContain("Line Satu Contoh");
    expect(blok).not.toContain("Gagal memuat");
  });

  it("fails only a Blok tab that has drifted, while Rekap and the other Blok tabs render", async () => {
    vi.mocked(requirePerson).mockResolvedValue(keuangan);
    await storeSource();
    const rows = blokRows("C", "link");
    rows[10] = ["C.3", "Judul tanpa angka", null, null, null, null, null, null, null, null, null];
    vi.mocked(fetchLpjWorkbook).mockResolvedValue(
      await readLpjWorkbook(lpjWorkbook(undefined, { C: blokSheet("C", "link", rows) })),
    );

    const blokC = await render("blok-c");
    expect(blokC).toContain("Gagal memuat data keuangan dari spreadsheet");
    expect(blokC).not.toContain("Baris 11");
    expect(blokC).not.toContain("<table");
    expect(strip(blokC).selected).toEqual(["Blok C"]);

    for (const [tab, text] of [
      [undefined, "Milestones 100%"],
      ["blok-a", "Line Satu Contoh"],
      ["blok-f", "Line Satu Contoh"],
    ] as const) {
      const html = await render(tab);
      expect(html).toContain(text);
      expect(html).not.toContain("Gagal memuat");
    }
  });
});

describe("a Blok tab", () => {
  const admin = person("Staff", ["Administrator"]);

  /** The markup from `start` up to (not including) `end`. */
  const between = (html: string, start: string, end: string) =>
    html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));

  it.each([["blok-a"], ["blok-c"], ["blok-e"], ["blok-f"]])(
    "%s shows the Blok header row's summary, then its Budget Lines in sheet order",
    async (tab) => {
      const html = await renderAs(admin, tab);

      const summary = html.slice(0, html.indexOf("<table"));
      expect(summary).toContain("Blok Lain Contoh");
      expect(summary).toContain("Rp5.000.000");
      expect(summary).toContain("Rp3.000.000");
      expect(summary).toContain("Rp2.000.000");
      const lines = [
        "Line Satu Contoh",
        "Line Dua Contoh",
        "Line Tiga Contoh",
        "Line Empat Contoh",
      ];
      const at = lines.map((line) => html.indexOf(line));
      expect(at.every((index) => index > 0)).toBe(true);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
    },
  );

  it("puts a line's Expenditures in place behind its toggle, closed, with no further read", async () => {
    const html = await renderAs(admin, "blok-c");

    expect(html).toMatch(/aria-expanded="false" aria-controls="baris-7"/);
    expect(html).toMatch(/<tr[^>]*id="baris-7"[^>]*hidden=""/);
    const expenditures = between(html, 'id="baris-7"', "Line Dua Contoh");
    for (const text of [
      "Pengeluaran 1a",
      "Pengeluaran 1b",
      "Pengeluaran 1c",
      "12 Okt 2026",
      "12-13 Okt 2026",
      "Rp250.000",
      "Orang × Bulan",
    ]) {
      expect(expenditures).toContain(text);
    }
    // A line with no Expenditures has no toggle.
    expect(html).not.toContain('aria-controls="baris-11"');
    expect(fetchLpjWorkbook).toHaveBeenCalledTimes(1);
  });

  it("links a bukti cell to its hyperlink in a new tab, and shows a bukti with none as text", async () => {
    const html = await renderAs(admin, "blok-c");

    expect(html).toMatch(
      /<a[^>]*href="https:\/\/drive\.google\.com\/file\/d\/made-up-C-bukti-1a\/view"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>bukti-1a<\/a>/,
    );
    expect(html).toContain("bukti-1b.pdf");
    expect(html).not.toMatch(/<a[^>]*>bukti-1b\.pdf<\/a>/);
  });

  it("shows Expenditures directly under the Blok in their place, with their Kode", async () => {
    const html = await renderAs(admin, "blok-c");

    const loose = html.indexOf(">C.13<");
    expect(loose).toBeGreaterThan(html.indexOf("Line Tiga Contoh"));
    expect(loose).toBeLessThan(html.indexOf("Line Empat Contoh"));
    expect(between(html, ">C.13<", "Line Empat Contoh")).toContain("Pengeluaran Langsung Lanjutan");
    expect(html).not.toMatch(/<tr[^>]*data-loose=""[^>]*hidden/);
  });

  it("shows a line's own Nilai, text in a money cell, and marks a negative Sisa", async () => {
    const html = await renderAs(admin, "blok-c");

    const line = between(html, "Line Dua Contoh", "Line Tiga Contoh");
    expect(line).toContain("Rp75.000");
    expect(line).toContain(">#REF!<");
    expect(line).toMatch(/<[^>]*data-negative="true"[^>]*>-Rp100\.000</);
  });

  it("shows each Status as a badge toned by its prefix, its text as written", async () => {
    const html = await renderAs(admin, "blok-c");

    const badge = (text: string) =>
      new RegExp(`<span[^>]*data-tone="([a-z]+)"[^>]*>${text}</span>`).exec(html)?.[1];
    expect(badge("⚠ Melebihi pagu")).toBe("warning");
    expect(badge("Belum ada realisasi")).toBe("muted");
    expect(badge("OK")).toBe("neutral");
  });
});

/** A Blok tab of the made-up workbook, read. */
async function blokTab(
  slug: "blok-b" | "blok-c" | "blok-d",
  blok?: Parameters<typeof lpjWorkbook>[1],
) {
  const result = await readLpjWorkbook(lpjWorkbook(undefined, blok));
  if (!result.ok || !result.workbook[slug].ok) throw new Error(`${slug} should read`);
  return result.workbook[slug].tab;
}

/**
 * Every element `node` builds, through its children and the plain function components it calls. A
 * component that uses a hook cannot be called outside a render, so its subtree is skipped — none of
 * the toggles sit in one.
 */
function* elements(node: ReactNode): Generator<ReactElement<Record<string, unknown>>> {
  if (Array.isArray(node)) for (const child of node) yield* elements(child);
  else if (isValidElement<Record<string, unknown>>(node)) {
    yield node;
    if (typeof node.type !== "function") {
      yield* elements(node.props.children as ReactNode);
      return;
    }
    let built: ReactNode;
    try {
      built = (node.type as (props: unknown) => ReactNode)(node.props);
    } catch {
      return;
    }
    yield* elements(built);
  }
}

/** Press every toggle `node` builds, in document order. */
function pressEveryToggle(node: ReactNode) {
  for (const element of elements(node)) {
    if (element.type === "button") (element.props.onClick as () => void)();
  }
}

describe("Blok B and D", () => {
  const admin = person("Staff", ["Administrator"]);

  it("shows Blok B's summary, its Klaster table as written, then its Kelompoks closed", async () => {
    const html = await renderAs(admin, "blok-b");

    const klaster = html.slice(html.indexOf("data-klaster"), html.indexOf("</section>"));
    expect(klaster).toContain("A. REKAP PER KLASTER");
    for (const text of ["Wilayah Contoh Utara", "TOTAL", "41,7%", "105,6%", "Kelompok ⚠"]) {
      expect(klaster).toContain(text);
    }
    expect(klaster).toMatch(/data-negative="true"[^>]*>-Rp50\.000</);
    expect(html.indexOf("Pembelajaran Luring Contoh")).toBeLessThan(html.indexOf("data-klaster"));

    // Closed: a Kelompok's first line, not its Schools, and none of its lines.
    expect(html).toContain("Kelompok Contoh Satu");
    expect(html).not.toContain("SMA Contoh Satu, SMA Contoh Dua");
    expect(html).not.toContain("Transport Contoh");
    expect(html).toMatch(/aria-expanded="false"[^>]*>.*?K1-G01/);
  });

  it("opens a Kelompok to its lines and full Uraian, and a line to its Luring rows, then its Expenditures", async () => {
    const tab = await blokTab("blok-b");

    const kelompok = renderToStaticMarkup(
      <BlokTable
        tab={tab}
        open={new Set([12])}
        onToggle={() => {}}
      />,
    );
    expect(kelompok).toContain("Kelompok Contoh Satu\nSMA Contoh Satu, SMA Contoh Dua");
    expect(kelompok).toContain("Transport Contoh");
    expect(kelompok).toContain("Konsumsi Contoh");
    expect(kelompok).not.toContain("Akun Bersama Contoh");
    expect(kelompok).toMatch(/<tr[^>]*id="baris-14"[^>]*hidden=""/);
    expect(kelompok).toMatch(/aria-controls="baris-14 baris-15 baris-16"/);

    const line = renderToStaticMarkup(
      <BlokTable
        tab={tab}
        open={new Set([12, 13])}
        onToggle={() => {}}
      />,
    );
    for (const id of ["baris-14", "baris-15", "baris-16"]) {
      expect(line).toMatch(new RegExp(`<tr[^>]*id="${id}"(?![^>]*hidden)[^>]*>`));
    }
    expect(line.indexOf("Luring 2 — November 2026")).toBeLessThan(
      line.indexOf("Transport Luring 1 Contoh"),
    );
  });

  it("asks for a Kelompok, and once it is open its lines, to be opened by their sheet row", async () => {
    const tab = await blokTab("blok-b");

    const closed = vi.fn();
    pressEveryToggle(BlokTable({ tab, open: new Set(), onToggle: closed }));
    expect(closed.mock.calls).toEqual([[12], [22]]);

    const open = vi.fn();
    pressEveryToggle(BlokTable({ tab, open: new Set([12]), onToggle: open }));
    expect(open.mock.calls).toEqual([[12], [13], [18], [22]]);
  });

  it("shows an open line's Luring rows, transport subtotals and Expenditures in sheet order", async () => {
    const rows = blokBRows();
    rows.splice(14, 0, detailRow({ Uraian: "   · Kereta Contoh", Realisasi: 60_000 }));
    // Row 16 is now Luring 2; an Expenditure before it splits the line's Expenditures in two runs.
    rows.splice(15, 0, detailRow({ Kode: "1.1.1", Uraian: "Tiket Luring Satu", Nilai: 60_000 }));
    rows.push(detailRow({ Uraian: "TOTAL KESELURUHAN", Realisasi: 1_200_000 }));
    const tab = await blokTab("blok-b", { B: blokBSheet(rows) });
    const shown = (open: number[]) =>
      renderToStaticMarkup(
        <BlokTable
          tab={tab}
          open={new Set(open)}
          onToggle={() => {}}
        />,
      );

    const open = shown([12, 13]);
    const at = [
      "Luring 1 — Oktober 2026",
      "· Kereta Contoh",
      "Tiket Luring Satu",
      "Luring 2 — November 2026",
      "Transport Luring 1 Contoh",
      "Transport Luring 1 Lanjutan",
    ].map((text) => open.indexOf(text));
    expect(at.every((index) => index > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(open).toContain('aria-controls="baris-14 baris-15 baris-16 baris-17 baris-18"');

    // The grand total is the Blok's own row, shown with every Kelompok closed.
    expect(shown([])).toMatch(/<tr[^>]*data-total=""(?![^>]*hidden)[^>]*>.*TOTAL KESELURUHAN/);
  });

  it("lets a Kelompok with no Budget Lines open to its full Uraian", async () => {
    const rows = blokBRows();
    rows.push(
      detailRow({ Kode: "K9-G09", Uraian: "Kelompok Tanpa Line\nSMA Contoh Empat", Status: "OK" }),
    );
    const result = await readLpjWorkbook(lpjWorkbook(undefined, { B: blokBSheet(rows) }));
    if (!result.ok || !result.workbook["blok-b"].ok) throw new Error("Blok B should read");
    const tab = result.workbook["blok-b"].tab;

    const onToggle = vi.fn();
    pressEveryToggle(BlokTable({ tab, open: new Set(), onToggle }));
    expect(onToggle.mock.calls.at(-1)).toEqual([25]);
    expect(
      renderToStaticMarkup(
        <BlokTable
          tab={tab}
          open={new Set([25])}
          onToggle={() => {}}
        />,
      ),
    ).toContain("Kelompok Tanpa Line\nSMA Contoh Empat");
  });

  it("shows Blok D's event line directly under the Blok, outside its closed Kelompoks", async () => {
    const html = await renderAs(admin, "blok-d");

    expect(html).not.toContain("data-klaster");
    expect(html).toContain("Pameran Contoh");
    expect(html).toContain("Kelompok Contoh Sembilan");
    expect(html).not.toContain("Kunjungan Contoh");
    expect(html).toMatch(/<tr[^>]*id="baris-13"[^>]*hidden=""/);
  });

  it("fails Blok B alone while Blok D renders", async () => {
    vi.mocked(requirePerson).mockResolvedValue(admin);
    await storeSource();
    const rows = blokBRows();
    rows[3] = null;
    vi.mocked(fetchLpjWorkbook).mockResolvedValue(
      await readLpjWorkbook(lpjWorkbook(undefined, { B: blokBSheet(rows) })),
    );

    const b = await render("blok-b");
    expect(b).toContain("Gagal memuat data keuangan dari spreadsheet");
    expect(b).not.toContain("Kelompok Contoh Satu");
    expect(await render("blok-d")).toContain("Pameran Contoh");
  });
});

describe("opening a Budget Line", () => {
  const blokC = () => blokTab("blok-c");

  it("shows an open line's Expenditures and leaves the others hidden", async () => {
    const html = renderToStaticMarkup(
      <BlokTable
        tab={await blokC()}
        open={new Set([6])}
        onToggle={() => {}}
      />,
    );

    expect(html).toMatch(/aria-expanded="true" aria-controls="baris-7"/);
    expect(html).toMatch(/<tr[^>]*id="baris-7"(?![^>]*hidden)[^>]*>/);
  });

  it("asks for a line to be opened by its sheet row when its toggle is pressed", async () => {
    const onToggle = vi.fn();
    const table = BlokTable({ tab: await blokC(), open: new Set(), onToggle });

    const toggle = [...elements(table)].find(
      (element) => element.props["aria-controls"] === "baris-7",
    );
    (toggle?.props.onClick as () => void)();

    expect(onToggle).toHaveBeenCalledWith(6);
  });

  it("opens a closed one and closes an open one, leaving the others as they were", () => {
    const none = new Set<number>();
    const first = toggled(none, 6);
    expect([...first]).toEqual([6]);
    expect([...toggled(first, 15)].sort((a, b) => a - b)).toEqual([6, 15]);
    expect([...toggled(toggled(first, 15), 6)]).toEqual([15]);
    expect([...none]).toEqual([]);
  });
});
