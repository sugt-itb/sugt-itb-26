import type { RekapTab } from "-/lib/keuangan/rekap";
import { KEUANGAN_SHEET_ERROR, type SheetCell, type TabResult } from "-/lib/keuangan/sheet";
import { keuanganSourceFromUrl } from "-/lib/keuangan/source";
import {
  fetchLpjWorkbook,
  type LpjWorkbookResult,
  MAX_WORKBOOK_BYTES,
  readLpjWorkbook,
} from "-/lib/keuangan/workbook";
import { afterEach, describe, expect, it, vi } from "vitest";

import { lpjWorkbook, REKAP_HEADER, rekapRows, rekapSheet } from "./support/lpj";
import { type XlsxCell, xlsx, xlsxParts, zip } from "./support/xlsx";

/**
 * **The LPJ workbook reader** (#600, ADR-0066): one `.xlsx` export of a link-shared copy of Finance's
 * workbook, its tabs found by name, each read on its own. Pure functions against `.xlsx` files built
 * in the test, and `fetch` stubbed for the network. Made-up data only: the repo is public.
 */

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The read's workbook, failing the test when the read failed as a whole. */
function workbookOf(result: LpjWorkbookResult) {
  if (!result.ok) throw new Error(`The workbook failed: ${result.detail}`);
  return result.workbook;
}

/** The Rekap tab, failing the test when it did not read. */
function rekapOf(result: LpjWorkbookResult): RekapTab {
  const rekap: TabResult<RekapTab> = workbookOf(result).rekap;
  if (!rekap.ok) throw new Error(`Rekap failed: ${rekap.detail}`);
  return rekap.tab;
}

const text = (value: string, link: string | null = null): SheetCell => ({
  kind: "text",
  text: value,
  link,
});
const number = (value: number): SheetCell => ({ kind: "number", value, link: null });

describe("the source address", () => {
  it.each([
    [
      "with a gid in the fragment",
      "https://docs.google.com/spreadsheets/d/made-up_id-1/edit#gid=42",
    ],
    ["with a gid in the query", "https://docs.google.com/spreadsheets/d/made-up_id-1/edit?gid=42"],
    ["with no gid", "https://docs.google.com/spreadsheets/d/made-up_id-1/edit"],
    ["with no path after the id", "  https://docs.google.com/spreadsheets/d/made-up_id-1\n"],
  ])("takes the workbook's id from an address %s, ignoring any gid", (_, text) => {
    expect(keuanganSourceFromUrl(text)).toEqual({ ok: true, sheetId: "made-up_id-1" });
  });

  it.each([
    ["another host", "https://example.com/spreadsheets/d/made-up/edit"],
    ["plain http", "http://docs.google.com/spreadsheets/d/made-up/edit"],
    ["a publish-to-the-web link", "https://docs.google.com/spreadsheets/d/e/2PACX-made-up/pubhtml"],
    ["text that is no address", "Rekap"],
    ["an overlong address", `https://docs.google.com/spreadsheets/d/${"x".repeat(2100)}`],
  ])("refuses %s", (_, text) => {
    expect(keuanganSourceFromUrl(text)).toEqual({ ok: false, detail: expect.stringMatching(/\S/) });
  });
});

