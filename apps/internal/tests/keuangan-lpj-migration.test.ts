import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  applyRemainingMigrations,
  scratchDatabaseThrough,
  withClient,
} from "./support/scratch-database";

/**
 * **`/keuangan` moves to the LPJ workbook** (#600, ADR-0066): the migration drops
 * `keuangan_source.gid`, since tabs are now found by name, and deletes the stored row, which pointed at the old Block B copy
 * the new reader cannot read. After it, `/keuangan` says the source is not set until an Administrator
 * sets the LPJ copy. Made-up ids only: the repo is public.
 */

const scratch = scratchDatabaseThrough("0061_session_material");

const ANI = randomUUID();

describe("the LPJ workbook source migration", () => {
  it("deletes the Block B row and drops the gid, still holding at most one source", async () => {
    await withClient(
      scratch.url,
      (sql) => sql`
        insert into person (id, full_name, email, role)
        values (${ANI}, 'Ani', 'ani@itb.ac.id', 'Staff')`,
    );
    await withClient(
      scratch.url,
      (sql) => sql`
        insert into keuangan_source (url, sheet_id, gid, set_by_person_id)
        values ('https://docs.google.com/spreadsheets/d/made-up-old/edit#gid=7', 'made-up-old', '7',
                ${ANI})`,
    );

    await applyRemainingMigrations(scratch.url);

    await expect(
      withClient(scratch.url, (sql) => sql`select * from keuangan_source`),
    ).resolves.toHaveLength(0);
    const columns = await withClient(
      scratch.url,
      (sql) => sql<{ column_name: string }[]>`
        select column_name from information_schema.columns
        where table_name = 'keuangan_source' order by column_name`,
    );
    expect(columns.map((column) => column.column_name)).toEqual([
      "set_by_person_id",
      "sheet_id",
      "singleton",
      "updated_at",
      "url",
    ]);

    const insert = () =>
      withClient(
        scratch.url,
        (sql) => sql`
          insert into keuangan_source (url, sheet_id, set_by_person_id)
          values ('https://docs.google.com/spreadsheets/d/made-up-new/edit', 'made-up-new', ${ANI})`,
      );
    await insert();
    await expect(insert()).rejects.toMatchObject({ constraint_name: "keuangan_source_pkey" });
  });
});
