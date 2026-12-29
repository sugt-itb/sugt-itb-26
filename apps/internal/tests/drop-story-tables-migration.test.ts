import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  applyRemainingMigrations,
  scratchDatabaseThrough,
  withClient,
} from "./support/scratch-database";

/**
 * **Migration 0063 drops `story` and `story_photo`** (#616, ADR-0067). The two reference each other,
 * so the seed is the case a careless drop order would refuse: a Story with two photographs, one of
 * them its cover. Every foreign key is satisfied, and the author and the School outlive the Story.
 */

const scratch = scratchDatabaseThrough("0062_keuangan_lpj_workbook");

const AUTHOR = randomUUID();
const STORY = randomUUID();
const COVER = randomUUID();

describe("0063_drop_story_tables", () => {
  it("drops both tables from a database holding a Story with photographs and a cover", async () => {
    await withClient(scratch.url, (sql) =>
      sql.begin(async (tx) => {
        await tx`
          insert into person (id, full_name, email, role)
          values (${AUTHOR}, 'Rina Nurhayati', 'rina@ditsama.itb.ac.id', 'Staff')`;
        await tx`insert into province (code, name, time_zone) values ('JB', 'Jawa Barat', 'WIB')`;
        const [cluster] = await tx<{ id: string }[]>`
          insert into cluster (slug, name, topic, problem)
          values ('alpha', 'Cluster Alpha', 'Mitigasi Bencana', 'Banjir') returning id`;
        const [subCluster] = await tx<{ id: string }[]>`
          insert into sub_cluster (slug, name, cluster_id)
          values ('alpha-1', 'Alpha 1', ${cluster!.id}) returning id`;
        const [school] = await tx<{ id: string }[]>`
          insert into school (slug, name, cluster_id, sub_cluster_id, province_code, kabupaten_kota)
          values ('sman-8', 'SMAN 8', ${cluster!.id}, ${subCluster!.id}, 'JB', 'Bandung')
          returning id`;
        await tx`
          insert into story (id, slug, school_id, title, body, written_by_person_id)
          values (${STORY}, 'cerita-1', ${school!.id}, 'Judul', 'Isi', ${AUTHOR})`;
        await tx`
          insert into story_photo
            (id, story_id, storage_path, content_type, byte_size, uploaded_by_person_id)
          values
            (${COVER}, ${STORY}, 'story/1/a', 'image/jpeg', 1000, ${AUTHOR}),
            (${randomUUID()}, ${STORY}, 'story/1/b', 'image/jpeg', 1000, ${AUTHOR})`;
        await tx`update story set cover_photo_id = ${COVER} where id = ${STORY}`;
      }),
    );

    await applyRemainingMigrations(scratch.url);

    await withClient(scratch.url, async (sql) => {
      await expect(
        sql`select to_regclass('public.story') as story, to_regclass('public.story_photo') as photo`,
      ).resolves.toEqual([{ story: null, photo: null }]);
      await expect(sql`select id from person`).resolves.toEqual([{ id: AUTHOR }]);
      await expect(sql`select slug from school`).resolves.toEqual([{ slug: "sman-8" }]);
    });
  });
});
