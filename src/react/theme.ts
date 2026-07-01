import type { CSSProperties } from "react";

// ---------------------------------------------------------------------------
// Theme tokens. Colours are applied as CSS custom properties (`--gantt-*`) on
// the component root, and every internal style reads them via var(). That means
// you can theme three ways: pass `theme="dark"`, pass a partial token override,
// or set the CSS variables yourself in your own stylesheet.
// ---------------------------------------------------------------------------

export interface GanttTheme {
  /** page background behind the cards / chart */
  appBg: string;
  /** card + chart surface */
  surface: string;
  text: string;
  muted: string;
  /** faint gridlines / row separators */
  grid: string;
  /** borders + month-start gridlines */
  gridStrong: string;
  /** primary / plan bars */
  accent: string;
  /** soft accent fill for active chips & toggles */
  accentSoft: string;
  /** actual-progress green */
  actual: string;
  /** critical-path red */
  critical: string;
  /** today / as-of marker */
  today: string;
  /** baseline dashed outline */
  baseline: string;
  /** milestone-group summary bar */
  group: string;
  /** group row background */
  groupTint: string;
  /** weekend column shade */
  weekend: string;
  /** text/marks drawn on a coloured bar — stays light in both modes */
  onBar: string;
}

export const lightTheme: GanttTheme = {
  appBg: "#f2f4f7",
  surface: "#ffffff",
  text: "#1e2430",
  muted: "#8a93a3",
  grid: "#eef1f5",
  gridStrong: "#e2e6ec",
  accent: "#4f6bed",
  accentSoft: "#eef1fd",
  actual: "#2bb673",
  critical: "#e8553e",
  today: "#f0a020",
  baseline: "#b7c0cd",
  group: "#1e2430",
  groupTint: "#f7f8fa",
  weekend: "#f4f6f9",
  onBar: "#ffffff",
};

export const darkTheme: GanttTheme = {
  appBg: "#12151b",
  surface: "#1b1f27",
  text: "#e6e9ef",
  muted: "#949cad",
  grid: "#262b34",
  gridStrong: "#333a45",
  accent: "#6d86f2",
  accentSoft: "#26304f",
  actual: "#35c586",
  critical: "#f2705a",
  today: "#f0a020",
  baseline: "#4b535f",
  group: "#cbd2df",
  groupTint: "#222831",
  weekend: "#20242c",
  onBar: "#ffffff",
};

export type ThemeInput = "light" | "dark" | Partial<GanttTheme>;

/** Merge a `theme` prop into a complete token set. */
export function resolveTheme(input?: ThemeInput): GanttTheme {
  if (input === "dark") return darkTheme;
  if (input === "light" || input == null) return lightTheme;
  // partial override merges onto light by default (or dark if they only tweak it)
  return { ...lightTheme, ...input };
}

// token key -> CSS variable name
const VAR: Record<keyof GanttTheme, string> = {
  appBg: "--gantt-app-bg",
  surface: "--gantt-surface",
  text: "--gantt-text",
  muted: "--gantt-muted",
  grid: "--gantt-grid",
  gridStrong: "--gantt-grid-strong",
  accent: "--gantt-revised",
  accentSoft: "--gantt-accent-soft",
  actual: "--gantt-actual",
  critical: "--gantt-critical",
  today: "--gantt-today",
  baseline: "--gantt-baseline",
  group: "--gantt-group",
  groupTint: "--gantt-group-tint",
  weekend: "--gantt-weekend",
  onBar: "--gantt-on-bar",
};

/** Convert a theme into a style object of CSS custom properties. */
export function themeVars(input?: ThemeInput): CSSProperties {
  const t = resolveTheme(input);
  const out: Record<string, string> = {};
  for (const k of Object.keys(VAR) as (keyof GanttTheme)[]) out[VAR[k]] = t[k];
  return out as CSSProperties;
}
