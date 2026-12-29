import NotFound from "-/app/not-found";
import PencarianPage from "-/app/pencarian/page";
import { SiteShell } from "-/components/site-shell";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * **Where the public site sends a visitor.** The header, the footer, the 404 and Pencarian are
 * rendered to static HTML and read for what they show: exactly which destinations they name and in
 * what order, and that Pencarian needs no payload but scope. That each destination is a real route is
 * `typedRoutes`' job, at typecheck.
 *
 * `next/image`, `next/navigation` and the theme toggle need the Next runtime, so they are stubbed;
 * none of them decides a destination.
 */
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("-/components/theme-toggle", () => ({ ThemeToggle: () => null }));

/** Every link in a piece of HTML, as `[href, text]`, in reading order. */
function links(html: string): [string, string][] {
  return [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map((found) => [
    found[1]!,
    found[2]!.replace(/<[^>]*>/g, ""),
  ]);
}

/** The first element of a kind, with its contents. */
function element(html: string, tag: string): string {
  return new RegExp(`<${tag}\\b.*?</${tag}>`).exec(html)?.[0] ?? "";
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the site shell", () => {
  const html = renderToStaticMarkup(<SiteShell>isi</SiteShell>);

  it("lists Program, Cluster and Tentang in the header, in that order", () => {
    expect(links(element(html, "nav"))).toEqual([
      ["/program", "Program"],
      ["/cluster", "Cluster"],
      ["/tentang", "Tentang"],
    ]);
  });

  it("lists every footer link under Program, Pencarian last", () => {
    const footer = element(html, "footer");

    expect(links(footer)).toEqual([
      ["/program", "Cakupan"],
      ["/cluster", "Cluster"],
      ["/tentang", "Tentang"],
      ["/pencarian", "Pencarian"],
    ]);
    // Headings are plain text, so the columns are read in order: one of links, then the organisers.
    expect(footer.replace(/(<[^>]*>)+/g, "|")).toContain(
      "|Program|Cakupan|Cluster|Tentang|Pencarian|Penyelenggara|",
    );
  });
});

describe("the 404 page", () => {
  it("offers Beranda, Program and Pencarian", () => {
    expect(links(renderToStaticMarkup(<NotFound />))).toEqual([
      ["/", "Beranda"],
      ["/program", "Program"],
      ["/pencarian", "Pencarian"],
    ]);
  });
});

describe("Pencarian", () => {
  it("renders from the scope payload alone, naming Sekolah and Cluster", async () => {
    // An internal app that answers scope and nothing else.
    const fetchMock = vi
      .spyOn(global, "fetch")
      .mockImplementation(async (input) =>
        input === "http://internal.test/api/aggregates/scope"
          ? Response.json({ version: 1, clusters: [], schools: [] })
          : new Response(null, { status: 404 }),
      );

    const html = renderToStaticMarkup(await PencarianPage());

    expect(html).toContain("Cari Sekolah atau Cluster.");
    expect(html).toContain('placeholder="Cari Sekolah atau Cluster…"');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
