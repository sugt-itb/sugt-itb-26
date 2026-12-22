import { BlokTable, BlokView } from "-/app/(app)/keuangan/blok-view";
import Page from "-/app/(app)/keuangan/page";
import type { BlokTab } from "-/lib/keuangan/blok";
import type { BlokSlug } from "-/lib/keuangan/tabs";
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

  it("keeps the spaces Finance indents a label with, in a cell that shows them", async () => {
    vi.mocked(requirePerson).mockResolvedValue(admin);
    await storeSource();
    const rows = rekapRows();
    rows[7]![0] = "   B · K1";
    vi.mocked(fetchLpjWorkbook).mockResolvedValue(
      await readLpjWorkbook(lpjWorkbook(rekapSheet(rows))),
    );

    expect(await render()).toMatch(
      /<td[^>]*class="[^"]*whitespace-pre-wrap[^"]*"[^>]*> {3}B · K1</,
    );
  });

  it("centres every header, and puts text left and figures right", async () => {
    const html = await renderAs(admin);

    const headers = html.match(/<th [^>]*>/g)!;
    expect(headers).toHaveLength(14);
    expect(headers.every((header) => header.includes("text-center"))).toBe(true);
    expect(html).toMatch(/<td[^>]*text-left[^>]*>Persiapan Contoh</);
    expect(html).toMatch(/<td[^>]*text-right[^>]*><span[^>]*>Rp1\.000\.000</);
    expect(html).toMatch(/<td[^>]*text-right[^>]*>25,0%</);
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

const HEADINGS_A = [
  "Kode",
  "Uraian",
  "Tanggal",
  "Sifat",
  "Nilai transaksi",
  "Pagu RAB",
  "Realisasi",
  "Sisa",
  "Status",
  "Nama file bukti",
  "Keterangan",
];
const HEADINGS_B = HEADINGS_A.map(
  (text) => ({ Sifat: "Link Bukti", "Nama file bukti": "Link / nama file bukti" })[text] ?? text,
);

/** A Blok tab of the made-up workbook, read. */
async function blokTab(slug: BlokSlug, blok?: Parameters<typeof lpjWorkbook>[1]) {
  const result = await readLpjWorkbook(lpjWorkbook(undefined, blok));
  if (!result.ok || !result.workbook[slug].ok) throw new Error(`${slug} should read`);
  return result.workbook[slug].tab;
}

/** The markup of `tab` with the rows at the sheet rows `open` opened. */
const markup = (tab: BlokTab, open: number[] = []) =>
  renderToStaticMarkup(
    <BlokTable
      tab={tab}
      open={new Set(open)}
      onOpenChange={() => {}}
    />,
  );

/** The detail table of a Blok tab's markup: its last. */
const detailTable = (html: string) => html.slice(html.lastIndexOf("<table"));

/** A cell's text: tags and screen-reader-only text dropped, its spaces kept. */
const cellText = (cell: string) =>
  cell.replace(/<span class="sr-only">[^<]*<\/span>/g, "").replace(/<[^>]*>/g, "");

const headings = (html: string) =>
  [...detailTable(html).matchAll(/<th[^>]*>(.*?)<\/th>/g)].map(([, text]) => cellText(text!));

/** The detail table's rows: each one's level, whether it has a toggle, and its cells' text. */
const detailRows = (html: string) =>
  [...detailTable(html).matchAll(/<tr[^>]*data-level="(\w+)"[^>]*>([^]*?)<\/tr>/g)].map(
    ([, level, row]) => ({
      level,
      toggle: /aria-expanded="(\w+)"/.exec(row!)?.[1] ?? null,
      cells: [...row!.matchAll(/<td[^>]*>([^]*?)<\/td>/g)].map(([, cell]) => cellText(cell!)),
    }),
  );

/** Each row as its level and Uraian, in the order shown. */
const outline = (html: string) =>
  detailRows(html).map(({ level, cells }) => `${level}: ${cells[1]}`);

describe("a Blok tab", () => {
  const admin = person("Staff", ["Administrator"]);

  it.each<[BlokSlug, string[]]>([
    ["blok-a", HEADINGS_A],
    ["blok-b", HEADINGS_B],
    ["blok-c", HEADINGS_B],
    ["blok-d", HEADINGS_B],
    ["blok-e", HEADINGS_A],
    ["blok-f", HEADINGS_B],
  ])(
    "%s is one flat table under the sheet's own headings, the Blok row first",
    async (slug, texts) => {
      const html = await renderAs(admin, slug);

      expect(headings(html)).toEqual(texts);
      // No table inside the table, and no summary above it.
      expect(html.match(/<table/g)).toHaveLength(slug === "blok-b" ? 2 : 1);
      expect(html).not.toContain("<dl");
      const rows = detailRows(html);
      expect(rows[0]).toMatchObject({ level: "blok", toggle: null });
      expect(rows[0]!.cells[0]).toBe(`Blok ${slug.at(-1)!.toUpperCase()}`);
      expect(rows.every(({ cells }) => cells.length === 11)).toBe(true);
      expect(fetchLpjWorkbook).toHaveBeenCalledTimes(1);
    },
  );

  it("puts the columns, cells and headings alike, in the order the sheet has them", async () => {
    const rows = blokRows("C", "link").map((row) => row && [row[10] ?? null, ...row.slice(0, 10)]);
    const html = markup(await blokTab("blok-c", { C: blokSheet("C", "link", rows) }));

    expect(headings(html)).toEqual(["Keterangan", ...HEADINGS_B.slice(0, 10)]);
    expect(detailRows(html)[1]!.cells.slice(0, 3)).toEqual(["Ket satu", "C.1", "Line Satu Contoh"]);
  });

  it("opens a Budget Line to its Expenditures, each with the Kode the sheet gives it", async () => {
    const tab = await blokTab("blok-a");

    const closed = detailRows(markup(tab));
    expect(closed[1]).toMatchObject({ level: "line", toggle: "false" });
    expect(closed[2]).toMatchObject({ level: "line", toggle: null });
    const open = detailRows(markup(tab, [6]));
    expect(open[1]).toMatchObject({ level: "line", toggle: "true" });
    expect(open.slice(2, 5)).toEqual([
      {
        level: "expenditure",
        toggle: null,
        // The sheet has no Kode here, so none is shown.
        cells: [
          "",
          "Pengeluaran 1a",
          "12 Okt 2026",
          "Riil",
          "Rp250.000",
          "",
          "",
          "",
          "",
          "bukti-1a",
          "",
        ],
      },
      {
        level: "expenditure",
        toggle: null,
        cells: [
          "A.1",
          "Pengeluaran 1b",
          "12-13 Okt 2026",
          "Porsi",
          "Rp350.000",
          "",
          "",
          "",
          "",
          "bukti-1b.pdf",
          "",
        ],
      },
      {
        level: "expenditure",
        toggle: null,
        cells: [
          "A.1.2",
          "Pengeluaran 1c",
          "",
          "Orang × Bulan",
          "Rp1.000",
          "",
          "",
          "",
          "",
          "",
          "Ket 1c",
        ],
      },
    ]);
  });

  it("always shows Expenditures directly under the Blok, in their sheet position", async () => {
    expect(outline(await renderAs(admin, "blok-c"))).toEqual([
      "blok: Blok Lain Contoh",
      "line: Line Satu Contoh",
      "line: Line Dua Contoh",
      "line: Line Tiga Contoh",
      "expenditure: Pengeluaran Langsung",
      "expenditure: Pengeluaran Langsung Lanjutan",
      "line: Line Empat Contoh",
    ]);
  });

  it("keeps sheet order where a line's Expenditure follows one directly under the Blok", async () => {
    const rows = blokRows("C", "link");
    rows[13]![0] = "C.3.1";
    const tab = await blokTab("blok-c", { C: blokSheet("C", "link", rows) });

    expect(outline(markup(tab, [11])).slice(3, 6)).toEqual([
      "line: Line Tiga Contoh",
      "expenditure: Pengeluaran Langsung",
      "expenditure: Pengeluaran Langsung Lanjutan",
    ]);
    expect(outline(markup(tab))).not.toContain("expenditure: Pengeluaran Langsung Lanjutan");
  });

  it("links a bukti cell to its hyperlink in a new tab, and shows a bukti with none as text", async () => {
    const html = markup(await blokTab("blok-c"), [6]);

    expect(html).toMatch(
      /<a[^>]*href="https:\/\/drive\.google\.com\/file\/d\/made-up-C-bukti-1a\/view"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>bukti-1a<\/a>/,
    );
    expect(html).toContain("bukti-1b.pdf");
    expect(html).not.toMatch(/<a[^>]*>bukti-1b\.pdf<\/a>/);
  });

  it("shows a line's own Nilai, text in a money cell, and marks a negative Sisa", async () => {
    const html = await renderAs(admin, "blok-c");

    expect(detailRows(html)[2]!.cells.slice(4, 8)).toEqual([
      "Rp75.000",
      "Rp2.000.000",
      "#REF!",
      "-Rp100.000",
    ]);
    expect(html).toMatch(/<[^>]*data-negative="true"[^>]*>-Rp100\.000</);
  });

  it("shows each Status as a badge toned by its prefix, its text as written", async () => {
    const html = await renderAs(admin, "blok-c");

    const badge = (text: string) =>
      new RegExp(`<span[^>]*data-tone="([a-z]+)"[^>]*>${text}</span>`).exec(html)?.[1];
    expect(badge("⚠ Melebihi pagu")).toBe("warning");
    expect(badge("Belum ada realisasi")).toBe("muted");
    expect(badge("OK")).toBe("neutral");
  });

  it("centres headers and Tanggal, puts text left and figures right, and Kode left even as a number", async () => {
    const rows = blokRows("C", "link");
    rows[5]![0] = 1.1;
    const table = detailTable(
      markup(await blokTab("blok-c", { C: blokSheet("C", "link", rows) }), [6]),
    );

    expect(table.match(/<th [^>]*>/g)!.every((header) => header.includes("text-center"))).toBe(
      true,
    );
    const line = /<tr[^>]*data-level="line"[^]*?<\/tr>/.exec(table)![0];
    const paid = /<tr[^>]*data-level="expenditure"[^]*?<\/tr>/.exec(table)![0];
    const aligned = (row: string) =>
      row.match(/<td[^>]*>/g)!.map((cell) => /text-(left|center|right)/.exec(cell)?.[1]);
    const expected = [
      ...["left", "left", "center", "left"],
      ...["right", "right", "right", "right"],
      ...["left", "left", "left"],
    ];
    expect(cellText(/<td[^]*?<\/td>/.exec(line)![0])).toBe("1.1");
    expect(aligned(line)).toEqual(expected);
    expect(aligned(paid)).toEqual(expected);
  });

  it("fixes the Kode column, and no other, over a row whose shade is opaque", async () => {
    const rows = [
      ...blokBRows(),
      detailRow({ Uraian: "· Bus Contoh", Realisasi: 5 }),
      detailRow({ Uraian: "TOTAL", Realisasi: 5 }),
    ];
    const table = detailTable(markup(await blokTab("blok-b", { B: blokBSheet(rows) }), [12, 22]));

    const shades: Record<string, string> = {};
    for (const row of table.match(/<tr[^]*?<\/tr>/g)!) {
      const cells = row.match(/<t[dh] [^>]*>/g)!;
      expect(cells.map((cell) => cell.includes("sticky"))).toEqual(cells.map((_, at) => at === 0));
      expect(cells[0]).toContain("bg-inherit");
      // The scrolled cells would show through anything but a full mix of two opaque colours, and
      // through a row with no shade to mix.
      const tag = /^<tr[^>]*>/.exec(row)![0];
      expect(tag).toContain(
        " [--row:color-mix(in_oklch,var(--foreground)_var(--shade),var(--background))] bg-(--row) hover:bg-(--row) has-aria-expanded:bg-(--row)",
      );
      const level = /data-level="(\w+)"/.exec(tag)?.[1] ?? "header";
      shades[level] = / \[--shade:(\d+)%\]/.exec(tag)![1]!;
    }

    // Every level stands out from the plain rows.
    const plain = ["header", "moda", "expenditure"];
    expect(Object.keys(shades).sort()).toEqual(
      [...plain, "blok", "kelompok", "line", "luring", "total"].sort(),
    );
    for (const [level, shade] of Object.entries(shades)) {
      expect([level, shade === "0"]).toEqual([level, plain.includes(level)]);
    }
  });
});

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

describe("Blok B and D", () => {
  const admin = person("Staff", ["Administrator"]);

  it("shows Blok B's Klaster table as written above its closed Kelompoks", async () => {
    const html = await renderAs(admin, "blok-b");

    const klaster = html.slice(html.indexOf("data-klaster"), html.indexOf("</section>"));
    expect(klaster).toContain("A. REKAP PER KLASTER");
    for (const text of ["Wilayah Contoh Utara", "TOTAL", "41,7%", "105,6%", "Kelompok ⚠"]) {
      expect(klaster).toContain(text);
    }
    expect(klaster).toMatch(/data-negative="true"[^>]*>-Rp50\.000</);
    // Its counts are figures too.
    expect(klaster).toMatch(/<td[^>]*text-right[^>]*>1</);

    // Closed: a Kelompok's first line, not its Schools, and none of its rows.
    expect(outline(html)).toEqual([
      "blok: Pembelajaran Luring Contoh",
      "kelompok: Kelompok Contoh Satu",
      "kelompok: Kelompok Contoh Dua",
    ]);
  });

  it("opens a Kelompok to everything under it in sheet order, with no toggle inside", async () => {
    const rows = blokBRows();
    // After Luring 1 (14): a subtotal and an Expenditure of its own, then Luring 2 and the rest.
    rows.splice(
      14,
      0,
      detailRow({ Uraian: "   · Kereta Contoh", Realisasi: 60_000 }),
      detailRow({ Kode: "1.1.1", Uraian: "Tiket Luring Satu", Nilai: 60_000 }),
    );
    rows.push(detailRow({ Uraian: "TOTAL KESELURUHAN", Realisasi: 1_200_000 }));
    const tab = await blokTab("blok-b", { B: blokBSheet(rows) });

    const html = markup(tab, [12]);
    expect(outline(html)).toEqual([
      "blok: Pembelajaran Luring Contoh",
      "kelompok: Kelompok Contoh Satu\nSMA Contoh Satu, SMA Contoh Dua",
      "line: Transport Contoh",
      "luring: Luring 1 — Oktober 2026",
      "moda:    · Kereta Contoh",
      "expenditure: Tiket Luring Satu",
      "luring: Luring 2 — November 2026",
      "expenditure: Transport Luring 1 Contoh",
      "expenditure: Transport Luring 1 Lanjutan",
      "line: Konsumsi Contoh",
      "expenditure: Konsumsi Ketiga",
      "expenditure: Konsumsi Pertama",
      "expenditure: Konsumsi Bernomor Lain",
      "kelompok: Kelompok Contoh Dua",
      "total: TOTAL KESELURUHAN",
    ]);
    // The Kode of a line, a subtotal and each Expenditure, as the sheet has them.
    expect(
      detailRows(html)
        .slice(2, 9)
        .map(({ cells }) => cells[0]),
    ).toEqual(["1.1", "", "", "1.1.1", "", "1.1", "1.1.2"]);
    expect(detailRows(html).filter(({ toggle }) => toggle !== null)).toMatchObject([
      { level: "kelompok", toggle: "true" },
      { level: "kelompok", toggle: "false" },
    ]);
    expect(html).toMatch(/<td[^>]*whitespace-pre-wrap[^>]*> {3}· Kereta Contoh</);
    expect(html).toMatch(/<td[^>]*whitespace-pre-wrap[^>]*><button/);
    // The page adds no indentation of its own.
    expect(detailTable(html)).not.toMatch(/<t[dr] [^>]*\bpl-\d/);
    expect(outline(markup(tab)).at(-1)).toBe("total: TOTAL KESELURUHAN");
  });

  it("gives a Kelompok with nothing under it no toggle, and shows its Uraian in full", async () => {
    const rows = blokBRows();
    rows.push(
      detailRow({ Kode: "K9-G09", Uraian: "Kelompok Tanpa Line\nSMA Contoh Empat", Status: "OK" }),
    );

    const last = detailRows(markup(await blokTab("blok-b", { B: blokBSheet(rows) }))).at(-1)!;

    expect(last).toMatchObject({ level: "kelompok", toggle: null });
    expect(last.cells[1]).toBe("Kelompok Tanpa Line\nSMA Contoh Empat");
  });

  it("shows Blok D's event line as an outermost row, directly under the Blok", async () => {
    const tab = await blokTab("blok-d");

    expect(detailRows(markup(tab)).at(-1)).toMatchObject({ level: "line", toggle: "false" });
    expect(outline(markup(tab, [12]))).toEqual([
      "blok: Monitoring Contoh",
      "kelompok: Kelompok Contoh Satu",
      "kelompok: Kelompok Contoh Sembilan",
      "line: Pameran Contoh",
      "expenditure: Sewa Stan Contoh",
      "expenditure: Cetak Contoh",
    ]);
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

describe("opening and closing rows", () => {
  /** Press the control whose content includes `label`, and return the sheet rows it asks to be open. */
  function press(tab: BlokTab, open: number[], label: string): number[] {
    const onOpenChange = vi.fn<(open: ReadonlySet<number>) => void>();
    const control = [...elements(BlokTable({ tab, open: new Set(open), onOpenChange }))].find(
      ({ props }) =>
        typeof props.onClick === "function" &&
        renderToStaticMarkup(<>{props.children as ReactNode}</>).includes(label),
    );
    if (!control) throw new Error(`No control says ${label}`);
    (control.props.onClick as () => void)();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    return [...onOpenChange.mock.calls[0]![0]].sort((a, b) => a - b);
  }

  it("opens a closed row and closes an open one, leaving the others as they were", async () => {
    const tab = await blokTab("blok-b");

    expect(press(tab, [], "K1-G01")).toEqual([12]);
    expect(press(tab, [12], "K2-G02")).toEqual([12, 22]);
    expect(press(tab, [12, 22], "K1-G01")).toEqual([22]);
  });

  it("opens every row with Buka semua and closes them with Tutup semua", async () => {
    const tab = await blokTab("blok-d");

    expect(press(tab, [3], "Buka semua")).toEqual([3, 8, 12]);
    expect(press(tab, [3, 8, 12], "Tutup semua")).toEqual([]);
  });

  it("starts each Blok tab closed, whatever was open on the last one", async () => {
    vi.mocked(requirePerson).mockResolvedValue(person("Staff", ["Administrator"]));
    await storeSource();
    vi.mocked(fetchLpjWorkbook).mockResolvedValue(await WORKBOOK);
    // React keeps a component's state between two pages that render it at the same place and key.
    const keyOf = async (tab: BlokSlug) => {
      const page = await Page({ searchParams: Promise.resolve({ tab }) } as never);
      return [...elements(page)].find(({ type }) => type === BlokView)!.key;
    };

    expect(await keyOf("blok-b")).not.toBe(await keyOf("blok-d"));
  });

  it("shows neither on a tab with nothing to open", async () => {
    // The Blok row, and the three Budget Lines (10, 11, 15) with nothing under them.
    const rows = blokRows("C", "link");
    const empty = [...rows.slice(0, 5), rows[9]!, rows[10]!, rows[14]!];
    const tab = await blokTab("blok-c", { C: blokSheet("C", "link", empty) });

    expect(detailRows(markup(tab))).toHaveLength(4);

    expect(markup(tab)).not.toMatch(/Buka semua|Tutup semua/);
    expect(markup(await blokTab("blok-c"))).toMatch(/Buka semua[^]*Tutup semua/);
  });
});
