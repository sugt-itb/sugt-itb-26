import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  applyRemainingMigrations,
  scratchDatabaseThrough,
  withClient,
} from "./support/scratch-database";

/**
 * **Migration 0060: the Feedback Import** (#582, ADR-0065). It adds the batch table and `source` /
 * `import_id` to `participant_feedback`, makes three Ratings nullable for paper rows only, and keeps
 * every row filed before it, each of which becomes a link row with its Ratings untouched.
 */

const scratch = scratchDatabaseThrough("0059_keuangan_grant_and_source");

const PERSON = randomUUID();
const SESSION = randomUUID();

/** One Session with two link rows, as the schema stood before 0060. */
async function seedBeforeImport() {
  await withClient(scratch.url, async (sql) => {
    await sql`
      insert into person (id, full_name, email, role)
        values (${PERSON}, 'Staf Contoh', 'staf@itb.ac.id', 'Staff')`;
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
                'JB', 'Kota Contoh')`.simple();
    await sql`
      insert into session (id, school_id, mode, held_on, starts_at, ends_at, status,
                           pengajar_siswa_name, pengajar_gtk_ms_name)
        values (${SESSION}, '00000000-0000-4000-8000-000000000003', 'online', '2026-10-01',
                '09:00', '10:00', 'delivered', 'Pengajar A', 'Pengajar B')`;
    await sql`
      insert into participant_feedback
          (session_id, class_kind, name, hands_on_rbl, materials, instructor, relevance)
        values (${SESSION}, 'Student', 'Siswa Contoh', 8, 9, 7, 10),
               (${SESSION}, 'GTK', 'Guru Contoh', null, 6, 5, 4)`;
  });
}

async function insertImport(sha: string) {
  const [batch] = await withClient(
    scratch.url,
    (sql) => sql<{ id: string }[]>`
      insert into participant_feedback_import
          (session_id, participant_type, file_name, file_sha256, row_count, imported_by_person_id)
        values (${SESSION}, 'Siswa', 'rekap.xlsx', ${sha}, 1, ${PERSON})
      returning id`,
  );
  return batch!.id;
}

async function insertFeedback(columns: {
  source: string;
  importId: string | null;
  ratings: [number | null, number | null, number | null, number | null];
}) {
  const [rbl, materials, instructor, relevance] = columns.ratings;
  await withClient(
    scratch.url,
    (sql) => sql`
      insert into participant_feedback
          (session_id, class_kind, name, source, import_id,
           hands_on_rbl, materials, instructor, relevance)
        values (${SESSION}, 'Student', 'Contoh', ${columns.source}, ${columns.importId},
                ${rbl}, ${materials}, ${instructor}, ${relevance})`,
  );
}

describe("the Feedback Import migration", () => {
  it("keeps every existing row as a link row with its Ratings", async () => {
    await seedBeforeImport();
    await applyRemainingMigrations(scratch.url);

    const rows = await withClient(
      scratch.url,
      (sql) => sql`
        select name, source, import_id, hands_on_rbl, materials, instructor, relevance
        from participant_feedback order by name`,
    );
    expect(rows).toEqual([
      {
        name: "Guru Contoh",
        source: "link",
        import_id: null,
        hands_on_rbl: null,
        materials: 6,
        instructor: 5,
        relevance: 4,
      },
      {
        name: "Siswa Contoh",
        source: "link",
        import_id: null,
        hands_on_rbl: 8,
        materials: 9,
        instructor: 7,
        relevance: 10,
      },
    ]);
  });

  it("holds each new CHECK and the one-file-per-Session rule", async () => {
    await seedBeforeImport();
    await applyRemainingMigrations(scratch.url);
    const importId = await insertImport("a".repeat(64));

    await expect(insertImport("a".repeat(64))).rejects.toMatchObject({
      constraint_name: "participant_feedback_import_one_per_file",
    });
    await expect(
      withClient(
        scratch.url,
        (sql) => sql`
          insert into participant_feedback_import
              (session_id, participant_type, file_name, file_sha256, row_count, imported_by_person_id)
            values (${SESSION}, 'GTK', 'x.xlsx', 'c', 1, ${PERSON})`,
      ),
    ).rejects.toMatchObject({
      constraint_name: "participant_feedback_import_participant_type_check",
    });
    await expect(
      withClient(
        scratch.url,
        (sql) => sql`
          insert into participant_feedback_import
              (session_id, participant_type, file_name, file_sha256, row_count, imported_by_person_id)
            values (${SESSION}, 'Siswa', 'x.xlsx', 'd', 0, ${PERSON})`,
      ),
    ).rejects.toMatchObject({ constraint_name: "participant_feedback_import_row_count_check" });

    await expect(
      insertFeedback({ source: "kertas", importId, ratings: [null, 9, 9, 9] }),
    ).rejects.toMatchObject({ constraint_name: "participant_feedback_source_check" });
    await expect(
      insertFeedback({ source: "paper", importId: null, ratings: [null, 9, 9, 9] }),
    ).rejects.toMatchObject({ constraint_name: "participant_feedback_import_iff_paper_check" });
    await expect(
      insertFeedback({ source: "link", importId, ratings: [null, 9, 9, 9] }),
    ).rejects.toMatchObject({ constraint_name: "participant_feedback_import_iff_paper_check" });
    await expect(
      insertFeedback({ source: "link", importId: null, ratings: [9, 9, 9, null] }),
    ).rejects.toMatchObject({ constraint_name: "participant_feedback_link_rates_all_check" });
    await expect(
      insertFeedback({ source: "paper", importId, ratings: [null, null, null, null] }),
    ).rejects.toMatchObject({ constraint_name: "participant_feedback_paper_rates_one_check" });

    await insertFeedback({ source: "paper", importId, ratings: [7, null, null, null] });
    await insertFeedback({ source: "paper", importId, ratings: [null, null, 3, null] });

    // Deleting the batch takes its rows and only its rows.
    await withClient(
      scratch.url,
      (sql) => sql`delete from participant_feedback_import where id = ${importId}`,
    );
    const [{ count }] = await withClient(
      scratch.url,
      (sql) => sql<{ count: string }[]>`select count(*) from participant_feedback`,
    );
    expect(Number(count)).toBe(2);
  });

  it("lets the Activity Log hold the two new actions", async () => {
    await seedBeforeImport();
    await applyRemainingMigrations(scratch.url);
    const constraint = await withClient(
      scratch.url,
      (sql) => sql<{ def: string }[]>`
        select pg_get_constraintdef(oid) as def from pg_constraint
        where conname = 'activity_log_action_check'`,
    );
    expect(constraint[0]!.def).toContain("feedback_imported");
    expect(constraint[0]!.def).toContain("feedback_import_deleted");
  });
});
