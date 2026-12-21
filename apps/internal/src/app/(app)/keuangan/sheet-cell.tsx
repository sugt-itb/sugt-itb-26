import type { SheetCell } from "-/lib/keuangan/sheet";
import { formatRupiah } from "@sugt/domain";
import { Badge } from "@sugt/ui/components/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@sugt/ui/components/table";
import { cn } from "@sugt/ui/lib/utils";
import { Fragment } from "react";

/**
 * **How `/keuangan` shows a cell of the LPJ workbook**, on every tab (#600). A column has a kind, and
 * a cell is formatted by its column's kind only when it holds what that kind expects; anything else
 * is shown as written. So a money cell holding `#REF!`, a formula written as text or a note shows that
 * text, and is not a failure.
 *
 * - **Money:** `formatRupiah`, rounded to the rupiah. A negative **Sisa** is marked.
 * - **Percentage:** the sheet's fraction, with one decimal, in the app's locale — `80,4%`.
 * - **Date:** a date cell is `18 Nov 2026`. A date written as text is text.
 * - **Text:** exactly as written, line breaks kept. A cell with a hyperlink opens it in a new tab.
 * - **Status:** a badge with Finance's text as written, toned by its prefix — `⚠…` destructive,
 *   `Belum ada…` muted, `OK` and anything else neutral.
 */
export type ColumnKind = "text" | "money" | "sisa" | "percent" | "status";

/** A Status badge's tone, from the text's prefix. */
type StatusTone = "warning" | "muted" | "neutral";

function statusTone(text: string): StatusTone {
  const trimmed = text.trim();
  if (trimmed.startsWith("⚠")) return "warning";
  if (/^belum ada/i.test(trimmed)) return "muted";
  return "neutral";
}

const TONE_VARIANT = {
  warning: "destructive",
  muted: "outline",
  neutral: "secondary",
} as const satisfies Record<StatusTone, "destructive" | "outline" | "secondary">;

const PERCENT = new Intl.NumberFormat("id-ID", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** A sheet date is a calendar day, not an instant, so it is formatted in UTC and never shifts. */
const DAY = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** `2026-11-18` → `18 Nov 2026`. */
function formatSheetDate(day: string): string {
  return DAY.format(new Date(`${day}T00:00:00Z`));
}

/** `0.804` → `80,4%`. */
function formatPercent(fraction: number): string {
  return PERCENT.format(fraction);
}

/** One cell's content, formatted for its column. Empty for an empty cell. */
export function CellContent({
  cell,
  kind = "text",
}: {
  cell: SheetCell | null;
  kind?: ColumnKind;
}) {
  if (cell === null) return null;

  if (kind === "status") {
    const text =
      cell.kind === "text"
        ? cell.text
        : cell.kind === "date"
          ? formatSheetDate(cell.day)
          : String(cell.value);
    const tone = statusTone(text);
    return (
      <Badge
        data-tone={tone}
        variant={TONE_VARIANT[tone]}
        className={cn(
          "h-auto text-left whitespace-normal",
          tone === "muted" && "text-muted-foreground",
        )}
      >
        {text}
      </Badge>
    );
  }

  let content: React.ReactNode;
  if (cell.kind === "date") {
    content = formatSheetDate(cell.day);
  } else if (cell.kind === "text") {
    content = cell.text;
  } else if (kind === "percent") {
    content = formatPercent(cell.value);
  } else if (kind === "money" || kind === "sisa") {
    const rounded = Math.round(cell.value);
    const negative = kind === "sisa" && rounded < 0;
    content = (
      <span
        data-negative={negative ? "true" : undefined}
        className={cn(negative && "font-medium text-destructive")}
      >
        {formatRupiah(rounded)}
      </span>
    );
  } else {
    content = String(cell.value);
  }

  return cell.link ? (
    <a
      href={cell.link}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-4"
    >
      {content}
    </a>
  ) : (
    content
  );
}

/** Whether a column holds figures — money and percentages — which are right-aligned, in its header too. */
export const isFigure = (kind: ColumnKind) => kind !== "text" && kind !== "status";

/** A table cell: right-aligned figures for money and percentages, wrapped text for the rest. */
export function SheetTableCell({ cell, kind }: { cell: SheetCell | null; kind: ColumnKind }) {
  return (
    <TableCell
      className={
        isFigure(kind) ? "text-right whitespace-nowrap tabular-nums" : "whitespace-pre-line"
      }
    >
      <CellContent
        cell={cell}
        kind={kind}
      />
    </TableCell>
  );
}

/** A line of the sheet — a title, the as-of line — as its cells, separated by spaces. */
export function SheetLine({ cells }: { cells: SheetCell[] }) {
  return cells.map((cell, index) => (
    // A line is a fixed slice of the sheet; its cells never reorder, so the index is a stable key.
    <Fragment key={index}>
      {index > 0 && " "}
      <CellContent cell={cell} />
    </Fragment>
  ));
}

/**
 * A table of sheet rows as written, in sheet order: a header per column, figures right-aligned. What
 * Rekap's two tables and Blok B's Klaster table are.
 */
export function SheetTable<C extends string>({
  columns,
  kinds,
  rows,
}: {
  columns: readonly C[];
  kinds: Record<C, ColumnKind>;
  rows: { sheetRow: number; cells: Record<C, SheetCell | null> }[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <TableHead
              key={column}
              className={isFigure(kinds[column]) ? "text-right" : undefined}
            >
              {column}
            </TableHead>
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
                kind={kinds[column]}
              />
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
