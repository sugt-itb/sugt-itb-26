"use client";

import { LPJ_TABS, type LpjTabSlug } from "-/lib/keuangan/tabs";
import { Tabs, TabsList, TabsTrigger } from "@sugt/ui/components/tabs";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** The one place `/keuangan`'s URL is built: Rekap is the bare route, any other tab `?tab=<slug>`. */
export function keuanganHref(tab: LpjTabSlug): Route {
  return tab === "rekap" ? "/keuangan" : (`/keuangan?tab=${tab}` as Route);
}

/**
 * **`/keuangan`'s tab strip** (#600): Rekap, then Blok A to F, one per tab of the LPJ workbook. The
 * tab lives in the URL, as `/pendamping`'s does, so a tab can be linked; switching navigates, and the
 * server renders the chosen tab's content as `children`.
 */
export function KeuanganTabs({ tab, children }: { tab: LpjTabSlug; children: ReactNode }) {
  const router = useRouter();

  return (
    <>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          router.push(keuanganHref(value as LpjTabSlug));
        }}
      >
        {/* Seven tabs are wider than a 360px phone: the list keeps its width in a scrolling frame. */}
        <div className="max-w-full overflow-x-auto">
          <TabsList className="w-max">
            {LPJ_TABS.map(({ slug, label }) => (
              <TabsTrigger
                key={slug}
                value={slug}
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      {children}
    </>
  );
}
