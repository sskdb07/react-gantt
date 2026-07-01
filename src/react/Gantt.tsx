import {
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { useGantt } from "./useGantt";
import { themeVars } from "./theme";
import type { ThemeInput } from "./theme";
import { shortDate } from "../core";
import type { Dependency, GanttTask, ScheduleResult } from "../core";

export type GanttView = "baseline" | "revised" | "actual" | "combined";

/** Columns available in the left work-package table. */
export type ColumnKey =
  | "baselineStart"
  | "baselineFinish"
  | "start"
  | "finish"
  | "duration"
  | "slack"
  | "progress"
  | "actualDur"
  | "variance"
  | "spi";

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
  /** which columns the left table shows, in order */
  columns?: ColumnKey[];
  /** show/hide the left work-package table */
  showTable?: boolean;
  /** paint the zero-slack chain in the critical colour */
  showCritical?: boolean;
  /** shade Sat/Sun columns */
  showWeekends?: boolean;
  /** group ids collapsed on first render */
  defaultCollapsed?: string[];
  /** "light" | "dark" | partial token overrides */
  theme?: ThemeInput;
  /** called on drag-resize / duration edit; you own the state */
  onTaskChange?: (id: string, patch: Partial<GanttTask>) => void;
  /** called when a dependency's remove (×) badge is clicked; you own the state */
  onDependencyRemove?: (dep: Dependency) => void;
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
  groupTint: "var(--gantt-group-tint, #f7f8fa)",
  weekend: "var(--gantt-weekend, #f4f6f9)",
  accentSoft: "var(--gantt-accent-soft, #eef1fd)",
  /** text/marks on a coloured bar — light in both themes */
  onBar: "var(--gantt-on-bar, #ffffff)",
};

export const COLS: Record<ColumnKey, { label: string; width: number }> = {
  baselineStart: { label: "Baseline start", width: 104 },
  baselineFinish: { label: "Baseline finish", width: 108 },
  start: { label: "Start", width: 84 },
  finish: { label: "Finish", width: 84 },
  duration: { label: "Duration", width: 84 },
  slack: { label: "Slack", width: 64 },
  progress: { label: "Progress", width: 76 },
  actualDur: { label: "Actual dur", width: 84 },
  variance: { label: "Variance", width: 80 },
  spi: { label: "SPI", width: 64 },
};

const NAME_W = 240;
const DEFAULT_COLUMNS: ColumnKey[] = [
  "baselineStart",
  "baselineFinish",
  "duration",
  "slack",
];

interface Row {
  kind: "group" | "task";
  id: string;
  task?: GanttTask;
  groupName?: string;
  critCount?: number;
  total?: number;
  /** group span in day-offsets (for the summary bar) */
  spanEs?: number;
  spanEf?: number;
  collapsed?: boolean;
}

