"use client";

import {
  type BlokColumn,
  type BlokEntry,
  type BlokRow,
  type BlokTab,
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

import { CellContent, type ColumnKind, SheetLine, SheetTable, SheetTableCell } from "./sheet-cell";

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

/** A row of the detail table, and what it is. */
type LevelRow = { level: Level; row: BlokRow };

/**
 * An outermost row of the detail table and the rows under it, which it opens to: a Kelompok's Budget
 * Lines and everything they hold, or a Budget Line's own rows. Any other row has none.
 */
type Group = LevelRow & { under: LevelRow[] };

const levelRows = (rows: HeldRow[]): LevelRow[] =>
  rows.map(({ kind, row }) => ({ level: kind, row }));

function groupOf(entry: BlokEntry): Group {
  if (entry.kind === "kelompok") {
    const { row, lines } = entry.kelompok;
    const under = lines.flatMap((line) => [
      { level: "line" as const, row: line.row },
      ...levelRows(line.rows),
    ]);
    return { level: "kelompok", row, under };
  }
  if (entry.kind === "line") {
    return { level: "line", row: entry.line.row, under: levelRows(entry.line.rows) };
  }
  return { level: entry.kind, row: entry.row, under: [] };
}

/** `open` with one group's row pressed: opened if it was closed, closed if it was open. */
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
 * **Only the outermost groups collapse** — a Kelompok, or a Budget Line outside any — and all start
 * closed. A group's rows are drawn only while it is open, since Blok B runs to thousands, but they are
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
 * {@link BlokView} with the groups open whose sheet rows are in `open`; a control calls `onOpenChange`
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
  const groups = tab.entries.map(groupOf);
  const openable = groups.filter(({ under }) => under.length > 0).map(({ row }) => row.sheetRow);
  // An Expenditure can belong to a Budget Line and still stand after one directly under the Blok, so
  // the rows shown are put back in sheet order rather than left group by group.
  const rows = groups
    .flatMap((group): (LevelRow | Group)[] =>
      open.has(group.row.sheetRow) ? [group, ...group.under] : [group],
    )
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
                onOpenChange(new Set(openable));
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
            {rows.map((shown) => {
              const { level, row } = shown;
              const under = "under" in shown ? shown.under.length : 0;
              return (
                <DetailRow
                  key={row.sheetRow}
                  level={level}
                  row={row}
                  headings={tab.headings}
                  toggle={
                    under > 0
                      ? {
                          isOpen: open.has(row.sheetRow),
                          under,
                          onPress: () => {
                            onOpenChange(toggled(open, row.sheetRow));
                          },
                        }
                      : undefined
                  }
                />
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/**
 * A row's background: `--shade` of the text colour in the page's, opaque, so that nothing shows through
 * the fixed Kode cell. It replaces all three translucent backgrounds `@sugt/ui`'s `TableRow` sets.
 */
const SHADED =
  "bg-[color-mix(in_oklch,var(--foreground)_var(--shade),var(--background))] hover:bg-[color-mix(in_oklch,var(--foreground)_var(--shade),var(--background))] has-aria-expanded:bg-[color-mix(in_oklch,var(--foreground)_var(--shade),var(--background))]";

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

/** A group's toggle: whether it is open, how many rows are under it, and what pressing it does. */
type GroupToggle = { isOpen: boolean; under: number; onPress: () => void };

/**
 * One row of the detail table, a cell per heading. With a `toggle`, its Kode is the button that opens
 * and closes its group, and a closed Kelompok's Uraian is its first line, the Kelompok's name.
 */
function DetailRow({
  level,
  row,
  headings,
  toggle,
}: LevelRow & { headings: SheetHeading<BlokColumn>[]; toggle?: GroupToggle }) {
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
            className={cn("text-left whitespace-pre-wrap", COLUMN_CLASS.Kode)}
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
              <span className="sr-only">{` — ${toggle.under} baris`}</span>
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
