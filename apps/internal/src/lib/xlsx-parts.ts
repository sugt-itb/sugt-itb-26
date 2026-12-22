import { inflateRawSync } from "node:zlib";

/**
 * **The parts of an `.xlsx` that `read-excel-file` does not report** (#583, #600). It reads a sheet's
 * values, and nothing else: not which cells hold a formula (the Feedback Import's `formulaCells`),
 * nor a cell's hyperlink, an error value such as `#REF!`, merged cells, or whether a tab is hidden
 * (the LPJ workbook's reader). This module reads those from the file's own XML.
 *
 * An `.xlsx` is a zip, read here with `node:zlib` rather than by declaring a zip package: the central
 * directory names each part, and a part is stored (method 0) or deflated (method 8). Zip64 is not
 * read; each caller caps the file well below 4 GB. A sheet is found through `xl/workbook.xml` and its
 * relationships, the paths `read-excel-file` reads too.
 */

/** Each part of the zip by path, read on demand. Empty when `bytes` is no zip. */
export function zipParts(bytes: Uint8Array): Map<string, () => Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end-of-central-directory record is the last 22 bytes, before a comment of up to 64 KB.
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at--) {
    if (view.getUint32(at, true) === 0x06054b50) {
      end = at;
      break;
    }
  }
  const parts = new Map<string, () => Uint8Array>();
  if (end === -1) return parts;

  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  for (let entry = 0; entry < count && view.getUint32(at, true) === 0x02014b50; entry++) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    parts.set(name, () => {
      const start =
        local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + size);
      return method === 8 ? inflateRawSync(data) : data;
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return parts;
}

/** A part's text, or empty when the zip has no such part. */
export function partText(parts: Map<string, () => Uint8Array>, path: string): string {
  const part = parts.get(path)?.();
  return part ? new TextDecoder().decode(part) : "";
}

/** The attributes of one XML start tag, by name, namespace prefix dropped. */
function attributes(tag: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const [, name, double, single] of tag.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    found.set(name!.replace(/^.*:/, ""), double ?? single ?? "");
  }
  return found;
}

/** The five entities XML predefines, and numeric character references. */
function unescapeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) return String.fromCodePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(Number(lower.slice(1)));
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[lower] ?? whole;
  });
}

/** One `<Relationship>` of a `.rels` part: its id, its target, and whether that target is external. */
type Relationship = { id: string; target: string; external: boolean };

function relationships(xml: string): Relationship[] {
  return [...xml.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g)].map(([tag]) => {
    const attrs = attributes(tag);
    return {
      id: attrs.get("Id") ?? "",
      target: unescapeXml(attrs.get("Target") ?? ""),
      external: attrs.get("TargetMode") === "External",
    };
  });
}

/** One tab of a workbook, in the workbook's order: its name as written, its part, and its state. */
export type WorkbookSheet = { name: string; path: string; hidden: boolean };

/**
 * Every tab `xl/workbook.xml` lists, in order, followed through `xl/_rels/workbook.xml.rels` to its
 * part. `null` when the zip has no workbook part — the bytes are no `.xlsx`. A tab is hidden when its
 * `state` is `hidden` or `veryHidden`.
 */
export function workbookSheets(parts: Map<string, () => Uint8Array>): WorkbookSheet[] | null {
  const workbook = partText(parts, "xl/workbook.xml");
  if (workbook === "") return null;
  const targets = new Map(
    relationships(partText(parts, "xl/_rels/workbook.xml.rels")).map((r) => [r.id, r.target]),
  );
  const sheets: WorkbookSheet[] = [];
  for (const [tag] of workbook.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)) {
    const attrs = attributes(tag);
    const target = targets.get(attrs.get("id") ?? "");
    if (target === undefined) continue;
    const state = attrs.get("state") ?? "visible";
    sheets.push({
      name: unescapeXml(attrs.get("name") ?? ""),
      path: target.startsWith("/") ? target.slice(1) : `xl/${target}`,
      hidden: state === "hidden" || state === "veryHidden",
    });
  }
  return sheets;
}

/** A cell's position: its row as Excel numbers it, from 1, and its column, zero-based. */
type CellPosition = { row: number; column: number };

/** `B12` → row 12, column 1. `null` for anything else. */
function cellPosition(reference: string): CellPosition | null {
  const match = /^\$?([A-Z]+)\$?(\d+)$/.exec(reference);
  if (!match) return null;
  const column = [...match[1]!].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);
  return { row: Number(match[2]), column: column - 1 };
}

/** The key the maps below use for a cell: `row:column`, with the column zero-based. */
export const cellKey = (row: number, column: number) => `${row}:${column}`;

