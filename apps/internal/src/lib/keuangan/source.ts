/**
 * **Where the LPJ workbook is** (#549, #600). An Administrator pastes the address of a link-shared
 * copy of Finance's LPJ workbook on `/pengaturan`; only the spreadsheet's id is read out of it, and
 * the export URL is built from that id alone, so pasted text is never fetched.
 */

/** The workbook: the spreadsheet's id. Tabs are found by name, so no `gid` is kept. */
export type KeuanganSource = { sheetId: string };

/** {@link keuanganSourceFromUrl}'s result: the source, or why the pasted text is not one. */
export type KeuanganSourceResult = ({ ok: true } & KeuanganSource) | { ok: false; detail: string };

/** A sheet id as Google writes it in the URL path. */
const SHEET_PATH = /^\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:\/.*)?$/;

/** Longer than any address Google writes; the pasted text is stored as-is, so it is bounded. */
const MAX_SOURCE_LENGTH = 2048;

/**
 * Turn the text an Administrator pastes into a {@link KeuanganSource}. Only
 * `https://docs.google.com/spreadsheets/d/{id}/…` is accepted. Any `gid` in it — the tab the browser
 * had open — is ignored, because the reader finds its tabs by name. Surrounding whitespace is trimmed;
 * anything else is refused.
 */
export function keuanganSourceFromUrl(text: string): KeuanganSourceResult {
  const refuse = (detail: string): KeuanganSourceResult => ({ ok: false, detail });

  if (text.trim().length > MAX_SOURCE_LENGTH) {
    return refuse(`Alamat terlalu panjang: lebih dari ${MAX_SOURCE_LENGTH} karakter.`);
  }

  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return refuse("Teks yang ditempel bukan alamat (URL).");
  }

  const sheetPath = SHEET_PATH.exec(url.pathname);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "docs.google.com" ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== "" ||
    !sheetPath
  ) {
    return refuse(
      "Alamat harus berupa tautan Google Spreadsheet: https://docs.google.com/spreadsheets/d/…",
    );
  }

  // `/d/e/2PACX…` is a "Publish to the web" link: its "id" is the letter `e`, and it exports nothing.
  if (sheetPath[1] === "e") {
    return refuse(
      "Ini alamat hasil “Publikasikan ke web”. Tempel alamat dari bilah alamat browser saat workbook LPJ terbuka.",
    );
  }

  return { ok: true, sheetId: sheetPath[1]! };
}
