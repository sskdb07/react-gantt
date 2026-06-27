// ---------------------------------------------------------------------------
// Date helpers. The CPM core works in integer day-offsets; these translate
// offsets to/from real dates. Default model is continuous calendar days
// (weekends included). To skip weekends or holidays, pass your own `dayToDate`
// projector to the React layer — the core stays calendar-agnostic on purpose.
// ---------------------------------------------------------------------------

const MS_PER_DAY = 86_400_000;

/** projectStart + offset days, as a new Date (local midnight). */
export function addDays(start: Date, offset: number): Date {
  const d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  d.setDate(d.getDate() + Math.round(offset));
  return d;
}

/** Whole-day difference (b − a), ignoring time-of-day. */
export function diffDays(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / MS_PER_DAY);
}

/** "2 Mar" style label. */
export function shortDate(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** "2 Mar 2026" style label. */
export function longDate(d: Date): string {
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
