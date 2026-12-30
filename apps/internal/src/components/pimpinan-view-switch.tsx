"use client";

import { setPimpinanViewAction } from "-/app/(app)/pimpinan-view-actions";
import { Button } from "@sugt/ui/components/button";
import { Switch } from "@sugt/ui/components/switch";
import { cn } from "@sugt/ui/lib/utils";
import { Eye } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTransition } from "react";

/** The Pimpinan View's name on every control that shows it. */
const PIMPINAN_VIEW_LABEL = "Tampilan Pimpinan";

/**
 * Both controls' behaviour. What they show is `on`, the server's answer, never a guess made here:
 * the transition lasts until the page has rendered for the other view, and until then the control is
 * disabled.
 */
function usePimpinanViewSwitch() {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function change(on: boolean) {
    startTransition(() => setPimpinanViewAction(on, pathname));
  }

  return { pending, change };
}

/**
 * The switch as a sidebar footer row (#624), in the style of `ThemeSwitchRow`: the whole row is the
 * `<label>`, and `whitespace-nowrap` keeps it on one line while the rail widens. Unlike that one it shows in the phone drawer too. Only an Administrator is given it;
 * `AppShell` renders nothing for anyone else.
 */
function PimpinanViewRow({ on }: { on: boolean }) {
  const { pending, change } = usePimpinanViewSwitch();

  return (
    <label
      className={cn(
        "flex items-center gap-2.5 px-4 py-3 text-sm whitespace-nowrap",
        pending ? "cursor-not-allowed" : "cursor-pointer",
      )}
    >
      <Eye className="size-4 text-muted-foreground" />
      <span className="flex-1">{PIMPINAN_VIEW_LABEL}</span>
      <Switch
        checked={on}
        disabled={pending}
        onCheckedChange={change}
      />
    </label>
  );
}

/** The same switch on the collapsed rail: an icon button, filled while the view is on. */
function PimpinanViewRailButton({ on }: { on: boolean }) {
  const { pending, change } = usePimpinanViewSwitch();

  return (
    <Button
      size="icon-sm"
      variant={on ? "default" : "ghost"}
      aria-label={PIMPINAN_VIEW_LABEL}
      aria-pressed={on}
      disabled={pending}
      onClick={() => change(!on)}
    >
      <Eye />
    </Button>
  );
}

export { PIMPINAN_VIEW_LABEL, PimpinanViewRailButton, PimpinanViewRow };
