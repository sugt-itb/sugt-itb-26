import { sql } from "drizzle-orm";
import { boolean, check, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { person } from "./people";

/**
 * **Which workbook `/keuangan` reads** (ADR-0064, ADR-0066, #549, #600). One row or none, held by the
 * database the way `drive_connection` holds its own: `singleton` is the primary key and CHECKed true,
 * so a second row has nowhere to go.
 *
 * The budget itself is never stored — Finance's LPJ workbook is its source of truth, and `/keuangan`
 * reads a link-shared copy of it on every request. Only this pointer is: each fresh copy has a new
 * URL, so an Administrator pastes it on `/pengaturan` (#571), and the row is **replaced, not removed**
 * by the app. The URL as pasted and who set it are for Administrators only; the page's readers get
 * the sheet id and `updated_at`, which says how old the copy may be. Tabs are found by name, so no
 * `gid` is kept (#600 dropped it, and the Block B row with it).
 */
export const keuanganSource = pgTable(
  "keuangan_source",
  {
    singleton: boolean("singleton").primaryKey().default(true),
    url: text("url").notNull(),
    sheetId: text("sheet_id").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    setByPersonId: uuid("set_by_person_id")
      .notNull()
      .references(() => person.id),
  },
  (t) => [check("keuangan_source_singleton_check", sql`${t.singleton}`)],
);
