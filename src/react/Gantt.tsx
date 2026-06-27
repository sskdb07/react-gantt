import {
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { useGantt } from "./useGantt";
import { shortDate } from "../core";
import type { Dependency, GanttTask } from "../core";

export type GanttView = "baseline" | "revised" | "actual" | "combined";

export interface GanttProps {
  tasks: GanttTask[];
  dependencies?: Dependency[];
  projectStart: Date;
  asOf?: Date | number;
  view?: GanttView;
  /** pixels per day on the time axis */
  dayWidth?: number;
  rowHeight?: number;
  /** display names for group ids, e.g. { M0: "Preconstruction" } */
  groupLabels?: Record<string, string>;
  /** called on drag-resize / duration edit; you own the state */
  onTaskChange?: (id: string, patch: Partial<GanttTask>) => void;
  className?: string;
  style?: React.CSSProperties;
}

const C = {
  grid: "var(--gantt-grid, #eef1f5)",
  gridStrong: "var(--gantt-grid-strong, #e2e6ec)",
  text: "var(--gantt-text, #1e2430)",
  muted: "var(--gantt-muted, #8a93a3)",
  baseline: "var(--gantt-baseline, #b7c0cd)",
  revised: "var(--gantt-revised, #4f6bed)",
  actual: "var(--gantt-actual, #2bb673)",
  critical: "var(--gantt-critical, #e8553e)",
  today: "var(--gantt-today, #f0a020)",
  surface: "var(--gantt-surface, #ffffff)",
  groupBar: "var(--gantt-group, #1e2430)",
};

interface Row {
  kind: "group" | "task";
  id: string;
  task?: GanttTask;
  groupName?: string;
  critCount?: number;
  total?: number;
}

export function Gantt({
  tasks,
  dependencies = [],
  projectStart,
  asOf,
  view = "combined",
  dayWidth = 16,
  rowHeight = 40,
  groupLabels = {},
  onTaskChange,
  className,
  style,
}: GanttProps) {
  const { schedule, dateAt, asOfOffset, criticalSet, hasCycle } = useGantt({
    tasks,
    dependencies,
    projectStart,
    asOf,
  });

  // Flatten into group headers + task rows, preserving input order.
  const rows = useMemo<Row[]>(() => buildRows(tasks, criticalSet), [tasks, criticalSet]);

  // Map each task id to its visual row index (groups occupy rows too).
  const rowIndex = useMemo(() => {
    const m: Record<string, number> = {};
    rows.forEach((r, i) => {
      if (r.kind === "task") m[r.id] = i;
    });
    return m;
  }, [rows]);

  const totalDays = Math.max(schedule.projectEnd + 4, 14);
  const chartW = totalDays * dayWidth;
  const chartH = rows.length * rowHeight;

  return (
    <div
      className={className}
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(280px, 360px) 1fr",
        font: "13px/1.4 ui-sans-serif, system-ui, sans-serif",
        color: C.text,
        background: C.surface,
        border: `1px solid ${C.gridStrong}`,
        borderRadius: 10,
        overflow: "hidden",
        ...style,
      }}
    >
      {hasCycle && (
        <div
          style={{
            gridColumn: "1 / -1",
            padding: "8px 14px",
            background: "#fde8e4",
            color: C.critical,
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          Dependency cycle detected — fix the loop to schedule these tasks.
        </div>
      )}

      {/* ---- Left: data table ---- */}
      <div style={{ borderRight: `1px solid ${C.gridStrong}`, minWidth: 0 }}>
        <TableHeader rowHeight={rowHeight} />
        {rows.map((r) =>
          r.kind === "group" ? (
            <GroupRow key={r.id} row={r} rowHeight={rowHeight} />
          ) : (
            <TaskTableRow
              key={r.id}
              task={r.task!}
              s={schedule.byId[r.id]}
              dateAt={dateAt}
              rowHeight={rowHeight}
              onTaskChange={onTaskChange}
            />
          )
        )}
      </div>

      {/* ---- Right: chart ---- */}
      <div style={{ overflowX: "auto", position: "relative" }}>
        <TimeAxis
          totalDays={totalDays}
          dayWidth={dayWidth}
          rowHeight={rowHeight}
          dateAt={dateAt}
        />
        <div style={{ position: "relative", width: chartW, height: chartH }}>
          <GridLines
            totalDays={totalDays}
            dayWidth={dayWidth}
            height={chartH}
            dateAt={dateAt}
          />
          <TodayLine offset={asOfOffset} dayWidth={dayWidth} height={chartH} />
          <DependencyLayer
            dependencies={dependencies}
            schedule={schedule}
            rowIndex={rowIndex}
            dayWidth={dayWidth}
            rowHeight={rowHeight}
            width={chartW}
            height={chartH}
            criticalSet={criticalSet}
          />
          {rows.map((r, i) =>
            r.kind === "task" ? (
              <BarRow
                key={r.id}
                task={r.task!}
                s={schedule.byId[r.id]}
                top={i * rowHeight}
                rowHeight={rowHeight}
                dayWidth={dayWidth}
                view={view}
                critical={criticalSet.has(r.id)}
                onTaskChange={onTaskChange}
              />
            ) : null
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Left table
// ---------------------------------------------------------------------------

function TableHeader({ rowHeight }: { rowHeight: number }) {
  const cell: React.CSSProperties = {
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: C.muted,
    fontWeight: 600,
  };
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 64px 64px 52px 46px",
        alignItems: "center",
        gap: 6,
        padding: "0 12px",
        height: rowHeight,
        borderBottom: `1px solid ${C.gridStrong}`,
      }}
    >
      <span style={cell}>Work package</span>
      <span style={{ ...cell, textAlign: "right" }}>Start</span>
      <span style={{ ...cell, textAlign: "right" }}>Finish</span>
      <span style={{ ...cell, textAlign: "right" }}>Dur</span>
      <span style={{ ...cell, textAlign: "right" }}>Slack</span>
    </div>
  );
}

function GroupRow({ row, rowHeight }: { row: Row; rowHeight: number }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "0 12px",
        height: rowHeight,
        background: "#f7f8fa",
        borderBottom: `1px solid ${C.grid}`,
        fontWeight: 600,
      }}
    >
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: C.surface,
          background: C.groupBar,
          borderRadius: 4,
          padding: "1px 6px",
        }}
      >
        {row.id}
      </span>
      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {row.groupName}
      </span>
      <span style={{ fontSize: 11, color: C.muted, fontVariantNumeric: "tabular-nums" }}>
        {row.total} ·{" "}
        <span style={{ color: row.critCount ? C.critical : C.muted }}>{row.critCount} crit</span>
      </span>
    </div>
  );
}

