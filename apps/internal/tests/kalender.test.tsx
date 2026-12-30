import { DayEventList } from "-/app/(app)/_calendar/calendar-ui";
import { deriveKalender } from "-/app/(app)/kalender/kalender-derive";
import Page from "-/app/(app)/kalender/page";
import { kalenderData, setAssessmentDates, type Person } from "@sugt/db/queries";
import type { Grant, Role } from "@sugt/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addAssessmentBoxes,
  addCluster,
  addOfflineSession,
  addPerjadin,
  addPerson,
  addProvince,
  addSchool,
  addSession,
  resetDatabase,
  wibDaysFromToday,
} from "./support/fixtures";

/**
 * **`/kalender` reads the app's own data** (#627, ADR-0068): the query, and the page drawn from it.
 * The labels, times and order are `kalender-derive.test.ts`'s.
 */
let signedIn: Person;
vi.mock("-/lib/person", () => ({ requirePerson: async () => signedIn }));

function caller(role: Role, grants: Grant[] = []): Person {
  return {
    id: "00000000-0000-0000-0000-0000000000e1",
    fullName: "Orang",
    email: "orang@ditsama.itb.ac.id",
    role,
    grants,
  };
}

const TODAY = wibDaysFromToday(0);

let schoolId: string;
let perjadinId: string;

beforeEach(async () => {
  await resetDatabase();
  signedIn = caller("Staff");
  const province = await addProvince("91", "Papua", "WIT");
  const cluster = await addCluster({ slug: "klaster", name: "Klaster Satu" });
  schoolId = (
    await addSchool({
      slug: "sma-timur",
      name: "SMA Timur",
      clusterId: cluster.id,
      provinceCode: province.code,
    })
  ).id;
  const pic = await addPerson({
    fullName: "PIC",
    email: "pic@ditsama.itb.ac.id",
    role: "Staff",
  });
  perjadinId = (await addPerjadin({ picPersonId: pic.id, startsOn: TODAY, endsOn: TODAY })).id;
});

afterEach(() => vi.unstubAllGlobals());

const offline = (startsAt: string, status: "arranged" | "delivered" | "cancelled") =>
  addOfflineSession({ schoolId, perjadinId, heldOn: TODAY, startsAt, status });

describe("kalenderData", () => {
  it("returns arranged and delivered Sessions of both modes, and no cancelled one", async () => {
    const arranged = await offline("08:00", "arranged");
    const delivered = await offline("09:00", "delivered");
    await offline("10:00", "cancelled");
    const online = await addSession({
      schoolId,
      heldOn: TODAY,
      startsAt: "20:00",
      endsAt: "22:15",
      status: "delivered",
    });
    await addSession({ schoolId, heldOn: TODAY, startsAt: "15:00", status: "cancelled" });

    const { sessions } = await kalenderData(signedIn);
    const byStart = sessions.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
    const offlineRow = {
      schoolName: "SMA Timur",
      mode: "offline",
      heldOn: TODAY,
      endsAt: null,
      timeZone: "WIT",
    };
    expect(byStart).toEqual([
      { ...offlineRow, id: arranged.id, startsAt: "08:00:00" },
      { ...offlineRow, id: delivered.id, startsAt: "09:00:00" },
      // The School is on WIT; an online time is WIB wherever the School is.
      {
        id: online.id,
        schoolName: "SMA Timur",
        mode: "online",
        heldOn: TODAY,
        startsAt: "20:00:00",
        endsAt: "22:15:00",
        timeZone: "WIB",
      },
    ]);
  });

  it("returns every Assessment Date with its School's name, ticked or not", async () => {
    await setAssessmentDates(caller("Staff", ["Daring Editor"]), {
      schoolId,
      kind: "pretest",
      dates: [{ stream: "Research", heldOn: "2026-09-18" }],
    });
    const row = {
      schoolId,
      schoolName: "SMA Timur",
      kind: "pretest",
      stream: "Research",
      heldOn: "2026-09-18",
    };
    expect((await kalenderData(signedIn)).assessmentDates).toEqual([row]);
    await addAssessmentBoxes(schoolId, "pretest", 4);
    expect((await kalenderData(signedIn)).assessmentDates).toEqual([row]);
  });
});

describe("/kalender", () => {
  it.each([
    ["a Pimpinan", caller("Pimpinan")],
    ["Staff with no Grant", caller("Staff")],
  ])("opens for %s, with no request to anywhere", async (_who, person) => {
    signedIn = person;
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    await offline("09:00", "arranged");

    const html = renderToStaticMarkup(await Page());
    expect(html).toContain("SMA Timur");
    expect(fetched).not.toHaveBeenCalled();
  });

  it("counts every activity of the day, two at one School included", async () => {
    await offline("08:00", "arranged");
    await offline("09:00", "delivered");
    await offline("10:00", "cancelled");
    await setAssessmentDates(caller("Staff", ["Daring Editor"]), {
      schoolId,
      kind: "posttest",
      dates: [
        { stream: "STEM", heldOn: TODAY },
        { stream: "Research", heldOn: TODAY },
      ],
    });

    const html = renderToStaticMarkup(await Page());
    expect(html).toContain(`aria-label="${Number(TODAY.slice(8))}, 3 kegiatan"`);
    // Two pills and one behind the link on a desktop; the phone's link carries all three.
    expect(html).toContain("(+1)");
    expect(html).toContain("(+3)");
  });
});

describe("the day's list", () => {
  it("links a Session to its page and leaves a test as text", async () => {
    const session = await offline("09:00", "arranged");
    await setAssessmentDates(caller("Staff", ["Daring Editor"]), {
      schoolId,
      kind: "pretest",
      dates: [{ stream: "STEM", heldOn: TODAY }],
    });

    const events = deriveKalender(await kalenderData(signedIn))[TODAY]!;
    const html = renderToStaticMarkup(<DayEventList events={events} />);
    expect(html.match(/href="[^"]*"/g)).toEqual([`href="/sesi/${session.id}"`]);
    expect(html).toContain("Pretest STEM");
    expect(html).toContain("09:00 WIT · 07:00 WIB");
  });
});
