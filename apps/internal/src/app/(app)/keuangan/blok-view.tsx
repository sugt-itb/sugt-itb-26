"use client";

import {
  type BlokColumn,
  type BlokEntry,
  type BlokRow,
  type BlokTab,
  type BudgetLine,
  type HeldRow,
  KLASTER_COLUMNS,
  type KlasterColumn,
} from "-/lib/keuangan/blok";
import type { SheetHeading } from "-/lib/keuangan/sheet";
import { Button } from "@sugt/ui/components/button";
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
import { useState } from "react";

import {
  CELL_CLASS,
  CellContent,
  type ColumnKind,
  SheetLine,
  SheetTable,
  SheetTableCell,
} from "./sheet-cell";

/** How each Blok column is formatted. */
const KIND: Record<BlokColumn, ColumnKind> = {
  Kode: "text",
  Uraian: "text",
  Tanggal: "date",
  Sifat: "text",
  Nilai: "money",
  "Pagu RAB": "money",
  Realisasi: "money",
  Sisa: "sisa",
  Status: "status",
  Bukti: "text",
  Keterangan: "text",
};

/**
 * The Kode column stays put while the rest scrolls under it. It takes its row's background, which is
 * therefore opaque in every shade ({@link SHADED}).
 */
const FIXED = "sticky left-0 z-10 bg-inherit shadow-[inset_-1px_0_0_var(--color-border)]";

/** What a column adds to its cells, header included: the fixed Kode, and room for wrapping text. */
const COLUMN_CLASS: Partial<Record<BlokColumn, string>> = {
  Kode: cn(FIXED, "min-w-28"),
  Uraian: "min-w-52",
  Tanggal: "min-w-32",
  Status: "min-w-40",
  Bukti: "min-w-52 wrap-anywhere",
  Keterangan: "min-w-52",
};

/** How each Klaster table column is formatted. */
const KLASTER_KIND: Record<KlasterColumn, ColumnKind> = {
  Klaster: "text",
  Wilayah: "text",
  Kelompok: "number",
  Sekolah: "number",
  "Pagu RAB": "money",
  Realisasi: "money",
  Sisa: "sisa",
  Serapan: "percent",
  "Kelompok ⚠": "number",
};

/** What a row of the detail table is. */
type Level = "blok" | "kelompok" | "line" | "total" | HeldRow["kind"];

/**
 * A row of the detail table, what it is, and the rows inside it. Only an outermost row has any, and
 * opens to them: a Kelompok to its Budget Lines and everything they hold, a Budget Line outside any
 * Kelompok to its own rows.
 */
type LevelRow = { level: Level; row: BlokRow; inside: LevelRow[] };

const levelRow = (level: Level, row: BlokRow, inside: LevelRow[] = []): LevelRow => ({
  level,
  row,
  inside,
});

const heldRows = (line: BudgetLine): LevelRow[] =>
  line.rows.map(({ kind, row }) => levelRow(kind, row));

/** An entry as its outermost row. */
function outermostRow(entry: BlokEntry): LevelRow {
  if (entry.kind === "kelompok") {
    const { row, lines } = entry.kelompok;
    const inside = lines.flatMap((line) => [levelRow("line", line.row), ...heldRows(line)]);
    return levelRow("kelompok", row, inside);
  }
  if (entry.kind === "line") return levelRow("line", entry.line.row, heldRows(entry.line));
  return levelRow(entry.kind, entry.row);
}

/** `open` with one row pressed: opened if it was closed, closed if it was open. */
function toggled(open: ReadonlySet<number>, sheetRow: number): ReadonlySet<number> {
  const next = new Set(open);
  if (!next.delete(sheetRow)) next.add(sheetRow);
  return next;
}

/**
 * **A Blok tab** (#601, #602, #608), laid out as the sheet is: Blok B's Klaster table, then **one flat
 * table** with the sheet's own headings in its own column order, the Blok row first and every row in
 * sheet order with every column. Levels are told apart by weight and shade ({@link LEVEL_CLASS}); the
 * page adds no indentation, and the spaces Finance indents with are kept.
 *
 * **Only the outermost rows open and close** — a Kelompok, or a Budget Line outside any — and all start
 * closed. The rows inside one are drawn only while it is open, since Blok B runs to thousands, but they are
 * already in the page's data, so opening one is state, not a fetch.
 */
export function BlokView({ tab }: { tab: BlokTab }) {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());

  return (
    <BlokTable
      tab={tab}
      open={open}
      onOpenChange={setOpen}
    />
  );
}

/**
 * {@link BlokView} with the outermost rows open whose sheet rows are in `open`; a control calls `onOpenChange`
 * with the set it asks for. Holds no state, so it renders the same for the same rows.
 */
