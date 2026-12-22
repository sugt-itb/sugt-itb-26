import { crc32, deflateRawSync } from "node:zlib";

/**
 * **A hand-made `.xlsx` for tests** (#600). `write-excel-file` writes values and styles but no cell
 * hyperlinks, hidden sheets, error cells or merges given by range, and the LPJ workbook reader reads
 * all four, so this writes the few XML parts itself: one sheet part per tab, its relationships when it
 * holds a link, a styles part with the two number formats the reader cares about (a date, a percentage), and the workbook
 * that names the tabs in order. Made-up data only: the repo is public.
 */

/** One cell as a test writes it. `null` leaves the cell out of the sheet entirely. */
export type XlsxCell =
  | string
  | number
  | null
  | { date: string }
  | { percent: number }
  | { error: string }
  | { formula: string; cached: number }
  | { text: string; link: string };

export type XlsxSheet = {
  name: string;
  hidden?: boolean;
  /** Rows from row 1. A `null` row, or a row of `null`s, writes no `<row>` at all. */
  rows: (XlsxCell[] | null)[];
  /** Merged ranges, `J7:J9`. As in a real file, only a range's first cell should hold a value. */
  merges?: string[];
};

const escapeXml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** `A`, `B`, … `Z`, `AA` — a zero-based column as Excel letters it. */
function columnLetters(column: number): string {
  let letters = "";
  for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

/** Days since Excel's 1900 epoch, as it stores a date. */
function excelSerial(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`) / 86_400_000 + 25_569;
}

/** Style 1 is a date (`numFmtId` 14), style 2 a percentage with one decimal (`numFmtId` 10). */
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="1"><fill><patternFill patternType="none"/></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
</styleSheet>`;

function sheetXml(sheet: XlsxSheet): { xml: string; links: string[] } {
  const links: { ref: string; url: string }[] = [];
  const rows: string[] = [];
  sheet.rows.forEach((row, rowIndex) => {
    const cells: string[] = [];
    row?.forEach((cell, column) => {
      if (cell === null) return;
      const r = `${columnLetters(column)}${rowIndex + 1}`;
      if (typeof cell === "string") {
        cells.push(
          `<c r="${r}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell)}</t></is></c>`,
        );
      } else if (typeof cell === "number") {
        cells.push(`<c r="${r}"><v>${cell}</v></c>`);
      } else if ("date" in cell) {
        cells.push(`<c r="${r}" s="1"><v>${excelSerial(cell.date)}</v></c>`);
      } else if ("percent" in cell) {
        cells.push(`<c r="${r}" s="2"><v>${cell.percent}</v></c>`);
      } else if ("formula" in cell) {
        cells.push(`<c r="${r}"><f>${escapeXml(cell.formula)}</f><v>${cell.cached}</v></c>`);
      } else if ("error" in cell) {
        cells.push(`<c r="${r}" t="e"><f>1/0</f><v>${escapeXml(cell.error)}</v></c>`);
      } else {
        links.push({ ref: r, url: cell.link });
        cells.push(`<c r="${r}" t="inlineStr"><is><t>${escapeXml(cell.text)}</t></is></c>`);
      }
    });
    if (cells.length > 0) rows.push(`<row r="${rowIndex + 1}">${cells.join("")}</row>`);
  });
  const merges = sheet.merges ?? [];
  const mergeCells =
    merges.length === 0
      ? ""
      : `<mergeCells count="${merges.length}">${merges
          .map((ref) => `<mergeCell ref="${ref}"/>`)
          .join("")}</mergeCells>`;
  const hyperlinks =
    links.length === 0
      ? ""
      : `<hyperlinks>${links
          .map(({ ref }, index) => `<hyperlink ref="${ref}" r:id="rIdLink${index + 1}"/>`)
          .join("")}</hyperlinks>`;
  return {
    xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>${rows.join("")}</sheetData>${mergeCells}${hyperlinks}</worksheet>`,
    links: links.map(({ url }) => url),
  };
}

/** The workbook's parts, by path, before zipping. */
export function xlsxParts(sheets: XlsxSheet[]): Map<string, string> {
  const parts = new Map<string, string>();
  parts.set(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
      .map(
        (_, index) =>
          `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
      )
      .join("")}</Types>`,
  );
  parts.set(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  parts.set(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
      .map(
        (sheet, index) =>
          `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}"${sheet.hidden ? ' state="hidden"' : ""} r:id="rId${index + 1}"/>`,
      )
      .join("")}</sheets></workbook>`,
  );
  parts.set(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
      .map(
        (_, index) =>
          `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
      )
      .join(
        "",
      )}<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  parts.set("xl/styles.xml", STYLES);
  sheets.forEach((sheet, index) => {
    const { xml, links } = sheetXml(sheet);
    parts.set(`xl/worksheets/sheet${index + 1}.xml`, xml);
    if (links.length > 0) {
      parts.set(
        `xl/worksheets/_rels/sheet${index + 1}.xml.rels`,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links
          .map(
            (url, link) =>
              `<Relationship Id="rIdLink${link + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(url)}" TargetMode="External"/>`,
          )
          .join("")}</Relationships>`,
      );
    }
  });
  return parts;
}

/** Zip `parts` deflated, as Google's export does. */
export function zip(parts: Map<string, string>): Uint8Array<ArrayBuffer> {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [path, content] of parts) {
    const name = Buffer.from(path, "utf8");
    const raw = Buffer.from(content, "utf8");
    const data = deflateRawSync(raw);
    const crc = crc32(raw);

    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(raw.length, 22);
    header.writeUInt16LE(name.length, 26);
    local.push(header, name, data);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);

    offset += header.length + name.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(parts.size, 8);
  end.writeUInt16LE(parts.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...local, directory, end]));
}

/** A whole `.xlsx` holding `sheets`, in order. */
export function xlsx(sheets: XlsxSheet[]): Uint8Array<ArrayBuffer> {
  return zip(xlsxParts(sheets));
}
