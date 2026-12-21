"use client";

import {
  type BlokColumn,
  type BlokEntry,
  type BlokRow,
  type BlokTab,
  type BudgetLine,
  type Kelompok,
  KLASTER_COLUMNS,
  type KlasterColumn,
} from "-/lib/keuangan/blok";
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

import {
  CellContent,
  type ColumnKind,
  isFigure,
  SheetLine,
  SheetTable,
  SheetTableCell,
} from "./sheet-cell";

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

/** How each Klaster table column is formatted. */
const KLASTER_KIND: Record<KlasterColumn, ColumnKind> = {
  Klaster: "text",
  Wilayah: "text",
  Kelompok: "text",
  Sekolah: "text",
  "Pagu RAB": "money",
  Realisasi: "money",
  Sisa: "sisa",
  Serapan: "percent",
  "Kelompok ⚠": "text",
};

/** What the detail table shows at its top level: an entry, or a run of loose Expenditures. */
type TopItem = Exclude<BlokEntry, { kind: "expenditure" }> | { kind: "loose"; rows: BlokRow[] };

/** The entries, with each run of Expenditures directly under the Blok gathered into one item. */
function topItems(entries: BlokEntry[]): TopItem[] {
  const items: TopItem[] = [];
  for (const entry of entries) {
    const last = items.at(-1);
    if (entry.kind !== "expenditure") items.push(entry);
    else if (last?.kind === "loose") last.rows.push(entry.row);
    else items.push({ kind: "loose", rows: [entry.row] });
  }
  return items;
}

/** Which lines are open after one is pressed: it opens if closed and closes if open. */
export function toggled(open: ReadonlySet<number>, sheetRow: number): ReadonlySet<number> {
  const next = new Set(open);
  if (!next.delete(sheetRow)) next.add(sheetRow);
  return next;
}

/**
 * **A Blok tab** (#601, #602): the Blok header row's summary, Blok B's Klaster table, then the tab's
 * entries in sheet order, each collapsed. Opening a Budget Line expands it in place to its Luring
 * sub-rows and Expenditures — already in the page, rendered `hidden`, so opening is state, not a fetch.
 * Opening a Kelompok shows its Budget Lines and its Uraian in full (closed, only its first line); its
 * rows are rendered only while it is open, since Blok B runs to thousands of rows, but they are
 * already in the page's data. Expenditures directly under the Blok stand in their sheet position as
 * their own rows, with their Kode. Everything is shown as written.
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

/** Which rows are open, by sheet row, and what pressing a toggle reports. */
type Openness = { open: ReadonlySet<number>; onToggle: (sheetRow: number) => void };

/**
 * {@link BlokView} for a given set of open Kelompoks and lines, by their sheet row: pressing a
 * toggle calls `onToggle` with its row. Holds no state, so it renders the same for the same rows.
 */