function TaskTableRow({
  task,
  s,
  dateAt,
  rowHeight,
  onTaskChange,
}: {
  task: GanttTask;
  s: { es: number; ef: number; slack: number; critical: boolean };
  dateAt: (o: number) => Date;
  rowHeight: number;
  onTaskChange?: GanttProps["onTaskChange"];
}) {
  const num: React.CSSProperties = {
    textAlign: "right",
    fontVariantNumeric: "tabular-nums",
    fontSize: 12,
    color: C.muted,
  };
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 64px 64px 52px 46px",
        alignItems: "center",
        gap: 6,
        padding: "0 12px",
        height: rowHeight,
        borderBottom: `1px solid ${C.grid}`,
        borderLeft: `3px solid ${s.critical ? C.critical : "transparent"}`,
      }}
    >
      <span
        style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        title={task.name}
      >
        {task.name}
      </span>
      <span style={num}>{shortDate(dateAt(s.es))}</span>
      <span style={num}>{shortDate(dateAt(s.ef))}</span>
      <span style={{ ...num, color: C.text }}>
        {onTaskChange && !task.isMilestone ? (
          <Stepper
            value={task.duration}
            onChange={(d) => onTaskChange(task.id, { duration: d })}
          />
        ) : (
          `${task.duration}d`
        )}
      </span>
      <span style={{ ...num, color: s.slack <= 0 ? C.critical : C.muted, fontWeight: s.slack <= 0 ? 600 : 400 }}>
        {Math.round(s.slack)}d
      </span>
    </div>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const btn: React.CSSProperties = {
    width: 16,
    height: 16,
    lineHeight: "14px",
    textAlign: "center",
    border: `1px solid ${C.gridStrong}`,
    borderRadius: 4,
    background: C.surface,
    cursor: "pointer",
    color: C.muted,
    fontSize: 12,
    padding: 0,
  };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
      <button style={btn} onClick={() => onChange(Math.max(1, value - 1))} aria-label="decrease">
        –
      </button>
      <span style={{ minWidth: 22, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{value}d</span>
      <button style={btn} onClick={() => onChange(value + 1)} aria-label="increase">
        +
      </button>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Time axis + grid
// ---------------------------------------------------------------------------

function TimeAxis({
  totalDays,
  dayWidth,
  rowHeight,
  dateAt,
}: {
  totalDays: number;
  dayWidth: number;
  rowHeight: number;
  dateAt: (o: number) => Date;
}) {
  const ticks = useMemo(() => weekTicks(totalDays), [totalDays]);
  return (
    <div
      style={{
        position: "relative",
        height: rowHeight,
        width: totalDays * dayWidth,
        borderBottom: `1px solid ${C.gridStrong}`,
      }}
    >
      {ticks.map((t) => (
        <div
          key={t}
          style={{
            position: "absolute",
            left: t * dayWidth,
            top: 0,
            height: rowHeight,
            display: "flex",
            alignItems: "center",
            paddingLeft: 4,
            fontSize: 11,
            color: C.muted,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {shortDate(dateAt(t))}
        </div>
      ))}
    </div>
  );
}

function GridLines({
  totalDays,
  dayWidth,
  height,
  dateAt,
}: {
  totalDays: number;
  dayWidth: number;
  height: number;
  dateAt: (o: number) => Date;
}) {
  const ticks = useMemo(() => weekTicks(totalDays), [totalDays]);
  return (
    <>
      {ticks.map((t) => {
        const isMonthStart = dateAt(t).getDate() <= 7;
        return (
          <div
            key={t}
            style={{
              position: "absolute",
              left: t * dayWidth,
              top: 0,
              width: 1,
              height,
              background: isMonthStart ? C.gridStrong : C.grid,
            }}
          />
        );
      })}
    </>
  );
}

function TodayLine({ offset, dayWidth, height }: { offset: number; dayWidth: number; height: number }) {
  if (offset <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: offset * dayWidth,
        top: 0,
        width: 2,
        height,
        background: C.today,
        zIndex: 5,
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Bars
// ---------------------------------------------------------------------------

function BarRow({
  task,
  s,
  top,
  rowHeight,
  dayWidth,
  view,
  critical,
  onTaskChange,
}: {
  task: GanttTask;
  s: { es: number; ef: number };
  top: number;
  rowHeight: number;
  dayWidth: number;
  view: GanttView;
  critical: boolean;
  onTaskChange?: GanttProps["onTaskChange"];
}) {
  const barH = Math.min(18, rowHeight - 16);
  const y = top + (rowHeight - barH) / 2;

  if (task.isMilestone) {
    const x = s.es * dayWidth;
    return (
      <div
        style={{
          position: "absolute",
          left: x - barH / 2,
          top: top + (rowHeight - barH) / 2,
          width: barH,
          height: barH,
          background: critical ? C.critical : C.revised,
          transform: "rotate(45deg)",
          borderRadius: 3,
        }}
        title={task.name}
      />
    );
  }

  const showBaseline =
    (view === "baseline" || view === "combined") && task.baselineStart != null;
  const showActual =
    (view === "actual" || view === "combined") &&
    (task.actualStart != null || (task.progress ?? 0) > 0);

  const revX = s.es * dayWidth;
  const revW = Math.max((s.ef - s.es) * dayWidth, 4);

  const baseColor = critical ? C.critical : C.revised;

  const baseStart = task.baselineStart ?? s.es;
  const baseDur = task.baselineDuration ?? task.duration;
  const baseEnd = baseStart + baseDur;
  const overrun = s.ef - baseEnd; // >0 means slipped past baseline finish

  return (
    <>
      {/* baseline outline */}
      {showBaseline && (
        <div
          style={{
            position: "absolute",
            left: baseStart * dayWidth,
            top: y - 3,
            width: Math.max(baseDur * dayWidth, 4),
            height: barH + 6,
            border: `1px dashed ${C.baseline}`,
            borderRadius: 5,
            boxSizing: "border-box",
          }}
        />
      )}

      {/* revised / planned bar */}
      <div
        style={{
          position: "absolute",
          left: revX,
          top: y,
          width: revW,
          height: barH,
          background: view === "baseline" ? "transparent" : baseColor,
          border: view === "baseline" ? `1.5px solid ${baseColor}` : "none",
          borderRadius: 5,
          display: "flex",
          alignItems: "center",
          paddingLeft: 6,
          color: C.surface,
          fontSize: 11,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          overflow: "hidden",
        }}
        title={`${task.name} · ${task.duration}d`}
      >
        {revW > 28 ? `${task.duration}d` : ""}
      </div>

      {/* overrun hatch tail */}
      {showActual && overrun > 0 && (
        <div
          style={{
            position: "absolute",
            left: baseEnd * dayWidth,
            top: y,
            width: overrun * dayWidth,
            height: barH,
            borderRadius: "0 5px 5px 0",
            backgroundImage:
              "repeating-linear-gradient(45deg, rgba(232,85,62,0.55) 0 4px, rgba(232,85,62,0.15) 4px 8px)",
          }}
        />
      )}

      {/* actual progress underline */}
      {showActual && (
        <div
          style={{
            position: "absolute",
            left: revX,
            top: y + barH + 1,
            width: Math.max(revW * Math.min(task.progress ?? 0, 1), 2),
            height: 3,
            background: C.actual,
            borderRadius: 2,
          }}
        />
      )}

      {/* drag-resize handle */}
      {onTaskChange && (
        <ResizeHandle
          left={revX + revW}
          top={y}
          height={barH}
          dayWidth={dayWidth}
          start={s.es}
          onResize={(days) => onTaskChange(task.id, { duration: Math.max(1, days) })}
        />
      )}
    </>
  );
}

function ResizeHandle({
  left,
  top,
  height,
  dayWidth,
  start,
  onResize,
}: {
  left: number;
  top: number;
  height: number;
  dayWidth: number;
  start: number;
  onResize: (days: number) => void;
}) {
  const dragging = useRef(false);
  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    dragging.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const parent = (e.currentTarget as HTMLElement).parentElement!;
    const rect = parent.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const days = Math.round(x / dayWidth) - start;
    if (days >= 1) onResize(days);
  };
  const onUp = (e: React.PointerEvent) => {
    dragging.current = false;
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
  };
  return (
    <div
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      style={{
        position: "absolute",
        left: left - 4,
        top,
        width: 8,
        height,
        cursor: "ew-resize",
        touchAction: "none",
        zIndex: 6,
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Dependency arrows
// ---------------------------------------------------------------------------

function DependencyLayer({
  dependencies,
  schedule,
  rowIndex,
  dayWidth,
  rowHeight,
  width,
  height,
  criticalSet,
}: {
  dependencies: Dependency[];
  schedule: { byId: Record<string, { es: number; ef: number }> };
  rowIndex: Record<string, number>;
  dayWidth: number;
  rowHeight: number;
  width: number;
  height: number;
  criticalSet: Set<string>;
}) {
  const paths = useMemo(() => {
    const out: { d: string; crit: boolean; key: string }[] = [];
    for (const dep of dependencies) {
      const a = schedule.byId[dep.from];
      const b = schedule.byId[dep.to];
      const ra = rowIndex[dep.from];
      const rb = rowIndex[dep.to];
      if (!a || !b || ra == null || rb == null) continue;

      const type = dep.type ?? "FS";
      const ay = ra * rowHeight + rowHeight / 2;
      const by = rb * rowHeight + rowHeight / 2;
      const ax = (type === "SS" || type === "SF" ? a.es : a.ef) * dayWidth;
      const bx = (type === "FF" || type === "SF" ? b.ef : b.es) * dayWidth;

      const crit = criticalSet.has(dep.from) && criticalSet.has(dep.to);
      out.push({ key: `${dep.from}-${dep.to}`, crit, d: elbow(ax, ay, bx, by) });
    }
    return out;
  }, [dependencies, schedule, rowIndex, dayWidth, rowHeight, criticalSet]);

  return (
    <svg
      width={width}
      height={height}
      style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none", zIndex: 4 }}
    >
      <defs>
        <marker id="ah" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill={C.critical} />
        </marker>
        <marker id="ahg" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill={C.muted} />
        </marker>
      </defs>
      {paths.map((p) => (
        <path
          key={p.key}
          d={p.d}
          fill="none"
          stroke={p.crit ? C.critical : C.muted}
          strokeWidth={p.crit ? 1.6 : 1}
          markerEnd={`url(#${p.crit ? "ah" : "ahg"})`}
        />
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function buildRows(tasks: GanttTask[], criticalSet: Set<string>): Row[] {
  const rows: Row[] = [];
  let current: string | null = null;
  const groupTasks: Record<string, GanttTask[]> = {};

  for (const t of tasks) {
    const g = t.group ?? "";
    (groupTasks[g] ||= []).push(t);
  }

  for (const t of tasks) {
    const g = t.group ?? "";
    if (g && g !== current) {
      current = g;
      const members = groupTasks[g];
      rows.push({
        kind: "group",
        id: g,
        groupName: t.meta?.groupName as string | undefined,
        total: members.length,
        critCount: members.filter((m) => criticalSet.has(m.id)).length,
      });
    }
    rows.push({ kind: "task", id: t.id, task: t });
  }
  return rows;
}

/** Orthogonal connector: out the right of A, down/up, into the left of B. */
function elbow(ax: number, ay: number, bx: number, by: number): string {
  const midX = Math.max(ax + 10, bx - 12);
  if (bx >= ax) {
    return `M ${ax} ${ay} H ${midX} V ${by} H ${bx - 2}`;
  }
  // successor sits to the left — route around
  return `M ${ax} ${ay} H ${ax + 8} V ${(ay + by) / 2} H ${bx - 8} V ${by} H ${bx - 2}`;
}

/** Week-spaced tick offsets (every 7 days), starting at 0. */
function weekTicks(totalDays: number): number[] {
  const out: number[] = [];
  for (let d = 0; d <= totalDays; d += 7) out.push(d);
  return out;
}
