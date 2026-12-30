import {
  cellKey,
  errorCellsIn,
  partText,
  sheetHyperlinks,
  verticalMergesIn,
  workbookSheets,
  zipParts,
} from "-/lib/xlsx-parts";
import { type CellValue, readSheet } from "read-excel-file/node";

import { type BlokTab, readBlok, readBlokB, readBlokD } from "./blok";
import { type RekapTab, readRekap } from "./rekap";
import {
  fail,
  KEUANGAN_SHEET_ERROR,
  type SheetCell,
  type SheetGrid,
  type TabFailure,
  type TabResult,
  TabError,
} from "./sheet";
import type { KeuanganSource } from "./source";
import { type BlokSlug, LPJ_TABS, lpjTab, type LpjTabSlug } from "./tabs";

/**
 * **The `/keuangan` reader: Finance's LPJ workbook, read as one `.xlsx` export** (#600, ADR-0066).
 * Finance keeps working in their Google Sheet; `/keuangan` reads a link-shared **copy** of it on every
 * request, and nothing from it is stored. It is the route ADR-0033 took for `/kalender`, before
 * ADR-0068 replaced it there: a plain `fetch`, no credentials, no Google API. It differs in reading the
 * whole workbook at once, as `.xlsx`, parsed with `read-excel-file` (ADR-0065's dependency). What
 * that package does not report, this reads from the file's XML itself (`-/lib/xlsx-parts`): a cell's
 * hyperlink (the evidence links to Drive files), an error value such as `#REF!`, which cells are
 * merged, and whether a tab is hidden. A formula cell is its cached value.
 *
 * **Tabs are read by exact name**, trimmed, from `LPJ_TABS` (`./tabs.ts`). A hidden tab is never
 * read, nor are `Pagu RAB`, `Kode dan Bukti` or anything else the list does not name.
 *
 * **Each tab fails on its own.** A tab that is missing, or whose layout has drifted, is a
 * `TabFailure` while the others still read. Failing to fetch or open the workbook fails the whole
 * read. Either failure carries the generic `error` `/keuangan` shows and a specific Indonesian
 * `detail` for `/pengaturan`; nothing is ever partly read.
 */

/** Every tab of `LPJ_TABS`, by slug. */
export type LpjWorkbook = { rekap: TabResult<RekapTab> } & Record<BlokSlug, TabResult<BlokTab>>;

type Reader<T> = (grid: SheetGrid) => { tab: T; rowCount: number };

/** Each tab's reader, typed by what {@link LpjWorkbook} holds for it: Blok B's and D's add Kelompoks. */
const READERS: { rekap: Reader<RekapTab> } & Record<BlokSlug, Reader<BlokTab>> = {
  rekap: readRekap,
  "blok-a": readBlok,
  "blok-b": readBlokB,
  "blok-c": readBlok,
  "blok-d": readBlokD,
  "blok-e": readBlok,
  "blok-f": readBlok,
};

/** The read: each tab's own result, or a failure to fetch or open the workbook at all. */
export type LpjWorkbookResult = { ok: true; workbook: LpjWorkbook } | TabFailure;

/**
 * Every tab {@link LpjWorkbook} holds, with its sheet name: what `/pengaturan` checks before it stores
 * a source, and lists in its confirmation.
 */
export function readTabs(workbook: LpjWorkbook): { sheet: string; result: TabResult<unknown> }[] {
  return (Object.keys(workbook) as (keyof LpjWorkbook)[]).map((slug) => ({
    sheet: lpjTab(slug).sheet,
    result: workbook[slug],
  }));
}

const failure = (detail: string): TabFailure => ({
  ok: false,
  error: KEUANGAN_SHEET_ERROR,
  detail,
});

/** Only these become a link; anything else a hyperlink points at is dropped. */
const LINK_PROTOCOLS = new Set(["http:", "https:"]);

function linkTarget(target: string | undefined): string | null {
  if (target === undefined) return null;
  try {
    return LINK_PROTOCOLS.has(new URL(target).protocol) ? target : null;
  } catch {
    return null;
  }
}

/**
 * `read-excel-file`'s value as a {@link SheetCell}. Text is kept as written, untrimmed; text that is
 * only whitespace is an empty cell.
 */
function cellOf(value: CellValue | null, link: string | null): SheetCell | null {
  if (value === null) return null;
  if (value instanceof Date) return { kind: "date", day: value.toISOString().slice(0, 10), link };
  if (typeof value === "number") return { kind: "number", value, link };
  if (typeof value === "boolean") return { kind: "text", text: value ? "TRUE" : "FALSE", link };
  return value.trim() === "" ? null : { kind: "text", text: value, link };
}

/** The zip's parts and the workbook's tabs, or `null` when the bytes are no `.xlsx`. */
function openWorkbook(bytes: Uint8Array) {
  try {
    const parts = zipParts(bytes);
    const sheets = workbookSheets(parts);
    return sheets ? { parts, sheets } : null;
  } catch {
    return null;
  }
}

