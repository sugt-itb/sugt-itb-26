"use server";

import { pimpinanViewSwitch } from "-/lib/person";
import {
  landsOnDashboard,
  PIMPINAN_VIEW_COOKIE,
  PIMPINAN_VIEW_COOKIE_OPTIONS,
  PIMPINAN_VIEW_ON,
} from "-/lib/pimpinan-view";
import { cookies } from "next/headers";
import { forbidden, redirect, RedirectType } from "next/navigation";

/**
 * **Turn Tampilan Pimpinan on or off** (#624). `pathname` is the page the switch was pressed on, and
 * decides only whether turning it on stays there or lands on `/`.
 *
 * A Server Action rather than a cookie written in the browser, because changing a cookie in one makes
 * Next drop its client router cache: no page rendered for the other view is shown again, going back
 * included. The redirect replaces the page it leaves, which would only answer 403 now.
 *
 * Turning on asks for the **real** Administrator Grant. Turning off is open to anyone: it can only
 * give a Person back what they already have.
 */
export async function setPimpinanViewAction(on: boolean, pathname: string): Promise<void> {
  if (!on) {
    (await cookies()).delete(PIMPINAN_VIEW_COOKIE);
    return;
  }

  if (!(await pimpinanViewSwitch()).available) forbidden();
  (await cookies()).set(PIMPINAN_VIEW_COOKIE, PIMPINAN_VIEW_ON, PIMPINAN_VIEW_COOKIE_OPTIONS);
  if (landsOnDashboard(pathname)) redirect("/", RedirectType.replace);
}
