import { REKAP_COLUMNS, type RekapColumn, type RekapTab } from "-/lib/keuangan/rekap";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@sugt/ui/components/table";

import { type ColumnKind, isFigure, SheetLine, SheetTableCell } from "./sheet-cell";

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
          <Table>
            <TableHeader>
              <TableRow>
                {REKAP_COLUMNS.map((column) => (
                  <TableHead
                    key={column}
                    className={isFigure(KIND[column]) ? "text-right" : undefined}
                  >
                    {column}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((row) => (
                <TableRow key={row.sheetRow}>
                  {REKAP_COLUMNS.map((column) => (
                    <SheetTableCell
                      key={column}
                      cell={row.cells[column]}
                      kind={KIND[column]}
                    />
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      ))}
    </div>
  );
}
