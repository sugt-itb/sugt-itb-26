import { formulasIn, partText, workbookSheets, zipParts } from "-/lib/xlsx-parts";

/**
 * **Which cells of an `.xlsx` file's first sheet hold a formula** (#583). `read-excel-file` reads a
 * formula cell as the value Excel cached for it — or as empty, when nothing cached one — and says
 * nothing about the formula, so a `Rata-rata` row of `=AVERAGE(...)` would pass as a Participant
 * whenever its averages came out whole. The template takes typed values only, so this finds the
 * formulas itself, through `-/lib/xlsx-parts`. The caller caps the file at 1 MB.
 *
 * The first sheet is the first `<sheet>` in `xl/workbook.xml`. Returns the formula cells by row as
 * Excel numbers it, each row's columns zero-based, matching the arrays `readSheet` returns. Checked
 * against files from Excel, LibreOffice and `write-excel-file`: shared formulas, namespace prefixes
 * and either quote around an attribute. A file it cannot read gives no cells rather than an error;
 * `readSheet` is what refuses a file that is not an `.xlsx`.
 */
export function formulaCells(bytes: Uint8Array): Map<number, Set<number>> {
  try {
    const parts = zipParts(bytes);
    const first = workbookSheets(parts)?.[0];
    const xml = first ? partText(parts, first.path) : "";
    return xml ? formulasIn(xml) : new Map();
  } catch {
    return new Map();
  }
}
