import { deriveKalender } from "-/app/(app)/kalender/kalender-derive";
import type { KalenderAssessmentDate, KalenderSession } from "@sugt/db/queries";
import { describe, expect, it } from "vitest";

/**
 * **The fold behind `/kalender`** (#627, ADR-0068): rows in, each day's entries out. Pure, so it is
 * driven here by hand-built rows with neither Postgres nor a browser.
 */
const DAY = "2026-12-04";

function sesi(row: Partial<KalenderSession>): KalenderSession {
  return {
    id: "s1",
    schoolName: "SMA Satu",
    mode: "offline",
    heldOn: DAY,
    startsAt: "09:00:00",
    endsAt: null,
    timeZone: "WIB",
    ...row,
  };
}

function test(row: Partial<KalenderAssessmentDate>): KalenderAssessmentDate {
  return {
    schoolId: "a",
    schoolName: "SMA Satu",
    kind: "pretest",
    stream: "STEM",
    heldOn: DAY,
    ...row,
  };
}

const derive = (sessions: KalenderSession[], assessmentDates: KalenderAssessmentDate[] = []) =>
  deriveKalender({ sessions, assessmentDates });

describe("a Session's entry", () => {
  it("is labelled by its mode and links to that mode's page", () => {
    const [luring, daring] = derive([
      sesi({ id: "off" }),
      sesi({ id: "on", mode: "online", startsAt: "20:00:00", endsAt: "22:15:00" }),
    ])[DAY]!;

    expect(luring).toMatchObject({
      schoolName: "SMA Satu",
      label: "Sesi luring",
      time: "09:00 WIB",
      href: "/sesi/off",
    });
    expect(daring).toMatchObject({
      schoolName: "SMA Satu",
      label: "Sesi daring",
      time: "20:00–22:15 WIB",
      href: "/sesi-daring/on",
    });
  });

  it("shows an offline time in the School's zone with its WIB equivalent", () => {
    expect(derive([sesi({ timeZone: "WIT" })])[DAY]![0]!.time).toBe("09:00 WIT · 07:00 WIB");
  });

  it("shows an online Session with no end time by its start alone", () => {
    const online = sesi({ mode: "online", startsAt: "20:00:00", endsAt: null });
    expect(derive([online])[DAY]![0]!.time).toBe("20:00 WIB");
  });
});

describe("a test's entry", () => {
  it("names the kind and the Stream, with no time and no link", () => {
    const labels = (row: Partial<KalenderAssessmentDate>) => derive([], [test(row)])[DAY];
    expect(labels({ stream: "STEM" })).toEqual([
      expect.objectContaining({
        schoolName: "SMA Satu",
        label: "Pretest STEM",
        time: null,
        href: null,
      }),
    ]);
    expect(labels({ stream: "Research" })![0]!.label).toBe("Pretest Riset");
    expect(labels({ kind: "posttest", stream: "Research" })![0]!.label).toBe("Posttest Riset");
  });

  it("merges STEM and Riset on one day, whichever comes first, and only for one School and kind", () => {
    const days = derive(
      [],
      [
        test({ stream: "Research" }),
        test({ stream: "STEM" }),
        test({ kind: "posttest", stream: "STEM" }),
        test({ kind: "posttest", stream: "Research" }),
        test({ schoolId: "b", schoolName: "SMA Dua", stream: "Research" }),
        test({ schoolId: "b", schoolName: "SMA Dua", stream: "STEM", heldOn: "2026-12-05" }),
      ],
    );

    expect(days[DAY]!.map((entry) => `${entry.schoolName}: ${entry.label}`)).toEqual([
      "SMA Dua: Pretest Riset",
      "SMA Satu: Pretest STEM dan Riset",
      "SMA Satu: Posttest STEM dan Riset",
    ]);
    expect(days["2026-12-05"]!.map((entry) => entry.label)).toEqual(["Pretest STEM"]);
  });

  it("keeps two Schools of one name apart", () => {
    const days = derive([], [test({}), test({ schoolId: "b", stream: "Research" })]);
    expect(days[DAY]!.map((entry) => entry.label)).toEqual(["Pretest STEM", "Pretest Riset"]);
  });
});

describe("a day", () => {
  it("lists Pretest, then Posttest, then Sessions by when they actually start", () => {
    const days = derive(
      [
        sesi({ id: "wib-0800", schoolName: "A", startsAt: "08:00:00" }),
        // 07:30 WIB, so it starts before the one above.
        sesi({ id: "wit-0930", schoolName: "B", startsAt: "09:30:00", timeZone: "WIT" }),
        sesi({ id: "wib-0030", schoolName: "C", startsAt: "00:30:00" }),
        // 22:30 WIB the evening before: earliest of all, not latest.
        sesi({ id: "wit-0030", schoolName: "D", startsAt: "00:30:00", timeZone: "WIT" }),
      ],
      [test({ kind: "posttest", schoolName: "A" }), test({ kind: "pretest", schoolName: "Z" })],
    );

    expect(days[DAY]!.map((entry) => entry.href ?? entry.label)).toEqual([
      "Pretest STEM",
      "Posttest STEM",
      "/sesi/wit-0030",
      "/sesi/wib-0030",
      "/sesi/wit-0930",
      "/sesi/wib-0800",
    ]);
  });

  it("breaks a tie by School name, then by id", () => {
    const days = derive([
      sesi({ id: "3", schoolName: "SMA Dua" }),
      sesi({ id: "2", schoolName: "SMA Dua" }),
      sesi({ id: "1", schoolName: "SMA Satu" }),
    ]);
    expect(days[DAY]!.map((entry) => entry.href)).toEqual(["/sesi/2", "/sesi/3", "/sesi/1"]);
  });

  it("gives a School with two activities two entries, each with its own key", () => {
    const entries = derive([sesi({})], [test({})])[DAY]!;
    expect(entries.map((entry) => entry.schoolName)).toEqual(["SMA Satu", "SMA Satu"]);
    expect(new Set(entries.map((entry) => entry.key)).size).toBe(2);
  });

  it("is absent when nothing happens on it", () => {
    expect(derive([])).toEqual({});
  });
});