describe("fetching the workbook", () => {
  /** Stub `fetch` to answer with `response`, and record what was asked for. */
  function stubFetch(response: () => Response | Promise<Response>) {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => response());
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }

  const xlsxResponse = (body: BodyInit, headers: Record<string, string> = {}) =>
    new Response(body, { status: 200, headers: { "content-type": XLSX_TYPE, ...headers } });

  it("asks for the whole workbook as .xlsx, from the id alone, fresh and with a timeout", async () => {
    const fetch = stubFetch(() => xlsxResponse(lpjWorkbook()));
    const timeout = vi.spyOn(AbortSignal, "timeout");

    const result = await fetchLpjWorkbook({ sheetId: "made-up-id" });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [input, init] = fetch.mock.calls[0]!;
    expect(String(input)).toBe(
      "https://docs.google.com/spreadsheets/d/made-up-id/export?format=xlsx",
    );
    expect(timeout).toHaveBeenCalledWith(15_000);
    expect(init).toMatchObject({ cache: "no-store", signal: timeout.mock.results[0]!.value });
    expect(rekapOf(result).tables).toHaveLength(2);
    timeout.mockRestore();
  });

  it.each([
    [
      "a timeout",
      () => {
        throw new DOMException("timed out", "TimeoutError");
      },
      "Spreadsheet tidak menjawab dalam 15 detik.",
    ],
    [
      "a network error",
      () => {
        throw new TypeError("fetch failed");
      },
      "Spreadsheet tidak dapat dihubungi.",
    ],
    [
      "a non-2xx",
      () => new Response("Not found", { status: 404 }),
      "Spreadsheet menjawab dengan status 404.",
    ],
    [
      "an HTML sign-in page",
      () =>
        new Response("<!doctype html><title>Sign in</title>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      expect.stringContaining("Siapa saja yang memiliki link"),
    ],
    [
      "a body that is no .xlsx",
      () => xlsxResponse("Blok,Uraian\nA,Contoh"),
      expect.stringContaining("Siapa saja yang memiliki link"),
    ],
    [
      "a declared size over the cap",
      () => xlsxResponse(lpjWorkbook(), { "content-length": String(MAX_WORKBOOK_BYTES + 1) }),
      "Berkas dari spreadsheet lebih dari 20 MB.",
    ],
  ])("fails the whole read on %s", async (_, response, detail) => {
    stubFetch(response);

    await expect(fetchLpjWorkbook({ sheetId: "made-up-id" })).resolves.toEqual({
      ok: false,
      error: KEUANGAN_SHEET_ERROR,
      detail,
    });
  });

  it("stops reading a body that passes the cap with no size declared", async () => {
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent++;
        controller.enqueue(chunk);
      },
    });
    stubFetch(() => xlsxResponse(body));

    await expect(fetchLpjWorkbook({ sheetId: "made-up-id" })).resolves.toMatchObject({
      ok: false,
      detail: "Berkas dari spreadsheet lebih dari 20 MB.",
    });
    // It read one chunk past the cap and no further.
    expect(sent).toBeLessThanOrEqual(MAX_WORKBOOK_BYTES / chunk.length + 2);
  });
});

