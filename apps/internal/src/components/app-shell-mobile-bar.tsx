"use client";

import { AppBrand } from "-/components/app-brand";
import { PIMPINAN_VIEW_LABEL } from "-/components/pimpinan-view-switch";
import { ThemeToggle } from "-/components/theme-toggle";
import { Badge } from "@sugt/ui/components/badge";
import { Button } from "@sugt/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@sugt/ui/components/sheet";
import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * The shell's phone header: a top bar carrying the brand (`AppBrand` — logomark and "SUGT ITB
 * Internal") on the left, and the theme toggle beside a hamburger on the right (#127) — shown only
 * below `md` (`md:hidden`). At `md` and up it is gone and the fixed sidebar in `AppShell` is what
 * renders, its theme control being the footer's Mode Gelap row (#358). While Tampilan Pimpinan is on
 * a badge says so before the toggle (#624), since the switch itself is inside the closed drawer; at
 * 360px it keeps its width and the wordmark truncates.
 *
 * The hamburger opens the drawer, whose contents are handed in as `children`: the same
 * `SidebarBody` the desktop `<aside>` renders, so the two never drift. That body is a
 * server subtree passed through this client component unchanged — the drawer only adds
 * the `Sheet` and the open state around it.
 *
 * A route change does not dismiss a dialog on its own, and the drawer holds the nav
 * links, so it would outlive every tap. The effect closes it on navigation — browser
 * back and forward included — the way `apps/public`'s `SiteNav` does. `SiteNav` pairs
 * that effect with a per-link `onClick` for the one case the effect cannot see: a tap
 * on the link for the page already open, where the pathname never changes. The drawer's
 * links come from the shared `AppSidebarNav`, which has no handle on this drawer's
 * state, so `closeOnLinkTap` covers that case by delegation instead — any tap that
 * lands on a link is navigation intent.
 */
function AppShellMobileBar({
  pimpinanViewOn,
  children,
}: {
  pimpinanViewOn: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  function closeOnLinkTap(event: React.MouseEvent) {
    if ((event.target as HTMLElement).closest("a")) setOpen(false);
  }

  return (
    // The same 16px / 28px gutter as the pages below it (#418), so the logo lines up with the content.
    <div className="flex h-16 items-center gap-2.5 border-b border-border bg-background px-4 sm:px-7 md:hidden">
      <AppBrand />

      {/* Toggle and hamburger grouped on the right, mirroring the public header
          (`site-shell.tsx`, where `<ThemeToggle/>` sits beside `<SiteNav/>`). The theme
          control is reachable from the top bar so a phone user need not open the drawer to
          change it (#127); on desktop it is the sidebar footer's Mode Gelap row instead (or, on the
          collapsed rail, its theme button — #359), and the drawer shows no theme control. */}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {pimpinanViewOn && <Badge>{PIMPINAN_VIEW_LABEL}</Badge>}
        <ThemeToggle />

        <Sheet
          open={open}
          onOpenChange={setOpen}
        >
          <SheetTrigger
            render={
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Buka menu"
              >
                <Menu />
              </Button>
            }
          />
          <SheetContent
            side="left"
            className="bg-sidebar p-0"
          >
            {/* The drawer shows the sidebar's own logo header; this title only labels the
                dialog for a screen reader. */}
            <SheetHeader className="sr-only">
              <SheetTitle>Menu</SheetTitle>
            </SheetHeader>
            {/* `flex flex-1 flex-col` so the shared SidebarBody's `mt-auto` footer still
                pins to the drawer's bottom, exactly as it does inside the desktop aside. */}
            <div
              className="flex flex-1 flex-col"
              onClick={closeOnLinkTap}
            >
              {children}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}

export { AppShellMobileBar };
