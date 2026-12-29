/**
 * The pure core of the theme toggle, with no React and no DOM, so it is tested by asserting on values,
 * never by mounting a component.
 *
 * The toggle is one button that rotates **Light ⇄ Dark** — two states, no "System" (the
 * provider sets `enableSystem={false}`, so the stored `theme` is always concrete). `nextTheme`
 * is that rotation and `themeToggleLabel` is the `aria-label` for the button in a given state.
 * Both take `next-themes`' `theme` string, `"light" | "dark"` once mounted but `undefined` for
 * the first paint — an unknown value folds to `light`, which also absorbs a stale persisted
 * `"system"` from before #126 in a single tap.
 *
 * The phone top bar's button and the collapsed rail's (#359) use those two — the rail also shows
 * `themeToggleLabel` as its tooltip. The expanded sidebar's **Mode Gelap** switch (#358) uses
 * `isDarkTheme` for whether it is on, with the same fold.
 */
type ThemeSetting = "light" | "dark";

const NEXT: Record<ThemeSetting, ThemeSetting> = {
  light: "dark",
  dark: "light",
};

/** The other of the two themes — Light ⇄ Dark — folding any unknown/stale value to `light`. */
function nextTheme(current: string | undefined): ThemeSetting {
  return NEXT[current as ThemeSetting] ?? "light";
}

/** The button's `aria-label`: the current mode, then the mode a tap moves to. Indonesian,
 *  like the rest of the internal UI. */
const LABEL: Record<ThemeSetting, string> = {
  light: "Tema: terang. Ganti ke gelap.",
  dark: "Tema: gelap. Ganti ke terang.",
};

function themeToggleLabel(current: string | undefined): string {
  return LABEL[current as ThemeSetting] ?? LABEL.light;
}

/**
 * Whether the sidebar's **Mode Gelap** switch is on (#358): Dark and nothing else. An unknown,
 * stale or pre-mount value reads as off, the same fold `nextTheme` makes to Light. The switch sets
 * the theme it is flipped to — `checked ? "dark" : "light"` — rather than rotating, so the value it
 * shows and the value a flip writes cannot disagree.
 */
function isDarkTheme(current: string | undefined): boolean {
  return current === "dark";
}

export { isDarkTheme, nextTheme, themeToggleLabel };
export type { ThemeSetting };
