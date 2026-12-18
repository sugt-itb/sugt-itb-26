import { ThemeProvider } from "-/components/theme-provider";
import { Toaster } from "@sugt/ui/components/toast";
import { cn } from "@sugt/ui/lib/utils";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";

import "@sugt/ui/globals.css";
import { Montserrat } from "next/font/google";

const sans = Montserrat({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: {
    // The app-wide default is the tool's own name, not any one page's. "Pendamping" used to sit here
    // and leaked onto every untitled tab (#309) — and it is a *specific* page's name besides. Each
    // route now supplies its own `title`, which this template wraps; only the Pendamping page itself
    // reads "Pendamping".
    default: "SUGT ITB Internal",
    template: "%s | SUGT ITB Internal",
  },
};

/**
 * `resizes-content` makes the on-screen keyboard shrink the layout viewport, and with it `dvh`, so a
 * full-screen `panel` popup on a phone keeps its buttons above the keyboard while a field is focused
 * (#417). Android Chrome honours it; iOS Safari ignores it and scrolls the focused field into view.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    /* Montserrat is loaded here rather than in `@sugt/ui`: `next/font` self-hosts it and
       belongs to the app that renders `<html>`. `.dark` belongs on this element for the
       same reason — `next-themes` toggles it here from `localStorage`, so
       `suppressHydrationWarning` covers the one attribute its pre-paint script writes
       before React hydrates. `@sugt/ui` still ships the token block and the `dark`
       variant and stops there; see `packages/ui/README.md`. */
    <html
      lang="id"
      suppressHydrationWarning
      className={cn("h-full", "antialiased", "font-sans", sans.variable)}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider>{children}</ThemeProvider>
        {/* The one place toasts are drawn; any client component calls `toast.add` (#584). */}
        <Toaster />
        <SpeedInsights />
      </body>
    </html>
  );
}