export function Gantt({
  tasks,
  dependencies = [],
  projectStart,
  asOf,
  view = "combined",
  dayWidth = 16,
  rowHeight = 44,
  groupLabels = {},
  columns = DEFAULT_COLUMNS,
  showTable = true,
  showCritical = true,
  showWeekends = true,
  defaultCollapsed = [],
  theme,
  onTaskChange,
  onDependencyRemove,
  className,
  style,
}: GanttProps) {
  const { schedule, dateAt, asOfOffset, criticalSet: rawCriticalSet, hasCycle } =
    useGantt({ tasks, dependencies, projectStart, asOf });

  const criticalSet = showCritical ? rawCriticalSet : EMPTY_SET;

  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => new Set(defaultCollapsed)
  );
  const toggleGroup = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const activeCols = useMemo(
    () => columns.filter((c) => COLS[c]),
    [columns]
  );

  // Flatten into group headers + task rows, preserving input order.
  const rows = useMemo<Row[]>(
    () => buildRows(tasks, schedule, criticalSet, collapsed, groupLabels),
    [tasks, schedule, criticalSet, collapsed, groupLabels]
  );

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

  const leftWidth =
    NAME_W + activeCols.reduce((a, c) => a + COLS[c].width, 0) + 24;

  return (
    <div
      className={className}
      style={{
        display: "grid",
        gridTemplateColumns: showTable ? `${leftWidth}px 1fr` : "1fr",
        font: "13px/1.4 ui-sans-serif, system-ui, sans-serif",
        color: C.text,
        background: C.surface,
        border: `1px solid ${C.gridStrong}`,
        borderRadius: 10,
        overflow: "hidden",
        // only pin vars when a theme is given, so a themed ancestor can cascade
        ...(theme != null ? themeVars(theme) : null),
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
      {showTable && (
        <div style={{ borderRight: `1px solid ${C.gridStrong}`, minWidth: 0 }}>
          <TableHeader rowHeight={rowHeight} cols={activeCols} />
          {rows.map((r) =>
            r.kind === "group" ? (
              <GroupRow
                key={r.id}
                row={r}
                rowHeight={rowHeight}
                onToggle={() => toggleGroup(r.id)}
              />
            ) : (
              <TaskTableRow
                key={r.id}
                task={r.task!}
                s={schedule.byId[r.id]}
                dateAt={dateAt}
                asOf={asOfOffset}
                rowHeight={rowHeight}
                cols={activeCols}
                onTaskChange={onTaskChange}
              />
            )
          )}
        </div>
      )}

      {/* ---- Right: chart ---- */}
      <div style={{ overflowX: "auto", position: "relative" }}>
        <TimeAxis
          totalDays={totalDays}
          dayWidth={dayWidth}
          rowHeight={rowHeight}
          dateAt={dateAt}
        />
        <div style={{ position: "relative", width: chartW, height: chartH }}>
          {showWeekends && (
            <WeekendLayer
              totalDays={totalDays}
              dayWidth={dayWidth}
              height={chartH}
              dateAt={dateAt}
            />
          )}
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
            onRemove={onDependencyRemove}
          />
          {rows.map((r, i) =>
            r.kind === "group" ? (
              <GroupBar
                key={r.id}
                row={r}
                top={i * rowHeight}
                rowHeight={rowHeight}
                dayWidth={dayWidth}
              />
            ) : (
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
            )
          )}
        </div>
      </div>
    </div>
  );
}

const EMPTY_SET: Set<string> = new Set();

// ---------------------------------------------------------------------------
// Left table
// ---------------------------------------------------------------------------

function gridTemplate(cols: ColumnKey[]): string {
  return `minmax(160px, 1fr) ${cols.map((c) => `${COLS[c].width}px`).join(" ")}`;
}

function TableHeader({ rowHeight, cols }: { rowHeight: number; cols: ColumnKey[] }) {
  const cell: React.CSSProperties = {
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: C.muted,
    fontWeight: 600,
    textAlign: "right",
  };
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: gridTemplate(cols),
        alignItems: "center",
        gap: 8,
        padding: "0 12px",
        height: rowHeight,
        borderBottom: `1px solid ${C.gridStrong}`,
      }}
    >
      <span style={{ ...cell, textAlign: "left" }}>Work package</span>
      {cols.map((c) => (
        <span key={c} style={cell}>
          {COLS[c].label}
        </span>
      ))}
    </div>
  );
}