export function BlokTable({ tab, ...openness }: { tab: BlokTab } & Openness) {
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

      {tab.klaster && (
        <section
          data-klaster=""
          className="flex flex-col gap-2"
        >
          {tab.klaster.title && (
            <h2 className="font-heading text-base font-medium">
              <SheetLine cells={tab.klaster.title} />
            </h2>
          )}
          <SheetTable
            columns={KLASTER_COLUMNS}
            kinds={KLASTER_KIND}
            rows={tab.klaster.rows}
          />
        </section>
      )}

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
          {topItems(tab.entries).map((item) => {
            if (item.kind === "loose") {
              return (
                <TableRow
                  key={`loose-${item.rows[0]!.sheetRow}`}
                  data-loose=""
                  className="hover:bg-transparent"
                >
                  <TableCell
                    colSpan={LINE_COLUMNS.length}
                    className="p-3"
                  >
                    <Expenditures
                      rows={item.rows}
                      withKode
                    />
                  </TableCell>
                </TableRow>
              );
            }
            if (item.kind === "line") {
              return (
                <LineRows
                  key={item.line.row.sheetRow}
                  line={item.line}
                  nested={false}
                  {...openness}
                />
              );
            }
            return (
              <KelompokRows
                key={item.kelompok.row.sheetRow}
                kelompok={item.kelompok}
                {...openness}
              />
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/** A Kode cell that opens and closes its row, saying how much it holds. */
function Toggle({
  row,
  open,
  onToggle,
  controls,
  holds,
}: Openness & { row: BlokRow; controls?: string; holds: string }) {
  const isOpen = open.has(row.sheetRow);
  return (
    <TableCell>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={controls}
        onClick={() => {
          onToggle(row.sheetRow);
        }}
        className="flex items-center gap-1.5 rounded-sm text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
      >
        <ChevronRight
          aria-hidden
          className={cn("size-4 shrink-0 transition-transform", isOpen && "rotate-90")}
        />
        <CellContent cell={row.cells.Kode} />
        <span className="sr-only">{` — ${holds}`}</span>
      </button>
    </TableCell>
  );
}

/**
 * A Kelompok row, then — only while it is open — its Budget Lines. Closed, its Uraian's first line;
 * it opens whenever there is more to show, Budget Lines or the rest of its Uraian.
 */
function KelompokRows({ kelompok, ...openness }: Openness & { kelompok: Kelompok }) {
  const { row, lines } = kelompok;
  const isOpen = openness.open.has(row.sheetRow);
  const uraian = row.cells.Uraian;
  const [firstLine, ...rest] = uraian?.kind === "text" ? uraian.text.split("\n") : [];
  const shown = !isOpen && uraian?.kind === "text" ? { ...uraian, text: firstLine! } : uraian;
  return (
    <>
      <TableRow
        data-kelompok=""
        className="bg-muted/40 font-medium"
      >
        {LINE_COLUMNS.map((column) =>
          column === "Kode" && (lines.length > 0 || rest.length > 0) ? (
            <Toggle
              key={column}
              row={row}
              holds={`${lines.length} Budget Line`}
              {...openness}
            />
          ) : (
            <SheetTableCell
              key={column}
              cell={column === "Uraian" ? shown : row.cells[column]}
              kind={KIND[column]}
            />
          ),
        )}
      </TableRow>
      {isOpen &&
        lines.map((line) => (
          <LineRows
            key={line.row.sheetRow}
            line={line}
            nested
            {...openness}
          />
        ))}
    </>
  );
}

/** A Budget Line's row, then its Luring sub-rows and its Expenditures, `hidden` until it is opened. */
function LineRows({ line, nested, ...openness }: Openness & { line: BudgetLine; nested: boolean }) {
  const { row, luring, expenditures } = line;
  const isOpen = openness.open.has(row.sheetRow);
  const expendituresId = `baris-${row.sheetRow}-pengeluaran`;
  const controls = [
    ...luring.map((sub) => `baris-${sub.sheetRow}`),
    ...(expenditures.length > 0 ? [expendituresId] : []),
  ];
  const holds = [
    ...(luring.length > 0 ? [`${luring.length} Luring`] : []),
    ...(expenditures.length > 0 ? [`${expenditures.length} pengeluaran`] : []),
  ].join(", ");
  const indent = nested && "[&>td:first-child]:pl-8";
  return (
    <>
      <TableRow className={cn(indent)}>
        {LINE_COLUMNS.map((column) =>
          column === "Kode" && controls.length > 0 ? (
            <Toggle
              key={column}
              row={row}
              controls={controls.join(" ")}
              holds={holds}
              {...openness}
            />
          ) : (
            <SheetTableCell
              key={column}
              cell={row.cells[column]}
              kind={KIND[column]}
            />
          ),
        )}
      </TableRow>
      {luring.map((sub) => (
        <TableRow
          key={sub.sheetRow}
          id={`baris-${sub.sheetRow}`}
          data-luring=""
          hidden={!isOpen}
          className="bg-muted/30 hover:bg-muted/30 [&>td:nth-child(2)]:pl-8"
        >
          {LINE_COLUMNS.map((column) => (
            <SheetTableCell
              key={column}
              cell={sub.cells[column]}
              kind={KIND[column]}
            />
          ))}
        </TableRow>
      ))}
      {expenditures.length > 0 && (
        <TableRow
          id={expendituresId}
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
    </>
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
