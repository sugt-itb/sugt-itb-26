import { sidebarItems } from "-/components/sidebar-items";
import { canViewDashboard, canViewKeuangan, hasGrant, type Person } from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { describe, expect, it } from "vitest";

/**
 * **The sidebar's links, in order, per viewer** (#353). Pure over three booleans and a Role — no DB,
 * nothing mounted. The inputs come from the real `hasGrant` / `canViewDashboard`, exactly as the shell
 * computes them, so each row is the sidebar a Person with that Role and those Grants actually sees.
 */

function hrefsFor(role: Role, grants: Grant[]) {
  const person: Person = { id: "p", fullName: "P", email: "p@example.com", role, grants };
  return sidebarItems({
    role,
    canEditDaring: hasGrant(person, "Daring Editor"),
    canViewDashboard: canViewDashboard(person),
    canViewKeuangan: canViewKeuangan(person),
    canAdminister: hasGrant(person, "Administrator"),
    driveNeedsAttention: false,
  }).map((item) => item.href);
}

const FULL = [
  "/",
  "/kalender",
  "/pretest",
  "/posttest",
  "/pendamping",
  "/perjadin",
  "/sesi-daring",
  "/feedback",
  "/cerita",
  "/sekolah",
  "/kelompok-sekolah",
];

describe("sidebarItems", () => {
  /** `FULL` with Keuangan in its place, right after Pendamping and before Perjadin (#550). */
  const WITH_KEUANGAN = FULL.flatMap((href) =>
    href === "/pendamping" ? [href, "/keuangan"] : [href],
  );

  it("gives a Staff Administrator every link, Keuangan after Pendamping, and Orang, Log then Pengaturan last", () => {
    const ADMIN = [...WITH_KEUANGAN, "/orang", "/log", "/pengaturan"];
    expect(hrefsFor("Staff", ["Administrator"])).toEqual(ADMIN);
    expect(hrefsFor("Staff", ["Administrator", "Dashboard Viewer"])).toEqual(ADMIN);
  });

  it("keeps Keuangan in its place when Pendamping moves to the top for a Keuangan-only Staff", () => {
    expect(hrefsFor("Staff", ["Keuangan"])).toEqual([
      "/pendamping",
      "/kalender",
      "/keuangan",
      "/perjadin",
      "/sesi-daring",
      "/feedback",
      "/cerita",
      "/sekolah",
      "/kelompok-sekolah",
    ]);
  });

  it("shows Keuangan to a Keuangan holder with the Dashboard, after Pendamping", () => {
    expect(hrefsFor("Staff", ["Keuangan", "Dashboard Viewer"])).toEqual([
      "/",
      "/kalender",
      "/pendamping",
      "/keuangan",
      "/perjadin",
      "/sesi-daring",
      "/feedback",
      "/cerita",
      "/sekolah",
      "/kelompok-sekolah",
    ]);
  });

  it("shows no Keuangan link to Staff without the Grant", () => {
    for (const grants of [
      [],
      ["Perjadin Editor"],
      ["Daring Editor"],
      ["Dashboard Editor", "Dashboard Viewer"],
    ] as const) {
      expect(hrefsFor("Staff", [...grants])).not.toContain("/keuangan");
    }
  });

  it("shows Orang to an Administrator only: not to any other Grant, nor to a Pimpinan (#488)", () => {
    expect(hrefsFor("Staff", ["Administrator"])).toContain("/orang");
    for (const grants of [
      [],
      ["Perjadin Editor"],
      ["Daring Editor", "Dashboard Editor", "Dashboard Viewer"],
    ] as const) {
      expect(hrefsFor("Staff", [...grants])).not.toContain("/orang");
    }
    expect(hrefsFor("Pimpinan", [])).not.toContain("/orang");
  });

  it("gives a Staff Daring Editor who reads the Dashboard every link but Orang, Log and Pengaturan", () => {
    expect(hrefsFor("Staff", ["Daring Editor", "Dashboard Viewer"])).toEqual(FULL);
    expect(hrefsFor("Staff", ["Daring Editor", "Dashboard Editor"])).toEqual(FULL);
  });

  it("puts Pendamping first for a Staff holding only Daring Editor, Pretest and Posttest kept (ADR-0052)", () => {
    expect(hrefsFor("Staff", ["Daring Editor"])).toEqual([
      "/pendamping",
      "/kalender",
      "/pretest",
      "/posttest",
      "/perjadin",
      "/sesi-daring",
      "/feedback",
      "/cerita",
      "/sekolah",
      "/kelompok-sekolah",
    ]);
  });

  it("puts Pendamping first, with no Dashboard, Pretest or Posttest, for a Staff holding only Perjadin Editor (ADR-0052)", () => {
    expect(hrefsFor("Staff", ["Perjadin Editor"])).toEqual(hrefsFor("Staff", []));
  });

  it("drops only Pretest and Posttest for a Staff Dashboard Viewer, and for a Dashboard Editor", () => {
    expect(hrefsFor("Staff", ["Dashboard Editor"])).toEqual(
      hrefsFor("Staff", ["Dashboard Viewer"]),
    );
    expect(hrefsFor("Staff", ["Dashboard Viewer"])).toEqual([
      "/",
      "/kalender",
      "/pendamping",
      "/perjadin",
      "/sesi-daring",
      "/feedback",
      "/cerita",
      "/sekolah",
      "/kelompok-sekolah",
    ]);
  });

  it("puts Pendamping first for a grant-less Staff, who cannot see the Dashboard", () => {
    expect(hrefsFor("Staff", [])).toEqual([
      "/pendamping",
      "/kalender",
      "/perjadin",
      "/sesi-daring",
      "/feedback",
      "/cerita",
      "/sekolah",
      "/kelompok-sekolah",
    ]);
  });

  it("gives a Pimpinan the Dashboard first, Keuangan by Role, and no Staff-only or Grant-gated links", () => {
    expect(hrefsFor("Pimpinan", [])).toEqual([
      "/",
      "/kalender",
      "/keuangan",
      "/perjadin",
      "/sesi-daring",
      "/feedback",
      "/sekolah",
      "/kelompok-sekolah",
    ]);
  });

  it("labels the Posttest link apart from the Pretest one above it (#578)", () => {
    const labels = sidebarItems({
      role: "Staff",
      canEditDaring: true,
      canViewDashboard: true,
      canViewKeuangan: false,
      canAdminister: false,
      driveNeedsAttention: false,
    }).map((item) => [item.href, item.label]);
    expect(labels.slice(2, 4)).toEqual([
      ["/pretest", "Pretest"],
      ["/posttest", "Posttest"],
    ]);
  });

  it("badges Pengaturan, and nothing else, while Drive needs an Administrator", () => {
    const admin: Person = {
      id: "p",
      fullName: "P",
      email: "p@example.com",
      role: "Staff",
      grants: ["Administrator"],
    };
    const items = (driveNeedsAttention: boolean) =>
      sidebarItems({
        role: "Staff",
        canEditDaring: true,
        canViewDashboard: true,
        canViewKeuangan: true,
        canAdminister: hasGrant(admin, "Administrator"),
        driveNeedsAttention,
      });

    expect(
      items(true)
        .filter((item) => item.badge)
        .map((item) => item.href),
    ).toEqual(["/pengaturan"]);
    expect(items(false).some((item) => item.badge)).toBe(false);
  });
});
