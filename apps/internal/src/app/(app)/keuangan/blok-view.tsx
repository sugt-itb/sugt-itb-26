"use client";

import type { BlokColumn, BlokEntry, BlokRow, BlokTab } from "-/lib/keuangan/blok";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
  TableCell,
} from "@sugt/ui/components/table";
import { cn } from "@sugt/ui/lib/utils";
import { ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";

import { CellContent, type ColumnKind, isFigure, SheetTableCell } from "./sheet-cell";

/** How each Blok column is formatted. */
const KIND: Record<BlokColumn, ColumnKind> = {
  Kode: "text",
  Uraian: "text",
  Tanggal: "text",
  Sifat: "text",
  Nilai: "money",
  "Pagu RAB": "money",
  Realisasi: "money",
  Sisa: "sisa",
  Status: "status",
  Bukti: "text",
  Keterangan: "text",
};

/** A Budget Line's columns. Nilai is there for a line that carries one of its own (Blok F's `F.1`). */
const LINE_COLUMNS: BlokColumn[] = [
  "Kode",
  "Uraian",
  "Nilai",
  "Pagu RAB",
  "Realisasi",
  "Sisa",
  "Status",
  "Keterangan",
];

/** An Expenditure's columns. */
const EXPENDITURE_COLUMNS: BlokColumn[] = [
  "Tanggal",
  "Uraian",
  "Sifat",
  "Nilai",
  "Bukti",
  "Keterangan",
];

/** The summary, from the Blok header row. */
const SUMMARY_COLUMNS: BlokColumn[] = ["Uraian", "Pagu RAB", "Realisasi", "Sisa", "Status"];

/** The entries, with each run of Expenditures directly under the Blok gathered into one group. */
type Group =
  | { kind: "line"; entry: Extract<BlokEntry, { kind: "line" }> }
  | { kind: "loose"; rows: BlokRow[] };

function grouped(entries: BlokEntry[]): Group[] {
  const groups: Group[] = [];
  for (const entry of entries) {
    const last = groups.at(-1);
    if (entry.kind === "line") groups.push({ kind: "line", entry });
    else if (last?.kind === "loose") last.rows.push(entry.row);
    else groups.push({ kind: "loose", rows: [entry.row] });
  }
  return groups;
}

/** Which lines are open after one is pressed: it opens if closed and closes if open. */
export function toggled(open: ReadonlySet<number>, sheetRow: number): ReadonlySet<number> {
  const next = new Set(open);
  if (!next.delete(sheetRow)) next.add(sheetRow);
  return next;
}

/**
 * **A Blok tab** (#601): the Blok header row's summary, then its Budget Lines in sheet order, each
 * collapsed. Opening a line expands it in place to its Expenditures — they are already in the page,
 * rendered `hidden`, so opening is state, not a fetch. Expenditures directly under the Blok stand in
 * their sheet position as their own rows, with their Kode. Everything is shown as written.
 */
export function BlokView({ tab }: { tab: BlokTab }) {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());

  return (
    <BlokTable
      tab={tab}
      open={open}
      onToggle={(sheetRow) => {
        setOpen((current) => toggled(current, sheetRow));
      }}
    />
  );
}

/**
 * {@link BlokView} for a given set of open lines, by their sheet row: pressing a line's toggle calls
 * `onToggle` with its row. Holds no state, so it renders the same for the same lines.
 */
export function BlokTable({
  tab,
  open,
  onToggle,
}: {
  tab: BlokTab;
  open: ReadonlySet<number>;
  onToggle: (sheetRow: number) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
        {SUMMARY_COLUMNS.map((column) => (
          <Fragment key={column}>
            <dt className="text-muted-foreground">{column}</dt>
            <dd className={cn("whitespace-pre-line", isFigure(KIND[column]) && "tabular-nums")}>
              <CellContent
                cell={tab.header.cells[column]}
                kind={KIND[column]}
              />
            </dd>
          </Fragment>
        ))}
      </dl>

      <Table>
        <TableHeader>
          <TableRow>
            {LINE_COLUMNS.map((column) => (
              <Head
                key={column}
                column={column}
              />
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {grouped(tab.entries).map((group) => {
            if (group.kind === "loose") {
              return (
                <TableRow
                  key={`loose-${group.rows[0]!.sheetRow}`}
                  data-loose=""
                  className="hover:bg-transparent"
                >
                  <TableCell
                    colSpan={LINE_COLUMNS.length}
                    className="p-3"
                  >
                    <Expenditures
                      rows={group.rows}
                      withKode
                    />
                  </TableCell>
                </TableRow>
              );
            }

            const { row, expenditures } = group.entry.line;
            const isOpen = open.has(row.sheetRow);
            const rowsId = `baris-${row.sheetRow}-pengeluaran`;
            return (
              <Fragment key={row.sheetRow}>
                <TableRow>
                  {LINE_COLUMNS.map((column) =>
                    column === "Kode" && expenditures.length > 0 ? (
                      <TableCell key={column}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={rowsId}
                          onClick={() => {
                            onToggle(row.sheetRow);
                          }}
                          className="flex items-center gap-1.5 rounded-sm text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                        >
                          <ChevronRight
                            aria-hidden
                            className={cn(
                              "size-4 shrink-0 transition-transform",
                              isOpen && "rotate-90",
                            )}
                          />
                          <CellContent cell={row.cells.Kode} />
                          <span className="sr-only">{` — ${expenditures.length} pengeluaran`}</span>
                        </button>
                      </TableCell>
                    ) : (
                      <SheetTableCell
                        key={column}
                        cell={row.cells[column]}
                        kind={KIND[column]}
                      />
                    ),
                  )}
                </TableRow>
                {expenditures.length > 0 && (
                  <TableRow
                    id={rowsId}
                    hidden={!isOpen}
                    className="bg-muted/30 hover:bg-muted/30"
                  >
                    <TableCell
                      colSpan={LINE_COLUMNS.length}
                      className="p-3"
                    >
                      <Expenditures rows={expenditures} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function Head({ column }: { column: BlokColumn }) {
  return (
    <TableHead className={isFigure(KIND[column]) ? "text-right" : undefined}>{column}</TableHead>
  );
}

/** A run of Expenditures: a line's, or those directly under the Blok, which show their Kode too. */
function Expenditures({ rows, withKode = false }: { rows: BlokRow[]; withKode?: boolean }) {
  const columns: BlokColumn[] = withKode ? ["Kode", ...EXPENDITURE_COLUMNS] : EXPENDITURE_COLUMNS;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <Head
              key={column}
              column={column}
            />
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.sheetRow}>
            {columns.map((column) => (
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
  );
}
