import { inflateRawSync } from "node:zlib";

/**
 * **Which cells of an `.xlsx` file's first sheet hold a formula** (#583). `read-excel-file` reads a
 * formula cell as the value Excel cached for it — or as empty, when nothing cached one — and says
 * nothing about the formula, so a `Rata-rata` row of `=AVERAGE(...)` would pass as a Participant
 * whenever its averages came out whole. The template takes typed values only, so this finds the
 * formulas itself.
 *
 * An `.xlsx` is a zip, read here with `node:zlib` rather than by declaring a zip package: the
 * central directory names each part, and a part is stored (method 0) or deflated (method 8). The
 * first sheet is the first `<sheet>` in `xl/workbook.xml`, followed through its relationship, the
 * paths `read-excel-file` reads too. Zip64 is not read; the caller caps the file at 1 MB.
 *
 * Returns the formula cells by row as Excel numbers it, each row's columns zero-based, matching the
 * arrays `readSheet` returns. Checked against files from Excel, LibreOffice and `write-excel-file`:
 * shared formulas, namespace prefixes and either quote around an attribute. A file it cannot read
 * gives no cells rather than an error; `readSheet` is what refuses a file that is not an `.xlsx`.
 */
export function formulaCells(bytes: Uint8Array): Map<number, Set<number>> {
  try {
    const parts = zipParts(bytes);
    const sheet = firstSheetPath(parts);
    const xml = sheet ? parts.get(sheet)?.() : undefined;
    return xml ? formulasIn(new TextDecoder().decode(xml)) : new Map();
  } catch {
    return new Map();
  }
}

/** Each part of the zip by path, read on demand. */
function zipParts(bytes: Uint8Array): Map<string, () => Uint8Array> {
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

/** The attributes of one XML start tag, by name, namespace prefix dropped. */
function attributes(tag: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const [, name, double, single] of tag.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    found.set(name!.replace(/^.*:/, ""), double ?? single ?? "");
  }
  return found;
}

/** The path of the workbook's first sheet, through `xl/_rels/workbook.xml.rels`. */
function firstSheetPath(parts: Map<string, () => Uint8Array>): string | null {
  const read = (path: string) => {
    const part = parts.get(path)?.();
    return part ? new TextDecoder().decode(part) : "";
  };
  const firstSheet = /<(?:\w+:)?sheet\b[^>]*>/.exec(read("xl/workbook.xml"))?.[0];
  const id = firstSheet ? attributes(firstSheet).get("id") : undefined;
  if (!id) return null;
  for (const [relationship] of read("xl/_rels/workbook.xml.rels").matchAll(
    /<(?:\w+:)?Relationship\b[^>]*>/g,
  )) {
    const attrs = attributes(relationship);
    if (attrs.get("Id") !== id) continue;
    const target = attrs.get("Target") ?? "";
    return target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  }
  return null;
}

/** Every `<c>` in the sheet whose content has an `<f>`, by its `r` reference. */
function formulasIn(xml: string): Map<number, Set<number>> {
  const cells = new Map<number, Set<number>>();
  for (const [, tag, content] of xml.matchAll(
    /<((?:\w+:)?c\b[^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g,
  )) {
    if (!content || !/<(?:\w+:)?f[\s>/]/.test(content)) continue;
    const reference = /^([A-Z]+)(\d+)$/.exec(attributes(tag!).get("r") ?? "");
    if (!reference) continue;
    const column = [...reference[1]!].reduce(
      (sum, letter) => sum * 26 + letter.charCodeAt(0) - 64,
      0,
    );
    const row = Number(reference[2]);
    cells.set(row, (cells.get(row) ?? new Set()).add(column - 1));
  }
  return cells;
}
