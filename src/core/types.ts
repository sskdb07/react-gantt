// ---------------------------------------------------------------------------
// Core types — framework-agnostic. No React, no DOM.
// ---------------------------------------------------------------------------

/** The four PDM dependency relationships. */
export type DependencyType = "FS" | "SS" | "FF" | "SF";

export interface Dependency {
  /** id of the predecessor task */
  from: string;
  /** id of the successor task */
  to: string;
  /** relationship type; defaults to "FS" (finish-to-start) */
  type?: DependencyType;
  /** lead/lag in days. Positive = lag (delay), negative = lead (overlap). */
  lag?: number;
}

export interface GanttTask {
  id: string;
  name: string;
  /** Duration in days. Use 0 for a milestone. */
  duration: number;
  /** Optional grouping id (e.g. a milestone M0/M1) for the table headers. */
  group?: string;
  /** Marks a zero-duration gate node. */
  isMilestone?: boolean;

  /** Hard constraint: task cannot start before this day-offset from project start. */
  mustStartOn?: number;

  // ---- Overlay data (optional, used only for rendering / EVM) ----
  /** Frozen baseline start (day-offset). Falls back to computed ES if absent. */
  baselineStart?: number;
  /** Frozen baseline duration. Falls back to `duration` if absent. */
  baselineDuration?: number;
  /** Reported actual start (day-offset). */
  actualStart?: number;
  /** Reported actual finish (day-offset). */
  actualEnd?: number;
  /** Physical progress 0..1 for the bar fill / earned value. */
  progress?: number;

  // ---- Cost (optional, for EVM) ----
  /** Budgeted value of this task (its share of BAC). */
  cost?: number;
  /** Actual cost incurred so far (drives CPI when present). */
  actualCost?: number;

  /** Anything you want to carry through untouched. */
  meta?: Record<string, unknown>;
}

/** Per-task result of the CPM solve. All values are day-offsets from project start. */
export interface ScheduledTask {
  id: string;
  /** Early start / early finish. */
  es: number;
  ef: number;
  /** Late start / late finish. */
  ls: number;
  lf: number;
  /** LS − ES. Zero (within epsilon) ⇒ on the critical path. */
  slack: number;
  /** True when slack ≤ 0. */
  critical: boolean;
}

export interface ScheduleResult {
  /** Computed scheduling keyed by task id, in input order. */
  tasks: ScheduledTask[];
  byId: Record<string, ScheduledTask>;
  /** Day-offset of the last finish across all tasks. */
  projectEnd: number;
  /** Total project duration in days. */
  durationDays: number;
  /** Ordered ids of the critical (zero-slack) chain. */
  criticalPath: string[];
  /** Present only when the dependency graph contains a cycle. */
  cycle?: string[];
}

export interface EvmMetrics {
  /** Budget at completion — Σ task cost. */
  bac: number;
  /** Planned value — budgeted cost of work scheduled by `asOf`. */
  pv: number;
  /** Earned value — budgeted cost of work performed (Σ cost × progress). */
  ev: number;
  /** Actual cost — Σ actualCost, when supplied. */
  ac: number | null;
  /** Schedule variance EV − PV. */
  sv: number;
  /** Cost variance EV − AC (null when AC unknown). */
  cv: number | null;
  /** Schedule performance index EV ÷ PV. */
  spi: number;
  /** Cost performance index EV ÷ AC (null when AC unknown). */
  cpi: number | null;
  /** EV ÷ BAC. */
  percentComplete: number;
}
