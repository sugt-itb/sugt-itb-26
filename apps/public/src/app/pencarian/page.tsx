import { Band } from "-/components/band";
import { Search } from "-/components/search";
import { getScope } from "-/lib/aggregates";
import type { Metadata } from "next";

/**
 * **Pencarian — a search that queries nothing.**
 *
 * This server component fetches the scope payload the site already caches and hands the client
 * `<Search>` a **minimal** slice of it: Schools and Clusters by slug and name, rather than reaching the
 * database (`docs/product.md`). The filtering is entirely client-side; there is no route, no query and
 * no fetch behind the box.
 */
export const metadata: Metadata = { title: "Pencarian" };

export const revalidate = 3600;

export default async function Page() {
  const scope = await getScope();

  return (
    <Band className="py-16">
      <h1 className="font-heading text-4xl font-bold tracking-tight">Pencarian</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
        Cari Sekolah atau Cluster. Pencarian berjalan di peramban — tidak ada yang dikirim ke mana
        pun.
      </p>
      <div className="mt-8">
        <Search
          schools={scope.schools.map((school) => ({ slug: school.slug, name: school.name }))}
          clusters={scope.clusters.map((cluster) => ({ slug: cluster.slug, name: cluster.name }))}
        />
      </div>
    </Band>
  );
}