describe("opening the workbook", () => {
  it("fails the whole read when the bytes are no workbook", async () => {
    const noWorkbook = zip(new Map([["readme.txt", "bukan workbook"]]));

    for (const bytes of [noWorkbook, new TextEncoder().encode("PK\x03\x04 not really a zip")]) {
      await expect(readLpjWorkbook(bytes)).resolves.toEqual({
        ok: false,
        error: KEUANGAN_SHEET_ERROR,
        detail: "Berkas dari spreadsheet bukan workbook .xlsx yang dapat dibuka.",
      });
    }
  });

  it("finds the Rekap tab by its name, trimmed, wherever it sits", async () => {
    const bytes = xlsx([
      { name: "Kode dan Bukti", rows: [["Kode"]] },
      { name: " Rekap Blok A-B-E ", rows: rekapRows() },
    ]);

    expect(rekapOf(await readLpjWorkbook(bytes)).tables[0].title).toEqual([
      text("Rekap Anggaran Contoh"),
    ]);
  });

  it("fails only the Rekap tab when it is missing, and the read itself still succeeds", async () => {
    const result = await readLpjWorkbook(lpjWorkbook(null));

    expect(workbookOf(result).rekap).toEqual({
      ok: false,
      error: KEUANGAN_SHEET_ERROR,
      detail: 'Tab "Rekap Blok A-B-E" tidak ditemukan.',
    });
  });

  it("never reads a hidden tab, even one with the Rekap tab's name", async () => {
    const result = await readLpjWorkbook(
      xlsx([
        { ...rekapSheet(), hidden: true },
        { name: "Blok A", rows: [["Blok A"]] },
      ]),
    );

    expect(workbookOf(result).rekap).toMatchObject({
      ok: false,
      detail: 'Tab "Rekap Blok A-B-E" tersembunyi.',
    });
  });

  it("resolves each cell's hyperlink to that cell, and drops a link that is not http(s)", async () => {
    const rows = rekapRows();
    rows[5]![1] = {
      text: "Persiapan Contoh",
      link: "https://drive.google.com/file/d/made-up-a/view",
    };
    rows[7]![6] = { text: "Bukti Contoh", link: "javascript:alert(1)" };
    rows[14]![6] = { text: "Dana Contoh", link: "https://drive.google.com/file/d/made-up-b/view" };

    const [first, second] = rekapOf(await readLpjWorkbook(lpjWorkbook(rekapSheet(rows)))).tables;

    expect(first.rows[0]!.cells.Uraian).toEqual(
      text("Persiapan Contoh", "https://drive.google.com/file/d/made-up-a/view"),
    );
    expect(first.rows[0]!.cells.Sumber).toEqual(text("Dana Contoh"));
    expect(first.rows[2]!.cells.Sumber).toEqual(text("Bukti Contoh"));
    expect(second.rows[0]!.cells.Sumber).toEqual(
      text("Dana Contoh", "https://drive.google.com/file/d/made-up-b/view"),
    );
    expect(second.rows[0]!.cells.Uraian).toEqual(text("Milestone Contoh"));
  });

  it("follows a hyperlink's relationship by its id, whatever order the parts list them in", async () => {
    const parts = xlsxParts([
      rekapSheet(
        rekapRows().map((row, index) =>
          index === 5
            ? [
                "A",
                { text: "Satu", link: "https://example.com/satu" },
                1,
                1,
                0,
                0,
                { text: "Dua", link: "https://example.com/dua" },
              ]
            : row,
        ),
      ),
    ]);
    const rels = parts.get("xl/worksheets/_rels/sheet1.xml.rels")!;
    const [head, ...relationships] = rels.split("<Relationship ");
    parts.set(
      "xl/worksheets/_rels/sheet1.xml.rels",
      [head, ...relationships.reverse().map((r) => r.replace("</Relationships>", ""))].join(
        "<Relationship ",
      ) + "</Relationships>",
    );

    const [first] = rekapOf(await readLpjWorkbook(zip(parts))).tables;

    expect(first.rows[0]!.cells.Uraian).toEqual(text("Satu", "https://example.com/satu"));
    expect(first.rows[0]!.cells.Sumber).toEqual(text("Dua", "https://example.com/dua"));
  });
});

