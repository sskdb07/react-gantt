import type {
  Dependency,
  DependencyType,
  GanttTask,
  ScheduleResult,
  ScheduledTask,
} from "./types";

const EPS = 1e-9;

interface Node {
  id: string;
  duration: number;
  mustStartOn?: number;
  outgoing: Dependency[]; // deps where this node is `from`
  incoming: Dependency[]; // deps where this node is `to`
}

/**
 * Critical Path Method solver.
 *
 * Pure function: same inputs → same outputs, no side effects. Operates in
 * abstract "day" units (offsets from project start). Map offsets to calendar
 * dates with the helpers in ./dates.
 *
 * Complexity is O(V + E): a topological sort, then one forward and one
 * backward sweep. For construction-scale graphs (tens to low thousands of
 * tasks) this resolves in well under a millisecond, so it is safe to call on
 * every keystroke.
 */
export function runCPM(
  tasks: GanttTask[],
  dependencies: Dependency[] = []
): ScheduleResult {
  const nodes = new Map<string, Node>();
  for (const t of tasks) {
    nodes.set(t.id, {
      id: t.id,
      duration: Math.max(0, t.duration || 0),
      mustStartOn: t.mustStartOn,
      outgoing: [],
      incoming: [],
    });
  }

  // Wire edges, ignoring any that reference unknown ids (defensive).
  for (const dep of dependencies) {
    const a = nodes.get(dep.from);
    const b = nodes.get(dep.to);
    if (!a || !b) continue;
    const edge: Dependency = { ...dep, type: dep.type ?? "FS", lag: dep.lag ?? 0 };
    a.outgoing.push(edge);
    b.incoming.push(edge);
  }

  const order = topoSort(nodes);
  if (order.cycle.length > 0) {
    return emptyResult(tasks, order.cycle);
  }

  const list = order.list;
  const es: Record<string, number> = {};
  const ef: Record<string, number> = {};

  // ---- Forward pass (earliest dates) ----
  for (const id of list) {
    const node = nodes.get(id)!;
    let start = node.mustStartOn ?? 0;

    for (const dep of node.incoming) {
      const p = dep.from;
      const lag = dep.lag ?? 0;
      // Reduce every relationship to a lower bound on this task's ES.
      // EF = ES + duration, so EF-bounds are shifted by -duration.
      const bound = esLowerBound(
        dep.type ?? "FS",
        es[p],
        ef[p],
        lag,
        node.duration
      );
      if (bound > start) start = bound;
    }

    es[id] = start;
    ef[id] = start + node.duration;
  }

  const projectEnd = Object.values(ef).reduce((m, v) => Math.max(m, v), 0);

  const ls: Record<string, number> = {};
  const lf: Record<string, number> = {};

  // ---- Backward pass (latest dates) ----
  for (let i = list.length - 1; i >= 0; i--) {
    const id = list[i];
    const node = nodes.get(id)!;
    let finish = projectEnd;

    for (const dep of node.outgoing) {
      const s = dep.to;
      const lag = dep.lag ?? 0;
      const bound = lfUpperBound(
        dep.type ?? "FS",
        ls[s],
        lf[s],
        lag,
        node.duration
      );
      if (bound < finish) finish = bound;
    }

    lf[id] = finish;
    ls[id] = finish - node.duration;
  }

  // ---- Slack & critical flag ----
  const scheduled: ScheduledTask[] = tasks.map((t) => {
    const slack = ls[t.id] - es[t.id];
    return {
      id: t.id,
      es: es[t.id],
      ef: ef[t.id],
      ls: ls[t.id],
      lf: lf[t.id],
      slack,
      critical: slack <= EPS,
    };
  });

  const byId: Record<string, ScheduledTask> = {};
  for (const s of scheduled) byId[s.id] = s;

  return {
    tasks: scheduled,
    byId,
    projectEnd,
    durationDays: projectEnd,
    criticalPath: orderCriticalPath(scheduled, byId, nodes),
  };
}

// --- relationship algebra -------------------------------------------------

/** Lower bound this dependency places on the successor's ES. */
function esLowerBound(
  type: DependencyType,
  predES: number,
  predEF: number,
  lag: number,
  succDur: number
): number {
  switch (type) {
    case "FS":
      return predEF + lag;
    case "SS":
      return predES + lag;
    case "FF":
      return predEF + lag - succDur; // EF ≥ predEF+lag  ⇒  ES ≥ predEF+lag−dur
    case "SF":
      return predES + lag - succDur; // EF ≥ predES+lag  ⇒  ES ≥ predES+lag−dur
  }
}

/** Upper bound this dependency places on the predecessor's LF. */
function lfUpperBound(
  type: DependencyType,
  succLS: number,
  succLF: number,
  lag: number,
  predDur: number
): number {
  switch (type) {
    case "FS":
      return succLS - lag;
    case "SS":
      return succLS - lag + predDur; // LS ≤ succLS−lag  ⇒  LF ≤ succLS−lag+dur
    case "FF":
      return succLF - lag;
    case "SF":
      return succLF - lag + predDur; // LS ≤ succLF−lag  ⇒  LF ≤ succLF−lag+dur
  }
}

// --- topological sort (Kahn) with cycle reporting -------------------------

function topoSort(nodes: Map<string, Node>): { list: string[]; cycle: string[] } {
  const indeg = new Map<string, number>();
  for (const [id, n] of nodes) indeg.set(id, n.incoming.length);

  const queue: string[] = [];
  for (const [id, d] of indeg) if (d === 0) queue.push(id);

  const list: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    list.push(id);
    for (const dep of nodes.get(id)!.outgoing) {
      const d = indeg.get(dep.to)! - 1;
      indeg.set(dep.to, d);
      if (d === 0) queue.push(dep.to);
    }
  }

  if (list.length === nodes.size) return { list, cycle: [] };

  // Remaining nodes with indegree > 0 sit on at least one cycle.
  const cycle = [...indeg.entries()].filter(([, d]) => d > 0).map(([id]) => id);
  return { list, cycle };
}

// --- critical path ordering -----------------------------------------------

/** Returns critical ids ordered by early start, then by dependency chain. */
function orderCriticalPath(
  scheduled: ScheduledTask[],
  byId: Record<string, ScheduledTask>,
  nodes: Map<string, Node>
): string[] {
  const critical = new Set(scheduled.filter((s) => s.critical).map((s) => s.id));
  return scheduled
    .filter((s) => critical.has(s.id))
    .sort((a, b) => a.es - b.es || a.ef - b.ef)
    .map((s) => s.id);
}

function emptyResult(tasks: GanttTask[], cycle?: string[]): ScheduleResult {
  const scheduled: ScheduledTask[] = tasks.map((t) => ({
    id: t.id,
    es: 0,
    ef: t.duration,
    ls: 0,
    lf: t.duration,
    slack: 0,
    critical: false,
  }));
  const byId: Record<string, ScheduledTask> = {};
  for (const s of scheduled) byId[s.id] = s;
  return {
    tasks: scheduled,
    byId,
    projectEnd: 0,
    durationDays: 0,
    criticalPath: [],
    cycle,
  };
}
