import {
  formatSessionStartTime,
  formatSessionStartTimeWithWib,
  formatWallClockTime,
  sessionStartInWibMinutes,
} from "@sugt/domain";
import { describe, expect, it } from "vitest";

/**
 * A Session's start time is local to the School, in the School's Time Zone. The formatter
 * is pure arithmetic on fixed offsets — WIB +7, WITA +8, WIT +9, no daylight saving
 * anywhere in Indonesia — so the one case worth pinning is the WIB equivalent crossing
 * midnight, which a naive subtraction gets wrong.
 */
describe("formatSessionStartTime", () => {
  it("renders the local time and zone, dropping seconds", () => {
    expect(formatSessionStartTime("09:00", "WIT")).toBe("09:00 WIT");
    expect(formatSessionStartTime("09:00:00", "WITA")).toBe("09:00 WITA");
    expect(formatSessionStartTime("14:30:00", "WIB")).toBe("14:30 WIB");
  });

  it("rejects a value that is not a time", () => {
    expect(() => formatSessionStartTime("9am", "WIB")).toThrow();
    expect(() => formatSessionStartTime("25:00", "WIB")).toThrow();
    expect(() => formatSessionStartTime("09:60", "WIB")).toThrow();
  });
});

/** The bare `HH:MM` a table cell shows when its header already names the zone (#344). */
describe("formatWallClockTime", () => {
  it("renders HH:MM with no zone, dropping seconds", () => {
    expect(formatWallClockTime("09:00:00")).toBe("09:00");
    expect(formatWallClockTime("14:30")).toBe("14:30");
  });

  it("rejects a value that is not a time", () => {
    expect(() => formatWallClockTime("9am")).toThrow();
  });
});

describe("formatSessionStartTimeWithWib", () => {
  it("appends the WIB equivalent off the fixed offsets", () => {
    expect(formatSessionStartTimeWithWib("09:00", "WIT")).toBe("09:00 WIT · 07:00 WIB");
    expect(formatSessionStartTimeWithWib("09:00", "WITA")).toBe("09:00 WITA · 08:00 WIB");
  });

  it("shows no equivalent on WIB, where it would only repeat itself", () => {
    expect(formatSessionStartTimeWithWib("09:00", "WIB")).toBe("09:00 WIB");
  });

  it("wraps across midnight — 00:30 WIT is 22:30 WIB the day before", () => {
    expect(formatSessionStartTimeWithWib("00:30", "WIT")).toBe("00:30 WIT · 22:30 WIB");
    expect(formatSessionStartTimeWithWib("01:00", "WITA")).toBe("01:00 WITA · 00:00 WIB");
  });
});

/** What the Kalender orders a day by (#627): a moment, so unlike the text above it never wraps. */
describe("sessionStartInWibMinutes", () => {
  it("counts from midnight WIB on the Session's own date", () => {
    expect(sessionStartInWibMinutes("07:30:00", "WIB")).toBe(450);
    expect(sessionStartInWibMinutes("09:30:00", "WIT")).toBe(450);
  });

  it("goes below zero for a start that is still the day before in WIB", () => {
    expect(sessionStartInWibMinutes("00:30", "WIT")).toBe(-90);
  });
});
