import type { EvmMetrics, GanttTask, ScheduleResult } from "./types";

/**
 * Earned Value Management roll-up.
 *
 * Progress lives on tasks (physical % done); money lives on `task.cost`.
 * They reconcile here. AC (and therefore CPI/CV) is only produced when at
 * least one task carries `actualCost` — otherwise it is returned as null so
 * callers can honestly flag it as "not yet real" rather than show a fake 1.0.
 *
 * @param asOf  Day-offset "today". Planned value counts the budgeted share of
 *              work scheduled to be done by this point (pro-rated within a task
 *              that straddles the line).
 */
export function computeEVM(
  tasks: GanttTask[],
  schedule: ScheduleResult,
  asOf: number
): EvmMetrics {
  let bac = 0;
  let pv = 0;
  let ev = 0;
  let ac = 0;
  let sawActualCost = false;

  for (const t of tasks) {
    const cost = t.cost ?? 0;
    bac += cost;

    const s = schedule.byId[t.id];
    if (s) {
      const dur = Math.max(s.ef - s.es, 0);
      const plannedFrac =
        dur <= 0
          ? asOf >= s.ef
            ? 1
            : 0
          : clamp01((asOf - s.es) / dur);
      pv += cost * plannedFrac;
    }

    ev += cost * clamp01(t.progress ?? 0);

    if (t.actualCost != null) {
      sawActualCost = true;
      ac += t.actualCost;
    }
  }

  const acFinal = sawActualCost ? ac : null;

  return {
    bac,
    pv,
    ev,
    ac: acFinal,
    sv: ev - pv,
    cv: acFinal == null ? null : ev - acFinal,
    spi: pv > 0 ? ev / pv : 1,
    cpi: acFinal == null || acFinal === 0 ? null : ev / acFinal,
    percentComplete: bac > 0 ? ev / bac : 0,
  };
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}
