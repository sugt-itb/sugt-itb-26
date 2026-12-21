import { formatWibDayIndonesian } from "-/lib/format-wib";
import { type LpjTab, lpjTabOf } from "-/lib/keuangan/tabs";
import { fetchLpjWorkbook, type LpjWorkbook } from "-/lib/keuangan/workbook";
import { requirePerson } from "-/lib/person";
import { canViewKeuangan, hasGrant, keuanganSourceForRead } from "@sugt/db/queries";
import { Alert, AlertDescription } from "@sugt/ui/components/alert";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";

import { BlokView } from "./blok-view";
import { KeuanganTabs } from "./keuangan-tabs";
import { RekapView } from "./rekap-view";

export const metadata: Metadata = { title: "Keuangan" };

/**
 * **Keuangan** (#550, #600, #601, ADR-0066) — a read-only view of Finance's **LPJ workbook**: a tab
 * strip of Rekap and Blok A to F, the tab held in the URL (`?tab=blok-a`), Rekap the default and the
 * fallback for any value it does not know. Blok A, C, E and F are read; Blok B and D are still a
 * notice (#602). Nothing is entered here, nothing from the workbook is stored, and
 * nothing is exported; Finance keeps working in their sheet.
 *
 * **Who reads it:** whoever `canViewKeuangan` admits — a Staff Person holding Keuangan (an
 * Administrator implies it) or a Pimpinan by Role. Anyone else gets `forbidden()` **before** the
 * stored source or the workbook is read, and the sidebar hides the link from the same people.
 *
 * **Two reads, in order:** the stored source (`keuanganSourceForRead`), which an Administrator sets on
 * `/pengaturan`, then the whole workbook at once (`fetchLpjWorkbook`). The page never sees the
 * source's URL, and links to no spreadsheet. With no source set there is no workbook read, only a
 * notice — with a link to `/pengaturan` for an Administrator, the one viewer who can act on it.
 *
 * **Failures show the reader's generic sentence**, never partial figures; the specific reason belongs
 * to `/pengaturan`. A workbook that cannot be fetched or opened fails the page with one banner; a tab
 * that has drifted fails that tab alone, and the strip still reaches the others.
 *
 * **`force-dynamic`**, like `/kalender`: the workbook is re-read on every visit.
 */
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: PageProps<"/keuangan">) {
  const person = await requirePerson();
  if (!canViewKeuangan(person)) forbidden();

  const tab = lpjTabOf((await searchParams).tab);
  const source = await keuanganSourceForRead(person);
  const result = source ? await fetchLpjWorkbook({ sheetId: source.sheetId }) : null;

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-border px-4 py-5 sm:px-7">
        <h1 className="font-heading text-lg font-medium">Keuangan</h1>
        {source && (
          <p className="mt-1 text-sm text-muted-foreground">
            Angka dibaca dari workbook LPJ Keuangan dan hanya untuk dibaca; ini bukan Uang
            Perjalanan Terpakai sebuah Perjadin. Sumber diatur{" "}
            {formatWibDayIndonesian(source.updatedAt)}.
          </p>
        )}
      </header>

      <div className="flex flex-col gap-4 px-4 py-6 sm:px-7">
        {!source ? (
          <p className="text-sm text-muted-foreground">
            Sumber data keuangan belum diatur.
            {hasGrant(person, "Administrator") && (
              <>
                {" "}
                <Link
                  href="/pengaturan"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Atur di Pengaturan
                </Link>
              </>
            )}
          </p>
        ) : result && !result.ok ? (
          <Failure error={result.error} />
        ) : (
          result && (
            <KeuanganTabs tab={tab.slug}>
              <TabContent
                tab={tab}
                workbook={result.workbook}
              />
            </KeuanganTabs>
          )
        )}
      </div>
    </div>
  );
}

/** The chosen tab: its view, its failure, or — for a tab not read yet — a notice. */
function TabContent({ tab, workbook }: { tab: LpjTab; workbook: LpjWorkbook }) {
  switch (tab.slug) {
    case "rekap": {
      const rekap = workbook.rekap;
      return rekap.ok ? <RekapView tab={rekap.tab} /> : <Failure error={rekap.error} />;
    }
    case "blok-a":
    case "blok-c":
    case "blok-e":
    case "blok-f": {
      const blok = workbook[tab.slug];
      return blok.ok ? <BlokView tab={blok.tab} /> : <Failure error={blok.error} />;
    }
    default:
      return <p className="text-sm text-muted-foreground">Tab {tab.label} belum tersedia.</p>;
  }
}

/** The generic failure sentence, for the page or for one tab. */
function Failure({ error }: { error: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  );
}
