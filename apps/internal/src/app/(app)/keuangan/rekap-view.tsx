import { REKAP_COLUMNS, type RekapColumn, type RekapTab } from "-/lib/keuangan/rekap";

import { type ColumnKind, SheetLine, SheetTable } from "./sheet-cell";

/** How each Rekap column is formatted. Sisa is money whose negatives are marked. */
const KIND: Record<RekapColumn, ColumnKind> = {
  Blok: "text",
  Uraian: "text",
  "Pagu RAB": "money",
  Realisasi: "money",
  Sisa: "sisa",
  Serapan: "percent",
  Sumber: "text",
};

/**
 * **The Rekap tab** (#600): the as-of line, then both of the tab's tables as written, each under its
 * own title — the tab's title line for the first, `Milestones 100%` for the second. Every row appears
 * in sheet order, blank cells blank. Each table is `@sugt/ui`'s `Table`, whose box scrolls sideways on
 * its own, so a phone scrolls the table and not the page.
 */
export function RekapView({ tab }: { tab: RekapTab }) {
  return (
    <div className="flex flex-col gap-6">
      {tab.asOf && (
        <p className="text-sm text-muted-foreground">
          <SheetLine cells={tab.asOf} />
        </p>
      )}
      {tab.tables.map((table, index) => (
        <section
          // The Rekap tab always has exactly these two tables, in this order.
          key={index}
          className="flex flex-col gap-2"
        >
          <h2 className="font-heading text-base font-medium">
            <SheetLine cells={table.title} />
          </h2>
          <SheetTable
            columns={REKAP_COLUMNS}
            kinds={KIND}
            rows={table.rows}
          />
        </section>
      ))}
    </div>
  );
}