/**
 * Read the workbook's bytes: open it, then read each tab the app reads. Pure apart from the parse, so
 * every rule is testable without a network.
 */
export async function readLpjWorkbook(bytes: Uint8Array): Promise<LpjWorkbookResult> {
  const opened = openWorkbook(bytes);
  if (!opened) return failure("Berkas dari spreadsheet bukan workbook .xlsx yang dapat dibuka.");
  const { parts, sheets } = opened;

  /**
   * The named tab's grid, with hyperlinks and error values laid over `read-excel-file`'s values, and
   * its vertical merges beside them.
   */
  async function gridOf(slug: LpjTabSlug): Promise<SheetGrid> {
    const name = lpjTab(slug).sheet;
    const named = sheets.filter((sheet) => sheet.name.trim() === name);
    const visible = named.filter((sheet) => !sheet.hidden);
    if (named.length === 0) fail(`Tab "${name}" tidak ditemukan.`);
    if (visible.length === 0) fail(`Tab "${name}" tersembunyi.`);
    if (visible.length > 1) fail(`Ada ${visible.length} tab bernama "${name}".`);
    const sheet = visible[0]!;

    let values: (CellValue | null)[][];
    try {
      values = await readSheet(bytes, sheet.name, { trim: false });
    } catch {
      return fail(`Tab "${name}" tidak dapat dibaca.`);
    }
    const xml = partText(parts, sheet.path);
    const links = sheetHyperlinks(parts, sheet.path, xml);
    const rows = values.map((row, index) =>
      row.map((value, column) => cellOf(value, linkTarget(links.get(cellKey(index + 1, column))))),
    );
    for (const [key, text] of errorCellsIn(xml)) {
      const [row, column] = key.split(":").map(Number) as [number, number];
      while (rows.length < row) rows.push([]);
      const cells = rows[row - 1]!;
      while (cells.length <= column) cells.push(null);
      cells[column] = { kind: "text", text, link: linkTarget(links.get(key)) };
    }
    return { rows, merges: verticalMergesIn(xml) };
  }

  /** The tab read by its reader, or its failure; typed per slug by {@link LpjWorkbook}. */
  async function tab(slug: LpjTabSlug): Promise<TabResult<unknown>> {
    const read: Reader<unknown> = READERS[slug];
    try {
      return { ok: true as const, ...read(await gridOf(slug)) };
    } catch (error) {
      if (error instanceof TabError) return failure(error.message);
      throw error;
    }
  }

  const read = await Promise.all(
    LPJ_TABS.map(async ({ slug }) => [slug, await tab(slug)] as const),
  );
  return { ok: true, workbook: Object.fromEntries(read) as LpjWorkbook };
}

/** How long the sheet has to answer before the read fails rather than holding the page open. */
const FETCH_TIMEOUT_MS = 15_000;

/** The largest export read. Finance's workbook is a fraction of this. */
export const MAX_WORKBOOK_BYTES = 20 * 1024 * 1024;

/** A zip's first four bytes: `PK\x03\x04`. */
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];

const NOT_XLSX = `Spreadsheet tidak mengirim berkas .xlsx — pastikan salinannya dibagikan ke "Siapa saja yang memiliki link".`;
const TOO_LARGE = `Berkas dari spreadsheet lebih dari ${MAX_WORKBOOK_BYTES / 1024 / 1024} MB.`;

/** The body, or `null` once it passes {@link MAX_WORKBOOK_BYTES} — read no further than that. */
async function cappedBody(response: Response): Promise<Uint8Array | null> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_WORKBOOK_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

/**
 * Fetch and read the LPJ workbook. The URL is built **only** from the source's id — pasted text is
 * never fetched — and `cache: "no-store"` reads the live copy on every request. A
 * network error, a timeout, a non-2xx, an HTML answer (the sign-in page a copy that is not link-shared
 * serves), a body that is no zip, or one over {@link MAX_WORKBOOK_BYTES} fails the read.
 */
export async function fetchLpjWorkbook(source: KeuanganSource): Promise<LpjWorkbookResult> {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(source.sheetId)}/export?format=xlsx`;

  let bytes: Uint8Array | null;
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return failure(`Spreadsheet menjawab dengan status ${response.status}.`);
    }
    if ((response.headers.get("content-type") ?? "").toLowerCase().includes("html")) {
      await response.body?.cancel();
      return failure(NOT_XLSX);
    }
    if (Number(response.headers.get("content-length") ?? 0) > MAX_WORKBOOK_BYTES) {
      await response.body?.cancel();
      return failure(TOO_LARGE);
    }
    bytes = await cappedBody(response);
  } catch (error) {
    return failure(
      error instanceof DOMException && error.name === "TimeoutError"
        ? `Spreadsheet tidak menjawab dalam ${FETCH_TIMEOUT_MS / 1000} detik.`
        : "Spreadsheet tidak dapat dihubungi.",
    );
  }

  if (bytes === null) return failure(TOO_LARGE);
  if (!ZIP_SIGNATURE.every((byte, index) => bytes[index] === byte)) return failure(NOT_XLSX);
  return readLpjWorkbook(bytes);
}
