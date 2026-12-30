import { StreamDates } from "-/app/(app)/_assessment/assessment-dates-dialog";
import {
  datesOf,
  datesToSave,
  type DraftDate,
  draftOf,
  emptyRow,
  refusalOf,
  repeatedDates,
} from "-/app/(app)/_assessment/assessment-dates-draft";
import type { AssessmentDate } from "@sugt/db/queries";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/**
 * **The rules of the Ubah tanggal dialog** (#628): what it opens with, which dates it refuses, and
 * what it sends. Pure, so they are driven here without a DOM.
 */
const saved = (
  stream: AssessmentDate["stream"],
  heldOn: string,
  schoolId = "a",
): AssessmentDate => ({
  schoolId,
  kind: "pretest",
  stream,
  heldOn,
});

const rows = (...values: string[]): DraftDate[] => values.map((value, id) => ({ id, value }));

describe("datesOf", () => {
  it("reads one School's dates per Stream, earliest first, and an empty list for none", () => {
    const dates = [
      saved("STEM", "2026-09-19"),
      saved("STEM", "2026-09-18"),
      saved("Research", "2026-09-20", "b"),
    ];
    expect(datesOf(dates, "a")).toEqual({ STEM: ["2026-09-18", "2026-09-19"], Research: [] });
    expect(datesOf(dates, "b")).toEqual({ STEM: [], Research: ["2026-09-20"] });
  });
});

describe("draftOf", () => {
  it("opens with the saved dates, every row with its own id", () => {
    const draft = draftOf({ STEM: ["2026-09-18", "2026-09-19"], Research: ["2026-09-18"] });
    expect(draft.STEM.map((row) => row.value)).toEqual(["2026-09-18", "2026-09-19"]);
    expect(draft.Research.map((row) => row.value)).toEqual(["2026-09-18"]);
    expect(new Set([...draft.STEM, ...draft.Research].map((row) => row.id)).size).toBe(3);
  });
});

describe("emptyRow", () => {
  it("is empty, with an id no row of either Stream has", () => {
    const draft = draftOf({ STEM: ["2026-09-18"], Research: ["2026-09-18", "2026-09-19"] });
    const row = emptyRow(draft);
    expect(row.value).toBe("");
    expect([...draft.STEM, ...draft.Research].map(({ id }) => id)).not.toContain(row.id);
    expect(emptyRow({ STEM: [], Research: [] })).toEqual({ id: 0, value: "" });
  });
});

describe("repeatedDates", () => {
  it("names every row after the first with the same date, and never an empty one", () => {
    expect(repeatedDates(rows("2026-09-18", "2026-09-19"))).toEqual(new Set());
    expect(repeatedDates(rows("2026-09-18", "", "2026-09-18", "", "2026-09-18"))).toEqual(
      new Set([2, 4]),
    );
  });
});

describe("datesToSave", () => {
  it("sends both Streams' dates and leaves out empty inputs", () => {
    expect(
      datesToSave({ STEM: rows("2026-09-19", "", "2026-09-18"), Research: rows("2026-09-18") }),
    ).toEqual([
      { stream: "STEM", heldOn: "2026-09-19" },
      { stream: "STEM", heldOn: "2026-09-18" },
      { stream: "Research", heldOn: "2026-09-18" },
    ]);
  });

  it("sends an empty list when every date is removed", () => {
    expect(datesToSave({ STEM: [], Research: rows("") })).toEqual([]);
  });
});

describe("refusalOf", () => {
  it("has a sentence for every refusal and none for a save", () => {
    expect(refusalOf({ outcome: "saved" })).toBeNull();
    expect(refusalOf({ outcome: "no-such-school" })).toContain("Sekolah ini sudah tidak ada");
    expect(refusalOf({ outcome: "invalid-date" })).toContain("tidak dikenali");
  });
});

describe("one Stream's section", () => {
  const render = (dates: DraftDate[]) =>
    renderToStaticMarkup(
      <StreamDates
        stream="Research"
        rows={dates}
        disabled={false}
        onChange={() => undefined}
        onAdd={() => undefined}
        onRemove={() => undefined}
      />,
    );

  it("is headed Riset and gives each date an input and a remove button", () => {
    const html = render(rows("2026-09-18", "2026-09-19"));
    expect(html).toContain(">Riset</h3>");
    expect(html.match(/type="date"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Tanggal Riset 2"');
    expect(html).toContain('aria-label="Hapus tanggal Riset 2"');
    expect(html).toContain("Tambah tanggal");
    expect(html).not.toContain("Tanggal ini sudah ada.");
  });

  it("says so once, beside the repeated date", () => {
    const html = render(rows("2026-09-18", "2026-09-18"));
    expect(html.match(/Tanggal ini sudah ada\./g)).toHaveLength(1);
    expect(html.indexOf("Tanggal ini sudah ada.")).toBeGreaterThan(html.indexOf("Tanggal Riset 2"));
  });
});
