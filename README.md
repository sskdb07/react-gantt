# @joh/react-gantt

A frontend scheduling engine + React Gantt for construction-style work-package
timelines. Critical Path (CPM), slack, and Earned Value are computed **in the
browser, in realtime** — edit a duration and the early/late dates, the slack,
the critical path, and the project end all re-derive instantly.

Two layers, cleanly separated:

- **`core/`** — a pure, framework-agnostic engine. No React, no DOM. Just
  `runCPM`, `computeEVM`, and date helpers. Unit-testable in isolation.
- **`react/`** — a thin rendering layer (`<Gantt>`, `useGantt`) that draws the
  layered bars, dependency arrows, milestones, and today line.

You own the task state; the components are controlled. That mirrors a data-layer
mental model (e.g. fetch tasks with frappe-react-sdk, hold them in state, pass
them down, write edits back).

## Install

```bash
npm install @joh/react-gantt
```

Peer deps: `react >= 17`, `react-dom >= 17`.

## Quick start

```tsx
"use client"; // required in Next.js App Router — this renders & holds state

import { useState } from "react";
import { Gantt, type GanttTask, type Dependency } from "@joh/react-gantt";

const initial: GanttTask[] = [
  { id: "adv",  name: "Advance for JSW commissioning", duration: 3, group: "M0",
    meta: { groupName: "Preconstruction" } },
  { id: "exc",  name: "Excavation in foundation",      duration: 21, group: "M1",
    meta: { groupName: "Foundation" }, baselineStart: 4, progress: 1 },
  { id: "tmt",  name: "TMT Fe550D supply",             duration: 19, group: "M1" },
  { id: "pour", name: "Concreting — footings",         duration: 21, group: "M1" },
  { id: "cure", name: "Curing & deshuttering",         duration: 2,  group: "M1",
    isMilestone: false },
];

const deps: Dependency[] = [
  { from: "adv", to: "exc" },
  { from: "exc", to: "pour" },          // FS by default
  { from: "tmt", to: "pour", type: "FF" },
  { from: "pour", to: "cure", lag: 0 },
];

export default function Timeline() {
  const [tasks, setTasks] = useState(initial);

  const patch = (id: string, p: Partial<GanttTask>) =>
    setTasks((t) => t.map((x) => (x.id === id ? { ...x, ...p } : x)));

  return (
    <Gantt
      tasks={tasks}
      dependencies={deps}
      projectStart={new Date(2026, 2, 2)} // 2 Mar 2026
      asOf={new Date(2026, 2, 26)}
      view="combined"
      onTaskChange={patch}                // omit to make it read-only
    />
  );
}
```

## Using the engine without React

The whole point is that the math doesn't depend on the UI. Use it in a worker,
on the server, or in a test:

```ts
import { runCPM, computeEVM, addDays } from "@joh/react-gantt/core";

const s = runCPM(tasks, deps);
s.projectEnd;        // last finish, in day-offsets
s.criticalPath;      // ["adv","exc","pour","cure"]
s.byId["tmt"].slack; // float days of float on the TMT supply
addDays(start, s.byId["pour"].ef); // → real Date

const evm = computeEVM(tasks, s, /* asOf day */ 24);
evm.spi;             // EV / PV
evm.cpi;             // null until tasks carry actualCost — honestly unknown
```

## Concepts

**Day-offsets.** The core works in integer day-offsets from project start.
`addDays(projectStart, offset)` maps them to calendar dates. The default model
is continuous calendar days. To skip weekends/holidays, supply your own date
projector at the edge — the core stays calendar-agnostic on purpose, so working
calendars don't leak into the scheduling math.

**Dependency types.** All four PDM relationships, with lead/lag:

| type | meaning           | constraint                       |
| ---- | ----------------- | -------------------------------- |
| FS   | finish-to-start   | succ starts after pred finishes  |
| SS   | start-to-start    | succ starts after pred starts    |
| FF   | finish-to-finish  | succ finishes after pred finishes|
| SF   | start-to-finish   | succ finishes after pred starts  |

`lag` is in days, positive (delay) or negative (overlap/lead).

**Critical path.** Forward pass for early dates, backward pass for late dates,
`slack = LS − ES`, zero-slack ⇒ critical. The path *emerges from the math*; it
is never asserted. Cycles are detected and reported in `schedule.cycle` instead
of throwing.

**Earned value.** Progress lives on tasks (`progress` 0..1), money on
`task.cost`. PV is the budgeted share scheduled by `asOf`; EV is budgeted ×
progress. `AC`/`CPI`/`CV` are returned as `null` until at least one task carries
`actualCost`, so you never show a fabricated cost index.

## `<Gantt>` props

| prop            | type                                             | default      |
| --------------- | ------------------------------------------------ | ------------ |
| `tasks`         | `GanttTask[]`                                     | —            |
| `dependencies`  | `Dependency[]`                                    | `[]`         |
| `projectStart`  | `Date`                                            | —            |
| `asOf`          | `Date \| number`                                  | `0`          |
| `view`          | `"baseline" \| "revised" \| "actual" \| "combined"` | `"combined"` |
| `dayWidth`      | `number` (px per day)                            | `16`         |
| `rowHeight`     | `number`                                          | `40`         |
| `groupLabels`   | `Record<string, string>`                          | `{}`         |
| `onTaskChange`  | `(id, patch) => void`                            | — (read-only)|

Group header names come from `task.meta.groupName` (or pass `groupLabels`).

## Theming

Override CSS variables on any ancestor:

```css
--gantt-revised: #4f6bed;
--gantt-critical: #e8553e;
--gantt-actual: #2bb673;
--gantt-baseline: #b7c0cd;
--gantt-today: #f0a020;
--gantt-text: #1e2430;
--gantt-grid: #eef1f5;
```

## Performance

CPM is `O(V + E)`. At tens to low-thousands of work packages the solve is
sub-millisecond, so recomputing on every keystroke is free. The cost in a big
schedule is DOM, not math — the solve is memoised in `useGantt`, and for very
long lists wrap the rows in a virtualizer (react-window / virtua). Bars are
positioned with inline styles, so no Tailwind compiler is required.

## Build

```bash
npm run build       # tsc → dist/ (esm + .d.ts)
npm run typecheck
```

## Roadmap / extension points

- Working-day calendar projector (weekend/holiday skipping)
- Baseline snapshotting + variance view (revised vs baseline already render)
- Drag-to-move (not just resize) and dependency drawing
- Virtualized rows for 1000+ packages

MIT.