/** Every `<c>` element in a sheet part: its position, its start tag and its content. */
function* cellsIn(xml: string): Generator<{ at: CellPosition; tag: string; content: string }> {
  for (const [, tag, content] of xml.matchAll(
    /<((?:\w+:)?c\b[^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g,
  )) {
    const at = cellPosition(attributes(tag!).get("r") ?? "");
    if (at) yield { at, tag: tag!, content: content ?? "" };
  }
}

/** Every cell in the sheet whose content has an `<f>`, by row, each row's columns zero-based. */
export function formulasIn(xml: string): Map<number, Set<number>> {
  const cells = new Map<number, Set<number>>();
  for (const { at, content } of cellsIn(xml)) {
    if (!/<(?:\w+:)?f[\s>/]/.test(content)) continue;
    cells.set(at.row, (cells.get(at.row) ?? new Set()).add(at.column));
  }
  return cells;
}

/**
 * Every cell holding an error value (`t="e"`), by {@link cellKey}, with the value as Excel wrote it —
 * `#REF!`, `#DIV/0!`. `read-excel-file` reads such a cell as empty.
 */
export function errorCellsIn(xml: string): Map<string, string> {
  const errors = new Map<string, string>();
  for (const { at, tag, content } of cellsIn(xml)) {
    if (attributes(tag).get("t") !== "e") continue;
    const value = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(content)?.[1];
    if (value) errors.set(cellKey(at.row, at.column), unescapeXml(value));
  }
  return errors;
}

/** The most cells one range may cover; a whole-column hyperlink would otherwise be millions. */
const MAX_RANGE_CELLS = 10_000;

/** Each cell of `A1:B3`, or of `C5` alone. Empty for anything else, or for a range too large. */
function cellsOfRange(range: string): CellPosition[] {
  const [first, last = first] = range.split(":");
  const from = cellPosition(first ?? "");
  const to = cellPosition(last ?? "");
  if (!from || !to) return [];
  const area = (Math.abs(from.row - to.row) + 1) * (Math.abs(from.column - to.column) + 1);
  if (area > MAX_RANGE_CELLS) return [];
  const cells: CellPosition[] = [];
  for (let row = Math.min(from.row, to.row); row <= Math.max(from.row, to.row); row++) {
    for (
      let column = Math.min(from.column, to.column);
      column <= Math.max(from.column, to.column);
      column++
    ) {
      cells.push({ row, column });
    }
  }
  return cells;
}

/**
 * Cells of one column merged over several rows: the column, zero-based, and each row it covers as Excel
 * numbers it, from the top. The value is on the first row only.
 */
export type VerticalMerge = { column: number; rows: number[] };

/**
 * Every vertical merge in the sheet, up to {@link MAX_RANGE_CELLS} rows long. A `<mergeCell>` spanning
 * columns, over any rows, is not one.
 */
export function verticalMergesIn(xml: string): VerticalMerge[] {
  return [...xml.matchAll(/<(?:\w+:)?mergeCell\b[^>]*>/g)].flatMap(([tag]) => {
    const cells = cellsOfRange(attributes(tag).get("ref") ?? "");
    const column = cells[0]?.column;
    return column !== undefined && cells.length > 1 && cells.every((cell) => cell.column === column)
      ? [{ column, rows: cells.map((cell) => cell.row) }]
      : [];
  });
}

/**
 * Every cell hyperlink in the sheet at `sheetPath`, by {@link cellKey}: each
 * `<hyperlink ref=… r:id=…>` followed to its external target in the sheet's own relationships part
 * (`xl/worksheets/_rels/sheetN.xml.rels`). A link into the workbook itself (`location=`, no `r:id`)
 * is not one; a link over a range applies to each cell in it.
 */
export function sheetHyperlinks(
  parts: Map<string, () => Uint8Array>,
  sheetPath: string,
  sheetXml: string,
): Map<string, string> {
  const slash = sheetPath.lastIndexOf("/");
  const relsPath = `${sheetPath.slice(0, slash)}/_rels/${sheetPath.slice(slash + 1)}.rels`;
  const targets = new Map(
    relationships(partText(parts, relsPath))
      .filter((r) => r.external)
      .map((r) => [r.id, r.target]),
  );
  const links = new Map<string, string>();
  for (const [tag] of sheetXml.matchAll(/<(?:\w+:)?hyperlink\b[^>]*>/g)) {
    const attrs = attributes(tag);
    const target = targets.get(attrs.get("id") ?? "");
    if (target === undefined) continue;
    for (const { row, column } of cellsOfRange(attrs.get("ref") ?? "")) {
      links.set(cellKey(row, column), target);
    }
  }
  return links;
}