describe("the Rekap tab", () => {
  it("reads the title, the as-of line and both tables in sheet order, every row as written", async () => {
    const rekap = rekapOf(await readLpjWorkbook(lpjWorkbook()));

    expect(rekap.asOf).toEqual([
      text("Realisasi"),
      { kind: "date", day: "2026-11-18", link: null },
    ]);

    const [first, second] = rekap.tables;
    expect(first.title).toEqual([text("Rekap Anggaran Contoh")]);
    expect(first.rows.map((row) => row.sheetRow)).toEqual([6, 7, 8, 9, 10, 11]);
    expect(first.rows.map((row) => row.cells.Blok)).toEqual([
      text("A"),
      text("B"),
      text("B · K1"),
      text("E"),
      text("TOTAL"),
      null,
    ]);
    expect(first.rows[0]!.cells).toEqual({
      Blok: text("A"),
      Uraian: text("Persiapan Contoh"),
      "Pagu RAB": number(1_000_000),
      Realisasi: number(250_000),
      Sisa: number(750_000),
      Serapan: number(0.25),
      Sumber: text("Dana Contoh"),
    });

    expect(second.title).toEqual([text("Milestones 100%")]);
    expect(second.rows.map((row) => row.sheetRow)).toEqual([15]);
    expect(second.rows[0]!.cells.Uraian).toEqual(text("Milestone Contoh"));
  });

  it("keeps blank cells blank and text in a money cell as that text", async () => {
    const [first] = rekapOf(await readLpjWorkbook(lpjWorkbook())).tables;

    const klaster = first.rows[2]!.cells;
    expect([klaster.Sisa, klaster.Serapan, klaster.Sumber]).toEqual([null, null, null]);
    // An error value and a formula written as text, both in money columns.
    expect(first.rows[3]!.cells.Realisasi).toEqual(text("#REF!"));
    expect(first.rows[3]!.cells.Sisa).toEqual(text("=C9-D9"));
    // Nothing is summed or checked: the TOTAL row is whatever the sheet says.
    expect(first.rows[4]!.cells["Pagu RAB"]).toEqual(number(3_300_000));
  });

  it("reads a formula cell as the value the sheet cached for it", async () => {
    const rows = rekapRows();
    rows[5]![4] = { formula: "C6-D6", cached: 750_000 };

    const [first] = rekapOf(await readLpjWorkbook(lpjWorkbook(rekapSheet(rows)))).tables;

    expect(first.rows[0]!.cells.Sisa).toEqual(number(750_000));
  });

  it("keeps text exactly as written, and a cell of only spaces blank", async () => {
    const rows = rekapRows();
    rows[5]![1] = "  Persiapan Contoh\nbaris kedua ";
    rows[5]![6] = "   ";

    const [first] = rekapOf(await readLpjWorkbook(lpjWorkbook(rekapSheet(rows)))).tables;

    expect(first.rows[0]!.cells.Uraian).toEqual(text("  Persiapan Contoh\nbaris kedua "));
    expect(first.rows[0]!.cells.Sumber).toBeNull();
  });

  it("finds the headers wherever the lines above them end", async () => {
    const rows = rekapRows();
    rows.splice(1, 0, ["Catatan kedua."], ["Catatan ketiga."], null);

    const rekap = rekapOf(await readLpjWorkbook(lpjWorkbook(rekapSheet(rows))));

    expect(rekap.tables[0].rows[0]!.sheetRow).toBe(9);
    expect(rekap.asOf?.[0]).toEqual(text("Realisasi"));
  });

  it("reads columns by header, in whatever order the sheet puts them", async () => {
    const swap = (row: XlsxCell[] | null) =>
      row && row.length > 2 ? [row[1]!, row[0]!, ...row.slice(2)] : row;

    const [first] = rekapOf(
      await readLpjWorkbook(lpjWorkbook(rekapSheet(rekapRows().map(swap)))),
    ).tables;

    expect(first.rows[0]!.cells.Blok).toEqual(text("A"));
    expect(first.rows[0]!.cells.Uraian).toEqual(text("Persiapan Contoh"));
  });

  /** The Rekap tab's result for these rows. */
  async function rekapResult(rows: (XlsxCell[] | null)[]) {
    return workbookOf(await readLpjWorkbook(lpjWorkbook(rekapSheet(rows)))).rekap;
  }

  it.each([
    [
      "a column missing from a header",
      (rows: (XlsxCell[] | null)[]) => {
        rows[4] = REKAP_HEADER.map((cell) => (cell === "Serapan" ? "Persen" : cell));
      },
      'Baris 5: kolom "Serapan" tidak ada di kepala tabel.',
    ],
    [
      "a column written twice in a header",
      (rows: (XlsxCell[] | null)[]) => {
        rows[13] = [...REKAP_HEADER, "Sisa"];
      },
      'Baris 14: kolom "Sisa" muncul lebih dari sekali di kepala tabel.',
    ],
    [
      "the second table's header missing",
      (rows: (XlsxCell[] | null)[]) => {
        rows[13] = null;
      },
      expect.stringContaining("tabel kedua (Milestones) tidak ditemukan"),
    ],
    [
      "no header at all",
      (rows: (XlsxCell[] | null)[]) => {
        rows[4] = null;
        rows[13] = null;
      },
      expect.stringMatching(/^Tidak ada kepala tabel/),
    ],
    [
      "a third header",
      (rows: (XlsxCell[] | null)[]) => {
        rows.push(["Tabel Lain"], REKAP_HEADER);
      },
      expect.stringContaining("di baris 5, 14, 17; seharusnya dua"),
    ],
    [
      "the second table with no title above its header",
      (rows: (XlsxCell[] | null)[]) => {
        rows[12] = null;
      },
      expect.stringContaining("Baris 14: tabel kedua tidak berjudul"),
    ],
  ])("fails the tab on %s, showing none of it", async (_, change, detail) => {
    const rows = rekapRows();
    change(rows);

    await expect(rekapResult(rows)).resolves.toEqual({
      ok: false,
      error: KEUANGAN_SHEET_ERROR,
      detail,
    });
  });
});
