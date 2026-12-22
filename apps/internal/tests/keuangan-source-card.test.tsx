import { setKeuanganSourceAction } from "-/app/(app)/pengaturan/actions";
import { keuanganSaveMessage } from "-/app/(app)/pengaturan/keuangan-source-form";
import Page from "-/app/(app)/pengaturan/page";
import { requirePerson } from "-/lib/person";
import { db, schema } from "@sugt/db";
import { setKeuanganSource, type Person } from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { revalidatePath } from "next/cache";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { digestOf, FORBIDDEN } from "./support/drive";
import { addPerson, resetDatabase, withGrant } from "./support/fixtures";
import {
  blokBRows,
  blokBSheet,
  blokHeader,
  blokRows,
  blokSheet,
  lpjWorkbook,
  REKAP_HEADER,
  rekapRows,
  rekapSheet,
  detailRow,
} from "./support/lpj";
import type { XlsxCell } from "./support/xlsx";

/**
 * **The Keuangan source card on `/pengaturan`** (#571, #600): an Administrator pastes the LPJ
 * workbook's address, and it is stored only if the workbook opens and every tab the app reads reads
 * cleanly.
 *
 * Against the real database and the real reader, with only `fetch` stubbed — the sheet is the one
 * thing no test can reach — and a made-up workbook, URL and sheet ids: the repo is public.
 */

