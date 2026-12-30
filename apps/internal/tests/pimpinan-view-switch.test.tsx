import { AppShell } from "-/components/app-shell";
import type { PimpinanViewSwitch } from "-/lib/pimpinan-view";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * **Who is shown the Tampilan Pimpinan switch** (#624), rendered through the shell: the sidebar's
 * expanded row, the collapsed rail's button and the phone top bar's badge. The desktop sidebar holds
 * both footers and CSS shows one, so a server render of it carries the row and the button; the
 * drawer's copy of the row is mounted only once the drawer opens.
 */

vi.mock("next/navigation", () => ({
  usePathname: () => "/perjadin",
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}));
vi.mock("-/app/(app)/pimpinan-view-actions", () => ({ setPimpinanViewAction: vi.fn() }));
// The brand is a statically imported PNG through `next/image`, which only Next's bundler can size.
vi.mock("-/components/app-brand", () => ({ AppBrand: () => null, Logomark: () => null }));

const render = (pimpinanView: PimpinanViewSwitch) =>
  renderToStaticMarkup(
    <AppShell
      role={pimpinanView.on ? "Pimpinan" : "Staff"}
      personName="Rina Nurhayati"
      canEditDaring={false}
      canViewDashboard
      canViewKeuangan
      canAdminister={false}
      driveNeedsAttention={false}
      sidebarState="expanded"
      pimpinanView={pimpinanView}
    >
      Isi halaman
    </AppShell>,
  );

const railButton = (html: string) =>
  html.match(/<button[^>]*aria-label="Tampilan Pimpinan"[^>]*>/)?.[0];
const row = (html: string) =>
  html.match(/<label[^>]*>(?:(?!<\/label>).)*Tampilan Pimpinan.*?<\/label>/)?.[0];
const badge = (html: string) =>
  html.match(/<span[^>]*data-slot="badge"[^>]*>Tampilan Pimpinan</)?.[0];

describe("the Tampilan Pimpinan switch", () => {
  it("is absent for anyone who may not use it", () => {
    expect(render({ available: false, on: false })).not.toContain("Tampilan Pimpinan");
  });

  it("is off, with no badge, for an Administrator who has not turned it on", () => {
    const html = render({ available: true, on: false });
    expect(row(html)).toContain('aria-checked="false"');
    expect(railButton(html)).toContain('aria-pressed="false"');
    expect(badge(html)).toBeUndefined();
  });

  it("stays while the view is on, and the phone top bar says so", () => {
    const html = render({ available: true, on: true });
    expect(row(html)).toContain('aria-checked="true"');
    expect(railButton(html)).toContain('aria-pressed="true"');
    expect(badge(html)).toBeDefined();
    expect(html).toContain(">Pimpinan</div>");
  });

  it("sits directly above Mode Gelap", () => {
    const html = render({ available: true, on: false });
    const labels = [...html.matchAll(/<label.*?<\/label>/g)].map(([label]) =>
      label.replace(/<[^>]+>/g, ""),
    );
    expect(labels).toEqual(["Tampilan Pimpinan", "Mode Gelap"]);
  });
});
