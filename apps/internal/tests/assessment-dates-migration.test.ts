import { readFile } from "node:fs/promises";
import path from "node:path";

import { migrationsFolder } from "@sugt/db/migrations";
import { describe, expect, it } from "vitest";

import {
  applyMigrationsThrough,
  scratchDatabaseThrough,
  withClient,
} from "./support/scratch-database";

/**
 * **Migration 0064 loads the Assessment Dates the Programme already had, once** (#626, ADR-0068).
 * Production holds the forty-seven Schools of the seed, so that is what the full load runs against.
 * The load is all or nothing: a School missing from a populated database stops it, and a database with
 * none of them — a new one, migrated before it is seeded — is left empty.
 */

const TAG = "0064_assessment_dates";
const scratch = scratchDatabaseThrough("0063_drop_story_tables");

async function seedReferenceData() {
  const seed = await readFile(
    path.join(migrationsFolder, "..", "seed", "reference-data.sql"),
    "utf8",
  );
  await withClient(scratch.url, (sql) => sql.unsafe(seed));
}

/** Drizzle reports a failed statement and carries Postgres' own message one level down. */
async function refusalOf(call: Promise<unknown>) {
  const error = await call.then(
    () => null,
    (thrown: unknown) => thrown as Error,
  );
  return error && `${error.message}\n${(error.cause as Error | undefined)?.message ?? ""}`;
}

// Seeding and migrating a real database runs past vitest's default 5 s while the whole suite is running.
describe("0064_assessment_dates", { timeout: 30_000 }, () => {
  it("loads all 199 dates when the forty-seven Schools are there", async () => {
    await seedReferenceData();
    await applyMigrationsThrough(scratch.url, TAG);

    await withClient(scratch.url, async (sql) => {
      expect([
        ...(await sql`
          select kind, stream, count(*)::int as dates, count(distinct school_id)::int as schools
          from assessment_date group by kind, stream order by kind, stream`),
      ]).toEqual([
        { kind: "posttest", stream: "Research", dates: 48, schools: 47 },
        { kind: "posttest", stream: "STEM", dates: 48, schools: 47 },
        { kind: "pretest", stream: "Research", dates: 52, schools: 47 },
        { kind: "pretest", stream: "STEM", dates: 51, schools: 47 },
      ]);

      const datesOf = async (slug: string) =>
        (
          await sql<{ line: string }[]>`
            select d.kind || ' ' || d.stream || ' ' || d.held_on as line
            from assessment_date d join school s on s.id = d.school_id
            where s.slug = ${slug} order by d.kind desc, d.stream desc, d.held_on`
        ).map((row) => row.line);

      // The one School whose two Streams sit their Pretest on different days.
      expect(await datesOf("sma-negeri-3-semarang")).toEqual([
        "pretest STEM 2026-09-22",
        "pretest Research 2026-09-18",
        "posttest STEM 2026-12-11",
        "posttest Research 2026-12-11",
      ]);
      // The two Schools whose names in the source file differ from the app's.
      expect(await datesOf("sma-pribadi-bandung")).toEqual([
        "pretest STEM 2026-09-23",
        "pretest Research 2026-09-23",
        "posttest STEM 2026-12-04",
        "posttest Research 2026-12-04",
      ]);
      expect(await datesOf("sma-taruna-nusantara")).toEqual([
        "pretest STEM 2026-09-18",
        "pretest Research 2026-09-18",
        "posttest STEM 2026-12-04",
        "posttest Research 2026-12-04",
      ]);
      // Two dates in one cell of the source are two rows.
      expect(await datesOf("smas-unggul-del")).toEqual([
        "pretest STEM 2026-09-20",
        "pretest Research 2026-09-20",
        "pretest Research 2026-09-22",
        "posttest STEM 2026-11-30",
        "posttest Research 2026-11-30",
      ]);
    });
  });

  it("fails naming the missing Schools, and leaves nothing behind", async () => {
    await seedReferenceData();
    await withClient(
      scratch.url,
      (sql) => sql`delete from school where slug in ('sma-averos', 'man-4-jakarta')`,
    );

    const refusal = await refusalOf(applyMigrationsThrough(scratch.url, TAG));
    expect(refusal).toContain("man-4-jakarta, sma-averos");
    expect(refusal).not.toContain("sma-semesta,");

    await withClient(scratch.url, async (sql) => {
      expect([...(await sql`select to_regclass('public.assessment_date') as t`)]).toEqual([
        { t: null },
      ]);
    });
  });

  it("loads nothing, and succeeds, when none of the Schools exist", async () => {
    await applyMigrationsThrough(scratch.url, TAG);
    await withClient(scratch.url, async (sql) => {
      expect([...(await sql`select count(*)::int as n from assessment_date`)]).toEqual([{ n: 0 }]);
    });
  });
});