vi.mock("-/lib/person", () => ({ requirePerson: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const OLD = {
  url: "https://docs.google.com/spreadsheets/d/made-up-old/edit",
  sheetId: "made-up-old",
};
const NEW_URL = "https://docs.google.com/spreadsheets/d/made-up-new/edit#gid=42";
const NEW_EXPORT = "https://docs.google.com/spreadsheets/d/made-up-new/export?format=xlsx";

/** The made-up workbook, its Rekap tab's rows changed by `change`, or with no Rekap tab at all. */
function workbook(change?: (rows: (XlsxCell[] | null)[]) => void, { rekap = true } = {}) {
  const rows = rekapRows();
  change?.(rows);
  return lpjWorkbook(rekap ? rekapSheet(rows) : null);
}

async function staff(role: Role, email: string, grants: Grant[] = []): Promise<Person> {
  let person = await addPerson({ fullName: email.split("@")[0]!, email, role });
  for (const grant of grants) person = await withGrant(person, grant);
  return person;
}

/** Stub `fetch` to answer every request with `body` as `.xlsx`, and record what was asked for. */
function stubSheet(body: Uint8Array<ArrayBuffer>) {
  const fetch = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(body, {
        status: 200,
        headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const fetchedUrls = (fetch: ReturnType<typeof stubSheet>) =>
  fetch.mock.calls.map(([input]) => String(input));

async function storedSource() {
  return db.select().from(schema.keuanganSource);
}

beforeEach(async () => {
  await resetDatabase();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "1");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saving the Keuangan source", () => {
  it.each([
    ["a Keuangan holder", "Staff", ["Keuangan"]],
    ["a Perjadin Editor", "Staff", ["Perjadin Editor"]],
    ["a grant-less Staff", "Staff", []],
    ["a Pimpinan", "Pimpinan", []],
  ] as [string, Role, Grant[]][])(
    "refuses %s with the 403, fetching nothing and storing nothing",
    async (_, role, grants) => {
      vi.mocked(requirePerson).mockResolvedValue(await staff(role, "orang@itb.ac.id", grants));
      const fetch = stubSheet(workbook());

      await expect(digestOf(setKeuanganSourceAction(NEW_URL))).resolves.toBe(FORBIDDEN);

      expect(fetch).not.toHaveBeenCalled();
      await expect(storedSource()).resolves.toEqual([]);
    },
  );

  it.each([
    ["another host", "https://example.com/spreadsheets/d/made-up-new/edit#gid=42"],
    ["text that is no address", "Rekap"],
  ])("refuses %s before any fetch, keeping the old source", async (_, text) => {
    const admin = await staff("Staff", "ani@itb.ac.id", ["Administrator"]);
    vi.mocked(requirePerson).mockResolvedValue(admin);
    await setKeuanganSource(admin, OLD);
    const fetch = stubSheet(workbook());

    const result = await setKeuanganSourceAction(text);

    expect(result).toEqual({ ok: false, detail: expect.stringMatching(/\S/) });
    expect(fetch).not.toHaveBeenCalled();
    await expect(storedSource()).resolves.toMatchObject([OLD]);
  });

  it.each([
    [
      "the Rekap tab has drifted",
      workbook((rows) => {
        rows[4] = REKAP_HEADER.map((cell) => (cell === "Serapan" ? "Persen" : cell));
      }),
      'Tab "Rekap Blok A-B-E": Baris 5: kolom "Serapan" tidak ada di kepala tabel.',
    ],
    [
      "the Rekap tab is missing",
      workbook(undefined, { rekap: false }),
      'Tab "Rekap Blok A-B-E": Tab "Rekap Blok A-B-E" tidak ditemukan.',
    ],
    [
      "a Blok tab has drifted",
      lpjWorkbook(undefined, {
        E: blokSheet(
          "E",
          "sifat",
          blokRows("E", "sifat").map((row, index) =>
            index === 3 ? blokHeader("sifat").filter((cell) => cell !== "Status") : row,
          ),
        ),
      }),
      'Tab "Blok E": Baris 4: kolom "Status" tidak ada di kepala tabel.',
    ],
    [
      "Blok B's Klaster table has lost its header",
      lpjWorkbook(undefined, {
        B: blokBSheet(blokBRows().map((row, index) => (index === 3 ? null : row))),
      }),
      'Tab "Blok B": Tidak ada kepala tabel Klaster (Klaster | Wilayah | Kelompok | Sekolah | Pagu RAB | Realisasi | Sisa | Serapan | Kelompok ⚠).',
    ],
    [
      "Blok D is missing",
      lpjWorkbook(undefined, { D: null }),
      'Tab "Blok D": Tab "Blok D" tidak ditemukan.',
    ],
  ])("keeps the old source and names the tab and the reason when %s", async (_, body, detail) => {
    const admin = await staff("Staff", "ani@itb.ac.id", ["Administrator"]);
    vi.mocked(requirePerson).mockResolvedValue(admin);
    await setKeuanganSource(admin, OLD);
    const fetch = stubSheet(body);

    const result = await setKeuanganSourceAction(NEW_URL);

    expect(result).toEqual({ ok: false, detail });
    expect(fetchedUrls(fetch)).toEqual([NEW_EXPORT]);
    await expect(storedSource()).resolves.toMatchObject([OLD]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps the old source when the sheet cannot be reached", async () => {
    const admin = await staff("Staff", "ani@itb.ac.id", ["Administrator"]);
    vi.mocked(requirePerson).mockResolvedValue(admin);
    await setKeuanganSource(admin, OLD);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const result = await setKeuanganSourceAction(NEW_URL);

    expect(result).toEqual({ ok: false, detail: "Spreadsheet tidak dapat dihubungi." });
    await expect(storedSource()).resolves.toMatchObject([OLD]);
  });

  it("stores a good workbook, fetching only the export URL, and lists each tab it read", async () => {
    const admin = await staff("Staff", "ani@itb.ac.id", ["Administrator"]);
    vi.mocked(requirePerson).mockResolvedValue(admin);
    await setKeuanganSource(admin, OLD);
    const budi = await staff("Staff", "budi@itb.ac.id", ["Administrator"]);
    vi.mocked(requirePerson).mockResolvedValue(budi);
    const fetch = stubSheet(workbook());

    const result = await setKeuanganSourceAction(`  ${NEW_URL}\n`);

    expect(result).toEqual({
      ok: true,
      tabs: [
        { sheet: "Rekap Blok A-B-E", rowCount: 7 },
        { sheet: "Blok A", rowCount: 10 },
        { sheet: "Blok B", rowCount: 17 },
        { sheet: "Blok C", rowCount: 10 },
        { sheet: "Blok D", rowCount: 12 },
        { sheet: "Blok E", rowCount: 10 },
        { sheet: "Blok F", rowCount: 10 },
      ],
    });
    // Both pages that show the source re-render with the new one.
    expect(revalidatePath).toHaveBeenCalledWith("/pengaturan");
    expect(revalidatePath).toHaveBeenCalledWith("/keuangan");
    expect(fetchedUrls(fetch)).toEqual([NEW_EXPORT]);
    await expect(storedSource()).resolves.toEqual([
      {
        singleton: true,
        url: NEW_URL,
        sheetId: "made-up-new",
        updatedAt: expect.any(Date),
        setByPersonId: budi.id,
      },
    ]);
  });

  it("counts each row once, transport subtotals, the grand total and merged rows included", async () => {
    vi.mocked(requirePerson).mockResolvedValue(
      await staff("Staff", "ani@itb.ac.id", ["Administrator"]),
    );
    const rows = blokBRows();
    rows.splice(14, 0, detailRow({ Uraian: "   · Kereta Contoh", Realisasi: 100_000 }));
    rows.push(detailRow({ Uraian: "TOTAL KESELURUHAN", Realisasi: 1_200_000 }), null);
    // The bukti of row 17 covers row 18 too, and the last merge reaches the blank row after the total.
    const blokB = { ...blokBSheet(rows), merges: ["J17:J18", "B26:B27"] };
    stubSheet(lpjWorkbook(undefined, { B: blokB }));

    // The seventeen rows of `blokBRows`, and the two added.
    await expect(setKeuanganSourceAction(NEW_URL)).resolves.toMatchObject({
      ok: true,
      tabs: expect.arrayContaining([{ sheet: "Blok B", rowCount: 19 }]),
    });
  });

  it("stores an address with no gid, since tabs are found by name", async () => {
    const admin = await staff("Staff", "ani@itb.ac.id", ["Administrator"]);
    vi.mocked(requirePerson).mockResolvedValue(admin);
    stubSheet(workbook());

    await expect(setKeuanganSourceAction(OLD.url)).resolves.toMatchObject({ ok: true });
    await expect(storedSource()).resolves.toMatchObject([OLD]);
  });

  it("confirms a save by listing each tab read and its rows", () => {
    expect(
      keuanganSaveMessage({
        ok: true,
        tabs: [
          { sheet: "Rekap Blok A-B-E", rowCount: 7 },
          { sheet: "Blok A", rowCount: 12 },
        ],
      }),
    ).toBe("Tersimpan. Tab terbaca: Rekap Blok A-B-E (7 baris), Blok A (12 baris).");
  });
});

describe("the card on /pengaturan", () => {
  const renderPage = async () =>
    renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) } as never));

  /** The Keuangan card's markup: from its title to the end of the page. */
  const card = (html: string) => html.slice(html.indexOf("Sumber data Keuangan"));

  it("says Belum diatur before any source is set", async () => {
    vi.mocked(requirePerson).mockResolvedValue(
      await staff("Staff", "ani@itb.ac.id", ["Administrator"]),
    );

    const html = card(await renderPage());

    expect(html).toContain("Belum diatur");
    expect(html).toContain("workbook LPJ");
    expect(html).not.toContain("Blok B");
    expect(html).toContain("Simpan");
  });

  it("shows the source's address as a link in a new tab, when it was set and by whom", async () => {
    const admin = await staff("Staff", "ani@itb.ac.id", ["Administrator"]);
    vi.mocked(requirePerson).mockResolvedValue(admin);
    await setKeuanganSource(admin, OLD);

    const html = card(await renderPage());

    expect(html).toMatch(
      /<a[^>]*href="https:\/\/docs\.google\.com\/spreadsheets\/d\/made-up-old\/edit"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/,
    );
    expect(html).toContain("ani");
    expect(html).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2} WIB/);
    expect(html).not.toContain("Belum diatur");
  });
});