export function BlokTable({
  tab,
  open,
  onOpenChange,
}: {
  tab: BlokTab;
  open: ReadonlySet<number>;
  onOpenChange: (open: ReadonlySet<number>) => void;
}) {
  const outermost = tab.entries.map(outermostRow);
  const openable = outermost.filter(({ inside }) => inside.length > 0);
  // An Expenditure can belong to a Budget Line and still stand after one directly under the Blok, so
  // the rows shown are put back in sheet order rather than left under their outermost row.
  const rows = outermost
    .flatMap((shown) => (open.has(shown.row.sheetRow) ? [shown, ...shown.inside] : [shown]))
    .sort((a, b) => a.row.sheetRow - b.row.sheetRow);

  return (
    <div className="flex flex-col gap-6">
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

      <div className="flex flex-col gap-2">
        {openable.length > 0 && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onOpenChange(new Set(openable.map(({ row }) => row.sheetRow)));
              }}
            >
              Buka semua
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onOpenChange(new Set());
              }}
            >
              Tutup semua
            </Button>
          </div>
        )}
        <Table>
          <TableHeader>
            <TableRow className={cn(SHADED, "[--shade:0%]")}>
              {tab.headings.map(({ column, text }) => (
                <TableHead
                  key={column}
                  className={cn("text-center", COLUMN_CLASS[column])}
                >
                  {text}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <DetailRow
              level="blok"
              row={tab.header}
              headings={tab.headings}
            />
            {rows.map(({ level, row, inside }) => (
              <DetailRow
                key={row.sheetRow}
                level={level}
                row={row}
                headings={tab.headings}
                toggle={
                  inside.length > 0
                    ? {
                        isOpen: open.has(row.sheetRow),
                        rowCount: inside.length,
                        onPress: () => {
                          onOpenChange(toggled(open, row.sheetRow));
                        },
                      }
                    : undefined
                }
              />
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/**
 * A row's background: `--shade` of the text colour in the page's, opaque, so that nothing shows through
 * the fixed Kode cell. It replaces the two translucent backgrounds `@sugt/ui`'s `TableRow` sets, on
 * hover and around an open toggle.
 */
const SHADED =
  "[--row:color-mix(in_oklch,var(--foreground)_var(--shade),var(--background))] bg-(--row) hover:bg-(--row) has-aria-expanded:bg-(--row)";

/** How each level stands out: by weight and shade, never by position. */
const LEVEL_CLASS: Record<Level, string> = {
  blok: "font-bold [--shade:12%] hover:[--shade:14%]",
  total: "font-bold [--shade:12%] hover:[--shade:14%]",
  kelompok: "font-semibold [--shade:7%] hover:[--shade:9%]",
  line: "font-semibold [--shade:4%] hover:[--shade:6%]",
  luring: "font-medium [--shade:2%] hover:[--shade:4%]",
  moda: "[--shade:0%] hover:[--shade:2%]",
  expenditure: "[--shade:0%] hover:[--shade:2%]",
};

/** An outermost row's toggle: whether it is open, how many rows are inside, and what pressing it does. */
type RowToggle = { isOpen: boolean; rowCount: number; onPress: () => void };

/**
 * One row of the detail table, a cell per heading. With a `toggle`, its Kode is the button that opens
 * and closes it, and a closed Kelompok's Uraian is its first line, the Kelompok's name.
 */
function DetailRow({
  level,
  row,
  headings,
  toggle,
}: Omit<LevelRow, "inside"> & { headings: SheetHeading<BlokColumn>[]; toggle?: RowToggle }) {
  const { Uraian } = row.cells;
  const named = level === "kelompok" && toggle?.isOpen === false && Uraian?.kind === "text";
  const cells = named
    ? { ...row.cells, Uraian: { ...Uraian, text: Uraian.text.split("\n")[0]! } }
    : row.cells;
  return (
    <TableRow
      data-level={level}
      className={cn(SHADED, LEVEL_CLASS[level])}
    >
      {headings.map(({ column }) =>
        column === "Kode" && toggle ? (
          <TableCell
            key={column}
            className={cn(CELL_CLASS[KIND.Kode], COLUMN_CLASS.Kode)}
          >
            <button
              type="button"
              aria-expanded={toggle.isOpen}
              onClick={toggle.onPress}
              className="flex items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              <ChevronRight
                aria-hidden
                className={cn("size-4 shrink-0 transition-transform", toggle.isOpen && "rotate-90")}
              />
              <CellContent cell={cells.Kode} />
              <span className="sr-only">{` — ${toggle.rowCount} baris`}</span>
            </button>
          </TableCell>
        ) : (
          <SheetTableCell
            key={column}
            cell={cells[column]}
            kind={KIND[column]}
            className={COLUMN_CLASS[column]}
          />
        ),
      )}
    </TableRow>
  );
}
