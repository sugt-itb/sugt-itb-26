import { sidebarItems } from "-/components/sidebar-items";
import {
  clearPimpinanViewCookie,
  landsOnDashboard,
  parsePimpinanView,
  PIMPINAN_VIEW_COOKIE,
  pimpinanView,
} from "-/lib/pimpinan-view";
import { canViewDashboard, canViewKeuangan, hasGrant, type Person } from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { describe, expect, it } from "vitest";

/**
 * **Tampilan Pimpinan, by value** (#624): the cookie, who the view applies to, and where turning it on
 * lands. Pure — no DB, no request. `pimpinan-view-request.test.tsx` drives the same rule through the
 * real Person resolution and the Server Action.
 */

const personWith = (role: Role, grants: Grant[]): Person => ({
  id: "p-1",
  fullName: "Rina Nurhayati",
  email: "rina@ditsama.itb.ac.id",
  role,
  grants,
});

const viewOf = (person: Person, cookie: string | undefined) =>
  pimpinanView(person, hasGrant(person, "Administrator"), cookie);

describe("parsePimpinanView", () => {
  it("is on only for the exact value", () => {
    expect(parsePimpinanView("on")).toBe(true);
    for (const value of [undefined, "", "On", " on", "on ", "true", "1", "off"]) {
      expect(parsePimpinanView(value), String(value)).toBe(false);
    }
  });
});

describe("clearPimpinanViewCookie", () => {
  it("expires the cookie at the path it was set on", () => {
    const [pair, ...attributes] = clearPimpinanViewCookie().split("; ");
    expect(pair).toBe(`${PIMPINAN_VIEW_COOKIE}=`);
    expect(attributes).toContain("path=/");
    expect(attributes).toContain("max-age=0");
  });
});

describe("pimpinanView", () => {
  it("reads an Administrator as a Pimpinan holding no Grant, and still themselves", () => {
    const view = viewOf(personWith("Staff", ["Administrator", "Keuangan"]), "on");

    expect(view).toEqual({
      person: {
        id: "p-1",
        fullName: "Rina Nurhayati",
        email: "rina@ditsama.itb.ac.id",
        role: "Pimpinan",
        grants: [],
      },
      available: true,
      on: true,
    });
  });

  it("leaves an Administrator as they are while it is off, and offers the switch", () => {
    const administrator = personWith("Staff", ["Administrator"]);
    expect(viewOf(administrator, undefined)).toEqual({
      person: administrator,
      available: true,
      on: false,
    });
  });

  it("ignores the cookie for everyone else", () => {
    for (const person of [
      personWith("Pimpinan", []),
      personWith("Staff", []),
      personWith("Staff", [
        "Perjadin Editor",
        "Daring Editor",
        "Dashboard Editor",
        "Dashboard Viewer",
        "Keuangan",
      ]),
    ]) {
      expect(viewOf(person, "on")).toEqual({ person, available: false, on: false });
    }
  });
});

describe("landsOnDashboard", () => {
  it("is true for every page a Pimpinan cannot open", () => {
    for (const path of [
      "/pendamping",
      "/pretest",
      "/posttest",
      "/orang",
      "/log",
      "/pengaturan",
      "/perjadin/baru",
      "/perjadin/pengaturan",
      "/sesi-daring/baru",
    ]) {
      expect(landsOnDashboard(path), path).toBe(true);
    }
  });

  it("is false for every page a Pimpinan can open", () => {
    const id = "5e5510a0-0000-4000-8000-000000000000";
    for (const path of [
      "/",
      "/kalender",
      "/keuangan",
      "/perjadin",
      `/perjadin/${id}`,
      `/perjadin/${id}/laporan`,
      "/sesi-daring",
      `/sesi-daring/${id}`,
      `/sesi/${id}`,
      "/feedback",
      "/sekolah",
      "/sekolah/sman-1-bontang",
      "/kelompok-sekolah",
    ]) {
      expect(landsOnDashboard(path), path).toBe(false);
    }
  });
});

describe("the sidebar while the view is on", () => {
  const hrefsFor = (person: Person) =>
    sidebarItems({
      role: person.role,
      canEditDaring: hasGrant(person, "Daring Editor"),
      canViewDashboard: canViewDashboard(person),
      canViewKeuangan: canViewKeuangan(person),
      canAdminister: hasGrant(person, "Administrator"),
      driveNeedsAttention: false,
    }).map((item) => item.href);

  it("has a real Pimpinan's links, in the same order", () => {
    const { person } = viewOf(personWith("Staff", ["Administrator"]), "on");
    expect(hrefsFor(person)).toEqual([
      "/",
      "/kalender",
      "/keuangan",
      "/perjadin",
      "/sesi-daring",
      "/feedback",
      "/sekolah",
      "/kelompok-sekolah",
    ]);
    expect(hrefsFor(person)).toEqual(hrefsFor(personWith("Pimpinan", [])));
  });
});