/** Down-pointing chevron that rotates to point right when collapsed. */
function Chevron({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      width={12}
      height={12}
      viewBox="0 0 12 12"
      style={{
        flex: "none",
        color: C.muted,
        transform: collapsed ? "rotate(-90deg)" : "none",
        transition: "transform .12s ease",
      }}
    >
      <path
        d="M2.5 4.5 L6 8 L9.5 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GroupRow({
  row,
  rowHeight,
  onToggle,
}: {
  row: Row;
  rowHeight: number;
  onToggle: () => void;
}) {
  return (
    <div
      onClick={onToggle}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "0 12px",
        height: rowHeight,
        background: C.groupTint,
        borderBottom: `1px solid ${C.grid}`,
        fontWeight: 600,
        cursor: "pointer",
        userSelect: "none",
      }}
    >
      <Chevron collapsed={!!row.collapsed} />
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: C.revised,
        }}
      >
        {row.id}
      </span>
      <span
        style={{
          flex: 1,
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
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
  asOf,
  rowHeight,
  cols,
  onTaskChange,
}: {
  task: GanttTask;
  s: { es: number; ef: number; slack: number; critical: boolean };
  dateAt: (o: number) => Date;
  asOf: number;
  rowHeight: number;
  cols: ColumnKey[];
  onTaskChange?: GanttProps["onTaskChange"];
}) {
  const num: React.CSSProperties = {
    textAlign: "right",
    fontVariantNumeric: "tabular-nums",
    fontSize: 12,
    color: C.muted,
  };

  const baseStart = task.baselineStart ?? s.es;
  const baseDur = task.baselineDuration ?? task.duration;
  const baseEnd = baseStart + baseDur;
  const variance = s.ef - baseEnd;
  const signed = (n: number) => (n > 0 ? `+${n}d` : n < 0 ? `${n}d` : "0d");

  const renderCell = (c: ColumnKey) => {
    switch (c) {
      case "baselineStart":
        return <span style={num}>{shortDate(dateAt(baseStart))}</span>;
      case "baselineFinish":
        return <span style={num}>{shortDate(dateAt(baseStart + baseDur))}</span>;
      case "start":
        return <span style={num}>{shortDate(dateAt(s.es))}</span>;
      case "finish":
        return <span style={num}>{shortDate(dateAt(s.ef))}</span>;
      case "duration":
        return (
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
        );
      case "slack":
        return (
          <span
            style={{
              ...num,
              color: s.slack <= 0 ? C.critical : C.muted,
              fontWeight: s.slack <= 0 ? 600 : 400,
            }}
          >
            {Math.round(s.slack)}d
          </span>
        );
      case "progress":
        return <span style={num}>{Math.round((task.progress ?? 0) * 100)}%</span>;
      case "actualDur":
        return (
          <span style={num}>
            {task.actualStart != null && task.actualEnd != null
              ? `${task.actualEnd - task.actualStart}d`
              : "—"}
          </span>
        );
      case "variance":
        return (
          <span
            style={{
              ...num,
              color: variance > 0 ? C.critical : variance < 0 ? C.actual : C.muted,
            }}
          >
            {signed(variance)}
          </span>
        );
      case "spi": {
        const span = s.ef - s.es;
        const planned = span > 0 ? clamp((asOf - s.es) / span, 0, 1) : 1;
        return (
          <span style={num}>
            {planned > 0 ? ((task.progress ?? 0) / planned).toFixed(2) : "—"}
          </span>
        );
      }
    }
  };

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: gridTemplate(cols),
        alignItems: "center",
        gap: 8,
        padding: "0 12px",
        height: rowHeight,
        borderBottom: `1px solid ${C.grid}`,
        borderLeft: `3px solid ${s.critical ? C.critical : "transparent"}`,
      }}
    >
      <span
        style={{
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          paddingLeft: 16,
        }}
        title={task.name}
      >
        {task.name}
      </span>
      {cols.map((c) => (
        <span key={c}>{renderCell(c)}</span>
      ))}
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
  const { weeks, months } = useMemo(
    () => axisTicks(totalDays, dateAt),
    [totalDays, dateAt]
  );
  return (
    <div
      style={{
        position: "relative",
        height: rowHeight,
        width: totalDays * dayWidth,
        borderBottom: `1px solid ${C.gridStrong}`,
      }}
    >
      {/* month band */}
      {months.map((m) => (
        <div
          key={`m${m.offset}`}
          style={{
            position: "absolute",
            left: m.offset * dayWidth + 4,
            top: 6,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: 0.4,
            color: C.text,
          }}
        >
          {m.label}
        </div>
      ))}
      {/* week ticks (day-of-month) */}
      {weeks.map((t) => (
        <div
          key={`w${t}`}
          style={{
            position: "absolute",
            left: t * dayWidth + 4,
            top: rowHeight - 18,
            fontSize: 11,
            color: C.muted,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {dateAt(t).getDate()}
        </div>
      ))}
    </div>
  );
}

function WeekendLayer({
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
  const bands = useMemo(() => {
    const out: number[] = [];
    for (let o = 0; o < totalDays; o++) {
      const day = dateAt(o).getDay();
      if (day === 0 || day === 6) out.push(o);
    }
    return out;
  }, [totalDays, dateAt]);
  return (
    <>
      {bands.map((o) => (
        <div
          key={o}
          style={{
            position: "absolute",
            left: o * dayWidth,
            top: 0,
            width: dayWidth,
            height,
            background: C.weekend,
          }}
        />
      ))}
    </>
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
  const { weeks, monthSet } = useMemo(() => {
    const { weeks, months } = axisTicks(totalDays, dateAt);
    return { weeks, monthSet: new Set(months.map((m) => m.offset)) };
  }, [totalDays, dateAt]);
  return (
    <>
      {weeks.map((t) => (
        <div
          key={t}
          style={{
            position: "absolute",
            left: t * dayWidth,
            top: 0,
            width: 1,
            height,
            background: monthSet.has(t) ? C.gridStrong : C.grid,
          }}
        />
      ))}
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

function GroupBar({
  row,
  top,
  rowHeight,
  dayWidth,
}: {
  row: Row;
  top: number;
  rowHeight: number;
  dayWidth: number;
}) {
  if (row.spanEs == null || row.spanEf == null) return null;
  const x = row.spanEs * dayWidth;
  const w = Math.max((row.spanEf - row.spanEs) * dayWidth, 2);
  const barH = 6;
  const y = top + (rowHeight - barH) / 2;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: x,
          top: top + 4,
          fontSize: 10,
          fontWeight: 700,
          color: C.muted,
        }}
      >
        {row.id}
      </div>
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: w,
          height: barH,
          background: C.groupBar,
          borderRadius: 2,
        }}
      />
      {/* end caps */}
      {[x, x + w].map((cx, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: cx - (i === 0 ? 0 : 3),
            top: y,
            width: 3,
            height: barH + 4,
            background: C.groupBar,
          }}
        />
      ))}
    </>
  );
}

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
  const barH = Math.min(20, rowHeight - 18);
  const y = top + (rowHeight - barH) / 2;

  // grab-offset within the bar at pointer-down, so the bar doesn't jump
  const dragRef = useRef<{ off: number } | null>(null);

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

  const pct = Math.round((task.progress ?? 0) * 100);
  const delayLabel =
    overrun > 0 ? `+${overrun}d` : overrun < 0 ? `${overrun}d` : "on time";

  // Drag the whole bar to reschedule: sets `mustStartOn`, which CPM honours as
  // a lower bound (a link-constrained task won't move earlier than its predecessors).
  const chartX = (e: React.PointerEvent) => {
    const parent = (e.currentTarget as HTMLElement).parentElement!;
    return e.clientX - parent.getBoundingClientRect().left;
  };
  const onBarDown = (e: React.PointerEvent) => {
    if (!onTaskChange) return;
    e.preventDefault();
    dragRef.current = { off: chartX(e) - revX };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onBarMove = (e: React.PointerEvent) => {
    if (!onTaskChange || !dragRef.current) return;
    const newStart = Math.max(0, Math.round((chartX(e) - dragRef.current.off) / dayWidth));
    if (newStart !== s.es) onTaskChange(task.id, { mustStartOn: newStart });
  };
  const onBarUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
  };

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
            borderRadius: 8,
            boxSizing: "border-box",
          }}
        />
      )}

      {/* revised / planned pill */}
      <div
        onPointerDown={onBarDown}
        onPointerMove={onBarMove}
        onPointerUp={onBarUp}
        style={{
          position: "absolute",
          left: revX,
          top: y,
          width: revW,
          height: barH,
          background: view === "baseline" ? "transparent" : baseColor,
          border: view === "baseline" ? `1.5px solid ${baseColor}` : "none",
          borderRadius: barH / 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: C.onBar,
          fontSize: 11,
          fontWeight: 700,
          fontVariantNumeric: "tabular-nums",
          overflow: "hidden",
          cursor: onTaskChange ? "grab" : "default",
          touchAction: onTaskChange ? "none" : undefined,
        }}
        title={`${task.name} · ${task.duration}d`}
      >
        {revW > 24 ? `${task.duration}d` : ""}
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
            borderRadius: `0 ${barH / 2}px ${barH / 2}px 0`,
            backgroundImage:
              "repeating-linear-gradient(45deg, rgba(43,182,115,0.85) 0 4px, rgba(43,182,115,0.3) 4px 8px)",
          }}
        />
      )}

      {/* actual progress underline */}
      {showActual && (
        <div
          style={{
            position: "absolute",
            left: revX,
            top: y + barH - 4,
            width: Math.max(revW * Math.min(task.progress ?? 0, 1), 2),
            height: 3,
            background: C.actual,
            borderRadius: 2,
          }}
        />
      )}

      {/* progress · delay label */}
      {showActual && (
        <div
          style={{
            position: "absolute",
            left: revX + revW + 8,
            top: y,
            height: barH,
            display: "flex",
            alignItems: "center",
            fontSize: 11,
            fontWeight: 600,
            color: overrun > 0 ? C.critical : C.muted,
            whiteSpace: "nowrap",
          }}
        >
          {pct}% · {delayLabel}
        </div>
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
  onRemove,
}: {
  dependencies: Dependency[];
  schedule: { byId: Record<string, { es: number; ef: number }> };
  rowIndex: Record<string, number>;
  dayWidth: number;
  rowHeight: number;
  width: number;
  height: number;
  criticalSet: Set<string>;
  onRemove?: (dep: Dependency) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);

  const paths = useMemo(() => {
    const out: {
      d: string;
      crit: boolean;
      key: string;
      mx: number;
      my: number;
      dep: Dependency;
    }[] = [];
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
      out.push({
        key: `${dep.from}-${dep.to}`,
        crit,
        d: elbow(ax, ay, bx, by),
        // badge sits on the first vertical drop, just after the predecessor
        mx: ax + 10,
        my: (ay + by) / 2,
        dep,
      });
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
        <marker
          id="ah"
          markerUnits="userSpaceOnUse"
          markerWidth="13"
          markerHeight="13"
          refX="9"
          refY="5"
          orient="auto"
        >
          <path d="M0,0 L10,5 L0,10 Z" fill={C.critical} />
        </marker>
        <marker
          id="ahg"
          markerUnits="userSpaceOnUse"
          markerWidth="10"
          markerHeight="10"
          refX="7"
          refY="4"
          orient="auto"
        >
          <path d="M0,0 L8,4 L0,8 Z" fill={C.muted} />
        </marker>
      </defs>
      {paths.map((p) => {
        const active = hovered === p.key;
        return (
          <g
            key={p.key}
            onMouseEnter={onRemove ? () => setHovered(p.key) : undefined}
            onMouseLeave={onRemove ? () => setHovered(null) : undefined}
            style={{ pointerEvents: onRemove ? "auto" : "none" }}
          >
            {/* fat invisible hit area so the thin connector is easy to hover */}
            {onRemove && (
              <path
                d={p.d}
                fill="none"
                stroke="transparent"
                strokeWidth={14}
                style={{ pointerEvents: "stroke" }}
              />
            )}
            <path
              d={p.d}
              fill="none"
              stroke={active || p.crit ? C.critical : C.muted}
              strokeWidth={active ? 2.4 : p.crit ? 2 : 1.2}
              strokeLinejoin="round"
              strokeLinecap="round"
              markerEnd={`url(#${p.crit || active ? "ah" : "ahg"})`}
            />
            {onRemove && active && (
              <g
                transform={`translate(${p.mx}, ${p.my})`}
                style={{ cursor: "pointer", pointerEvents: "auto" }}
                onClick={() => {
                  setHovered(null);
                  onRemove(p.dep);
                }}
              >
                <title>Remove dependency</title>
                <circle r={9} fill={C.critical} stroke={C.surface} strokeWidth={1.5} />
                <path
                  d="M -3.2 -3.2 L 3.2 3.2 M 3.2 -3.2 L -3.2 3.2"
                  stroke={C.onBar}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function buildRows(
  tasks: GanttTask[],
  schedule: ScheduleResult,
  criticalSet: Set<string>,
  collapsed: Set<string>,
  groupLabels: Record<string, string>
): Row[] {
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
      let spanEs = Infinity;
      let spanEf = -Infinity;
      for (const m of members) {
        const sm = schedule.byId[m.id];
        if (!sm) continue;
        spanEs = Math.min(spanEs, sm.es);
        spanEf = Math.max(spanEf, sm.ef);
      }
      rows.push({
        kind: "group",
        id: g,
        groupName:
          groupLabels[g] ?? (t.meta?.groupName as string | undefined),
        total: members.length,
        critCount: members.filter((m) => criticalSet.has(m.id)).length,
        spanEs: Number.isFinite(spanEs) ? spanEs : undefined,
        spanEf: Number.isFinite(spanEf) ? spanEf : undefined,
        collapsed: collapsed.has(g),
      });
    }
    if (g && collapsed.has(g)) continue;
    rows.push({ kind: "task", id: t.id, task: t });
  }
  return rows;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

interface Pt {
  x: number;
  y: number;
}

/**
 * Orthogonal connector with rounded corners: out the right of A, then into the
 * left of B so the arrowhead always points rightward into the target. When B
 * starts too close to (or left of) A's finish, route down and back around
 * instead of doubling back.
 */
function elbow(ax: number, ay: number, bx: number, by: number): string {
  const arm = 12;
  const midY = (ay + by) / 2;
  const pts: Pt[] =
    bx - ax >= arm
      ? [
          { x: ax, y: ay },
          { x: ax + arm, y: ay },
          { x: ax + arm, y: by },
          { x: bx, y: by },
        ]
      : [
          { x: ax, y: ay },
          { x: ax + arm, y: ay },
          { x: ax + arm, y: midY },
          { x: bx - arm, y: midY },
          { x: bx - arm, y: by },
          { x: bx, y: by },
        ];
  return roundedPath(pts, 8);
}

/** Polyline through `pts` with each interior corner rounded to radius `r`. */
function roundedPath(pts: Pt[], r: number): string {
  const n = (v: number) => Math.round(v * 10) / 10;
  let d = `M ${n(pts[0].x)} ${n(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const d1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const d2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (d1 === 0 || d2 === 0) {
      d += ` L ${n(p1.x)} ${n(p1.y)}`;
      continue;
    }
    const rr = Math.min(r, d1 / 2, d2 / 2);
    const c1 = { x: p1.x + ((p0.x - p1.x) / d1) * rr, y: p1.y + ((p0.y - p1.y) / d1) * rr };
    const c2 = { x: p1.x + ((p2.x - p1.x) / d2) * rr, y: p1.y + ((p2.y - p1.y) / d2) * rr };
    d += ` L ${n(c1.x)} ${n(c1.y)} Q ${n(p1.x)} ${n(p1.y)} ${n(c2.x)} ${n(c2.y)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${n(last.x)} ${n(last.y)}`;
  return d;
}

/**
 * Week-spaced tick offsets (every 7 days) plus the day-offset where each
 * calendar month first appears — for the two-tier month/week axis.
 */
function axisTicks(
  totalDays: number,
  dateAt: (o: number) => Date
): { weeks: number[]; months: { offset: number; label: string }[] } {
  const weeks: number[] = [];
  const months: { offset: number; label: string }[] = [];
  let lastMonth = -1;
  for (let d = 0; d <= totalDays; d += 7) {
    weeks.push(d);
    const date = dateAt(d);
    const m = date.getMonth();
    if (m !== lastMonth) {
      lastMonth = m;
      months.push({
        offset: d,
        label: date.toLocaleDateString("en-GB", { month: "short" }).toUpperCase(),
      });
    }
  }
  return { weeks, months };
}
