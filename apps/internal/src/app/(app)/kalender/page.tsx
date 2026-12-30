import { requirePerson } from "-/lib/person";
import { kalenderData } from "@sugt/db/queries";
import type { Metadata } from "next";

import { KalenderCalendar } from "./kalender-calendar";
import { deriveKalender } from "./kalender-derive";

export const metadata: Metadata = { title: "Kalender" };

/**
 * **Kalender** — a dedicated, full-width month view of which School has what on which day: the
 * Sessions that are not cancelled, and each School's Pretest and Posttest days (#627, ADR-0068). Each
 * day shows one neutral pill per activity; clicking a day opens a detail panel (a right-side aside on
 * desktop, a bottom drawer on mobile) listing each one with its label, its time and, for a Session, a
 * link to its page.
 *
 * **`force-dynamic`** so the rows are re-read on every visit and refresh: a Session moved or cancelled
 * a moment ago is right on the next one.
 *
 * Reading is open to any signed-in Person, so the page calls `requirePerson()` for the caller the
 * query takes and makes no Grant decision. `today` is the **WIB** calendar date — the
 * Programme's zone — so the grid seeds and highlights on the same day the rest of the app turns over
 * on.
 *
 * **On desktop (`lg+`) this page is fit-to-viewport, which diverges from the app-wide pattern**
 * (#278): every other internal page is `flex min-h-full flex-col` and scrolls at the document level,
 * but here the page root clamps to `h-dvh` and hides its own overflow, so the calendar grid and the
 * detail panel each scroll *internally* and the document never moves. It carries no page header — the
 * sidebar/drawer already marks the active page — to reclaim the vertical space the full-height grid
 * needs. Mobile (`< lg`) is unchanged: stacked, natural height, document scroll, bottom drawer. The
 * trade-off is CSS-only and reversible, so it lives here rather than in an ADR.
 */
export const dynamic = "force-dynamic";

export default async function Page() {
  const caller = await requirePerson();
  // `en-CA` formats as `YYYY-MM-DD`; `Asia/Jakarta` pins it to WIB so the grid seeds the right month.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const schedule = deriveKalender(await kalenderData(caller));

  return (
    // No page header — item 1 of #278 reclaims the vertical space. `lg:h-dvh` + `lg:overflow-hidden`
    // is the desktop fit-to-viewport anchor (`lg:min-h-0` neutralises the mobile `min-h-full` there);
    // below `lg` this stays a plain document-scrolling column.
    <div className="flex min-h-full flex-col px-4 py-6 sm:px-7 lg:h-dvh lg:min-h-0 lg:overflow-hidden">
      <KalenderCalendar
        schedule={schedule}
        today={today}
      />
    </div>
  );
}
