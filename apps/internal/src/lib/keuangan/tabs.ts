/**
 * **The LPJ workbook's tabs** (#600): the one list both the reader (`./workbook.ts`) and `/keuangan`'s
 * tab strip use. It imports nothing, so the client strip can import it without pulling the server-only
 * reader into the browser.
 */

/**
 * The workbook's tabs, as `/keuangan`'s tab strip lists them: the `?tab=` value, the strip's label,
 * and the sheet's own name, matched exactly once trimmed.
 */
export const LPJ_TABS = [
  { slug: "rekap", label: "Rekap", sheet: "Rekap Blok A-B-E" },
  { slug: "blok-a", label: "Blok A", sheet: "Blok A" },
  { slug: "blok-b", label: "Blok B", sheet: "Blok B" },
  { slug: "blok-c", label: "Blok C", sheet: "Blok C" },
  { slug: "blok-d", label: "Blok D", sheet: "Blok D" },
  { slug: "blok-e", label: "Blok E", sheet: "Blok E" },
  { slug: "blok-f", label: "Blok F", sheet: "Blok F" },
] as const;

export type LpjTabSlug = (typeof LPJ_TABS)[number]["slug"];

export type LpjTab = (typeof LPJ_TABS)[number];

/** The Blok tabs read today, each by the Blok reader (#601). Blok B and D join with theirs (#602). */
export const READ_BLOK_TABS = ["blok-a", "blok-c", "blok-e", "blok-f"] as const;

export type ReadBlokSlug = (typeof READ_BLOK_TABS)[number];

/** Whether a tab is one of {@link READ_BLOK_TABS}. */
export const isReadBlok = (slug: LpjTabSlug): slug is ReadBlokSlug =>
  (READ_BLOK_TABS as readonly string[]).includes(slug);

/** The tab a slug names. */
export function lpjTab(slug: LpjTabSlug): LpjTab {
  return LPJ_TABS.find((tab) => tab.slug === slug)!;
}

/** The tab `?tab=` names, or Rekap for anything else — absent, repeated or unknown. */
export function lpjTabOf(value: string | string[] | undefined): LpjTab {
  return LPJ_TABS.find((tab) => tab.slug === value) ?? LPJ_TABS[0];
}
