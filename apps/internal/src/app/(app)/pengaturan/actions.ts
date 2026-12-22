"use server";

import { randomBytes } from "node:crypto";

import { checkDriveConnection, type DriveCheckReport } from "-/lib/drive/check";
import { DRIVE_STATE_COOKIE } from "-/lib/drive/connect";
import { DRIVE_CALLBACK_PATH, driveAuthorizationUrl } from "-/lib/drive/google";
import { keuanganSourceFromUrl } from "-/lib/keuangan/source";
import { fetchLpjWorkbook, readTabs } from "-/lib/keuangan/workbook";
import { requirePerson } from "-/lib/person";
import { staffSurface } from "-/lib/staff-surface";
import {
  deleteSessionMaterial,
  renameSessionMaterial,
  requireGrant,
  setKeuanganSource,
  type DeleteSessionMaterialResult,
  type RenameSessionMaterialResult,
} from "@sugt/db/queries";
import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/**
 * **Hubungkan Google Drive** / **Hubungkan ulang** (#372). Re-checks Administrator on the server —
 * the page's own check does not run before a Server Action — then sends the browser to Google's
 * consent screen with a fresh `state`.
 *
 * The `state` rides in an httpOnly, Secure, SameSite=Lax cookie scoped to the callback path, for ten
 * minutes. Lax is what lets it come back on Google's top-level redirect to the callback.
 */
export async function connectDriveAction(): Promise<never> {
  const person = await requirePerson();
  await staffSurface(async () => requireGrant(person, "Administrator"));

  const state = randomBytes(32).toString("base64url");
  (await cookies()).set(DRIVE_STATE_COOKIE, state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 10 * 60,
    path: DRIVE_CALLBACK_PATH,
  });
  // Google's consent screen is off-site, so typed routes has no entry for it.
  redirect(driveAuthorizationUrl(state) as Route);
}

/**
 * **Periksa koneksi** (#375): refresh the token, check the four fixed folders, check that no
 * link-sharing reaches the root or `_staging`, and sweep the unsynced transactions — bounded per press
 * (`checkDriveConnection`). Administrator only, re-checked here.
 *
 * It can change what every page shows — a refused token marks the connection broken, and the sweep
 * clears "belum tersinkron" markers — so the whole signed-in tree is revalidated, the sidebar's badge
 * included.
 */
export async function checkDriveConnectionAction(): Promise<DriveCheckReport> {
  const person = await requirePerson();
  await staffSurface(async () => requireGrant(person, "Administrator"));

  const report = await checkDriveConnection(person);
  revalidatePath("/", "layout");
  return report;
}

/** One tab a save read cleanly: its sheet name and how many rows it holds. */
export type KeuanganTabRead = { sheet: string; rowCount: number };

/** What saving the Keuangan source answered: each tab read, or why not. */
export type KeuanganSourceSaveResult =
  | { ok: true; tabs: KeuanganTabRead[] }
  | { ok: false; detail: string };

/**
 * **Simpan** on the Keuangan source card (#571, #600, ADR-0066). Administrator only, re-checked here:
 * the page's gate does not run before a Server Action. Then, in order, and stopping at the first
 * failure:
 *
 * 1. `keuanganSourceFromUrl` reads the spreadsheet id out of the pasted text, refusing anything that
 *    is not a Google Sheets address — before any fetch. A `gid` in it is ignored.
 * 2. `fetchLpjWorkbook` reads the whole workbook, from the export URL it builds out of the id alone,
 *    so the pasted text is never fetched and this cannot be aimed at another address. **Every tab the
 *    app reads** must read cleanly; the first that does not is named with its reason.
 * 3. Only then `setKeuanganSource` stores the pasted address, the id, the time and the caller.
 *
 * A failure stores nothing, so the previous source stays, and answers the reader's **detailed** reason
 * — the tab and the row or column at fault — not the generic sentence `/keuangan` shows.
 */
export async function setKeuanganSourceAction(text: string): Promise<KeuanganSourceSaveResult> {
  const person = await requirePerson();
  await staffSurface(async () => requireGrant(person, "Administrator"));

  const source = keuanganSourceFromUrl(text);
  if (!source.ok) return { ok: false, detail: source.detail };

  const read = await fetchLpjWorkbook(source);
  if (!read.ok) return { ok: false, detail: read.detail };

  const tabs: KeuanganTabRead[] = [];
  for (const { sheet, result } of readTabs(read.workbook)) {
    if (!result.ok) return { ok: false, detail: `Tab "${sheet}": ${result.detail}` };
    tabs.push({ sheet, rowCount: result.rowCount });
  }

  await staffSurface(async () =>
    setKeuanganSource(person, { url: text.trim(), sheetId: source.sheetId }),
  );
  revalidatePath("/pengaturan");
  revalidatePath("/keuangan");
  return { ok: true, tabs };
}

/**
 * **Ubah** on the Materi Sesi Daring section (#594): rename one Materi. `renameSessionMaterial` holds
 * the Administrator check, since a page does not run before a Server Action. A refusal (blank, a
 * clash, gone) comes back as a value the dialog renders.
 */
export async function renameSessionMaterialAction(
  id: string,
  name: string,
): Promise<RenameSessionMaterialResult> {
  const person = await requirePerson();

  const result = await staffSurface(() => renameSessionMaterial(person, id, name));
  // A rename, or a Materi found gone, changes what the list should show; a blank or clashing name
  // changed nothing.
  if (result.outcome === "renamed" || result.outcome === "not-found") revalidatePath("/pengaturan");
  return result;
}

/**
 * **Hapus** on the Materi Sesi Daring section (#594): delete one unused Materi. A Materi in use is
 * refused with its count; the button is already disabled then, so that answer means a Session took
 * it after the page loaded. Either way the page is revalidated, so the list shows the current counts.
 */
export async function deleteSessionMaterialAction(
  id: string,
): Promise<DeleteSessionMaterialResult> {
  const person = await requirePerson();

  const result = await staffSurface(() => deleteSessionMaterial(person, id));
  revalidatePath("/pengaturan");
  return result;
}
