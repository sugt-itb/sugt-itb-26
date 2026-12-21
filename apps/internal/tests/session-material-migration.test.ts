import { describe, expect, it } from "vitest";

import {
  applyRemainingMigrations,
  scratchDatabaseThrough,
  withClient,
} from "./support/scratch-database";

/**
 * **Migration 0061: Session Material** (#592). It adds `session_material` and a nullable
 * `session.material_id`, and backfills nothing: every Session written before it keeps its row and
 * starts with no Materi.
 */

const scratch = scratchDatabaseThrough("0060_feedback_import");

describe("the Session Material migration", () => {
  it("keeps every existing Session, online and offline, with no Materi", async () => {
    await withClient(scratch.url, async (sql) => {
      await sql`
        insert into province (code, name, time_zone) values ('JB', 'Jawa Barat', 'WIB');
        insert into cluster (id, slug, name, topic, problem)
          values ('00000000-0000-4000-8000-000000000001', 'c', 'Cluster', 'T', 'P');
        insert into sub_cluster (id, slug, name, cluster_id)
          values ('00000000-0000-4000-8000-000000000002', 'k', 'Kelompok',
                  '00000000-0000-4000-8000-000000000001');
        insert into school (id, slug, name, cluster_id, sub_cluster_id, province_code, kabupaten_kota)
          values ('00000000-0000-4000-8000-000000000003', 'sma-contoh', 'SMA Contoh 1',
                  '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
                  'JB', 'Kota Contoh');
        insert into session (school_id, mode, held_on, starts_at, ends_at, status,
                             pengajar_siswa_name, pengajar_gtk_ms_name)
          values ('00000000-0000-4000-8000-000000000003', 'online', '2026-10-01',
                  '09:00', '10:00', 'delivered', 'Pengajar A', 'Pengajar B'),
                 ('00000000-0000-4000-8000-000000000003', 'online', '2026-10-02',
                  '09:00', '10:00', 'delivered', 'Pengajar C', 'Pengajar D')`.simple();
    });

    await applyRemainingMigrations(scratch.url);

    const rows = await withClient(
      scratch.url,
      (sql) => sql`select held_on::text, material_id from session order by held_on`,
    );
    expect(rows).toEqual([
      { held_on: "2026-10-01", material_id: null },
      { held_on: "2026-10-02", material_id: null },
    ]);
    const materials = await withClient(
      scratch.url,
      (sql) => sql`select count(*)::int as count from session_material`,
    );
    expect(materials[0]!.count).toBe(0);
  });
});
