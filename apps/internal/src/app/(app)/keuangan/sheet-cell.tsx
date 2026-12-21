import type { SheetCell } from "-/lib/keuangan/sheet";
import { formatRupiah } from "@sugt/domain";
import { TableCell } from "@sugt/ui/components/table";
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
 */
export type ColumnKind = "text" | "money" | "sisa" | "percent";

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
export function formatSheetDate(day: string): string {
  return DAY.format(new Date(`${day}T00:00:00Z`));
}

/** `0.804` → `80,4%`. */
export function formatPercent(fraction: number): string {
  return PERCENT.format(fraction);
}

/** One cell's content, formatted for its column. Empty for an empty cell. */
export function SheetValue({ cell, kind = "text" }: { cell: SheetCell | null; kind?: ColumnKind }) {
  if (cell === null) return null;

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

/** A table cell: right-aligned figures for money and percentages, wrapped text for the rest. */
export function SheetTableCell({ cell, kind }: { cell: SheetCell | null; kind: ColumnKind }) {
  return (
    <TableCell
      className={
        kind === "text" ? "whitespace-pre-line" : "text-right whitespace-nowrap tabular-nums"
      }
    >
      <SheetValue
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
      <SheetValue cell={cell} />
    </Fragment>
  ));
}
