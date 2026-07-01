import { useMemo, useRef, useState } from "react";
import { Gantt, COLS } from "./Gantt";
import type { ColumnKey, GanttView } from "./Gantt";
import { themeVars } from "./theme";
import type { ThemeInput } from "./theme";
import { useGantt } from "./useGantt";
import { shortDate } from "../core";
import type { Dependency, GanttTask, ScheduleResult } from "../core";

export type GroupBy = "milestone" | "none";
export type SortBy = "milestone" | "start" | "finish" | "duration" | "slack" | "name";
export type Zoom = "week" | "month" | "quarter";

export interface TimelineProps {
  tasks: GanttTask[];
  dependencies?: Dependency[];
  projectStart: Date;
  asOf?: Date | number;
  view?: GanttView;
  groupLabels?: Record<string, string>;
  /** "light" | "dark" | partial token overrides */
  theme?: ThemeInput;
  /** label shown in the plan selector pill, e.g. "Plan · building" */
  planName?: string;
  /** initial Display settings */
  defaultColumns?: ColumnKey[];
  defaultZoom?: Zoom;
  defaultGroupBy?: GroupBy;
  defaultSortBy?: SortBy;
  /** state edits flow back to you */
  onTaskChange?: (id: string, patch: Partial<GanttTask>) => void;
  onDependencyRemove?: (dep: Dependency) => void;
  /** toolbar actions — buttons render only when a handler is supplied */
  onSelectPlan?: () => void;
  onToday?: () => void;
  onAddWorkPackage?: () => void;
  onSimulateActuals?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

const ZOOM_DAY_WIDTH: Record<Zoom, number> = { week: 28, month: 14, quarter: 6 };

const ALL_COLUMNS: ColumnKey[] = [
  "baselineStart",
  "baselineFinish",
  "start",
  "finish",
  "duration",
  "slack",
  "progress",
  "actualDur",
  "variance",
  "spi",
];

// Palette reads the same CSS custom properties the Gantt uses, so a `theme`
// set on the Timeline root cascades to every inline style below.
const P = {
  text: "var(--gantt-text, #1e2430)",
  muted: "var(--gantt-muted, #8a93a3)",
  line: "var(--gantt-grid-strong, #e2e6ec)",
  surface: "var(--gantt-surface, #ffffff)",
  appBg: "var(--gantt-app-bg, #f2f4f7)",
  accent: "var(--gantt-revised, #4f6bed)",
  accentTint: "var(--gantt-accent-soft, #eef1fd)",
  critical: "var(--gantt-critical, #e8553e)",
  actual: "var(--gantt-actual, #2bb673)",
};

export function Timeline({
  tasks,
  dependencies = [],
  projectStart: projectStartProp,
  asOf,
  view = "combined",
  groupLabels = {},
  theme,
  planName = "Live plan",
  defaultColumns = ["baselineStart", "baselineFinish", "duration", "slack"],
  defaultZoom = "month",
  defaultGroupBy = "milestone",
  defaultSortBy = "milestone",
  onTaskChange,
  onDependencyRemove,
  onSelectPlan,
  onToday,
  onAddWorkPackage,
  onSimulateActuals,
  className,
  style,
}: TimelineProps) {
  // Display settings own their own state; the date picker makes projectStart editable.
  const [projectStart, setProjectStart] = useState(projectStartProp);
  const [groupBy, setGroupBy] = useState<GroupBy>(defaultGroupBy);
  const [sortBy, setSortBy] = useState<SortBy>(defaultSortBy);
  const [zoom, setZoom] = useState<Zoom>(defaultZoom);
  const [columns, setColumns] = useState<ColumnKey[]>(defaultColumns);
  const [showCritical, setShowCritical] = useState(true);
  const [showTable, setShowTable] = useState(true);
  const [displayOpen, setDisplayOpen] = useState(false);

  // One solve here powers the KPI cards and schedule-aware sorting.
  const g = useGantt({ tasks, dependencies, projectStart, asOf });

  const arranged = useMemo(
    () => arrangeTasks(tasks, g.schedule, groupBy, sortBy),
    [tasks, g.schedule, groupBy, sortBy]
  );

  const toggleColumn = (c: ColumnKey) =>
    setColumns((cs) =>
      // keep chip order stable to canonical ALL_COLUMNS order
      cs.includes(c)
        ? cs.filter((x) => x !== c)
        : ALL_COLUMNS.filter((x) => x === c || cs.includes(x))
    );

  return (
    <div
      className={className}
      style={{
        ...themeVars(theme),
        font: "14px/1.4 ui-sans-serif, system-ui, sans-serif",
        color: P.text,
        background: P.appBg,
        padding: 20,
        borderRadius: 16,
        ...style,
      }}
    >
      <Kpis tasks={tasks} g={g} projectStart={projectStart} />

      {/* ---- toolbar ---- */}
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "10px 4px",
          flexWrap: "wrap",
        }}
      >
        <Legend />

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ToolbarButton onClick={onSelectPlan} dashed>
            ⑂ {planName}
          </ToolbarButton>
          {onToday && <ToolbarButton onClick={onToday}>◎ Today</ToolbarButton>}
          {onAddWorkPackage && (
            <ToolbarButton onClick={onAddWorkPackage}>+ Work package</ToolbarButton>
          )}
          {onSimulateActuals && (
            <ToolbarButton onClick={onSimulateActuals}>⚗ Simulate actuals</ToolbarButton>
          )}
          <ToolbarButton onClick={() => setDisplayOpen((o) => !o)} active={displayOpen} dot>
            ⚙ Display
          </ToolbarButton>

          {displayOpen && (
            <DisplayMenu
              onClose={() => setDisplayOpen(false)}
              groupBy={groupBy}
              setGroupBy={setGroupBy}
              sortBy={sortBy}
              setSortBy={setSortBy}
              zoom={zoom}
              setZoom={setZoom}
              projectStart={projectStart}
              setProjectStart={setProjectStart}
              showCritical={showCritical}
              setShowCritical={setShowCritical}
              showTable={showTable}
              setShowTable={setShowTable}
              columns={columns}
              toggleColumn={toggleColumn}
            />
          )}
        </div>
      </div>

      <Gantt
        tasks={arranged}
        dependencies={dependencies}
        projectStart={projectStart}
        asOf={asOf}
        view={view}
        dayWidth={ZOOM_DAY_WIDTH[zoom]}
        columns={columns}
        groupLabels={groupLabels}
        showTable={showTable}
        showCritical={showCritical}
        theme={theme}
        onTaskChange={onTaskChange}
        onDependencyRemove={onDependencyRemove}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPI cards
// ---------------------------------------------------------------------------

function Kpis({
  tasks,
  g,
  projectStart,
}: {
  tasks: GanttTask[];
  g: ReturnType<typeof useGantt>;
  projectStart: Date;
}) {
  const { schedule, evm, projectEndDate, criticalSet } = g;

  // baseline project finish (max baseline end), for the forecast delta
  const baselineEnd = useMemo(() => {
    let max = 0;
    for (const t of tasks) {
      const bs = t.baselineStart ?? schedule.byId[t.id]?.es ?? 0;
      const bd = t.baselineDuration ?? t.duration;
      max = Math.max(max, bs + bd);
    }
    return max;
  }, [tasks, schedule]);
  const finishDelta = schedule.projectEnd - baselineEnd;

  const { avgDelay, startedCount } = useMemo(() => {
    let sum = 0;
    let n = 0;
    for (const t of tasks) {
      const started = (t.progress ?? 0) > 0 || t.actualStart != null;
      if (!started) continue;
      const s = schedule.byId[t.id];
      if (!s) continue;
      const baseEnd =
        (t.baselineStart ?? s.es) + (t.baselineDuration ?? t.duration);
      sum += s.ef - baseEnd;
      n += 1;
    }
    return { avgDelay: n ? sum / n : 0, startedCount: n };
  }, [tasks, schedule]);

  const cards: { label: string; value: string; sub: string; tone?: "good" | "bad" }[] = [
    {
      label: "Project start",
      value: shortDate(projectStart),
      sub: String(projectStart.getFullYear()),
    },
    {
      label: "Forecast finish",
      value: shortDate(projectEndDate),
      sub:
        finishDelta === 0
          ? "on baseline"
          : `${finishDelta > 0 ? "+" : ""}${finishDelta}d vs baseline`,
      tone: finishDelta > 0 ? "bad" : undefined,
    },
    {
      label: "Duration",
      value: `${schedule.durationDays} days`,
      sub: `${tasks.length} work packages`,
    },
    {
      label: "% Complete",
      value: `${Math.round(evm.percentComplete * 100)}%`,
      sub: "earned value · cost-weighted",
    },
    {
      label: "SPI",
      value: evm.spi.toFixed(2),
      sub: evm.spi >= 1 ? "on / ahead" : "behind schedule",
      tone: evm.spi >= 1 ? "good" : "bad",
    },
    {
      label: "Avg delay",
      value: `${avgDelay > 0 ? "+" : ""}${avgDelay.toFixed(1)}d`,
      sub: "across started WPs",
      tone: avgDelay > 0 ? "bad" : startedCount ? "good" : undefined,
    },
    {
      label: "Critical path",
      value: `${criticalSet.size} WPs`,
      sub: "zero-slack chain",
      tone: "bad",
    },
  ];

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))`,
        gap: 12,
        marginBottom: 4,
      }}
    >
      {cards.map((c) => (
        <div
          key={c.label}
          style={{
            background: P.surface,
            border: `1px solid ${P.line}`,
            borderRadius: 12,
            padding: "12px 16px",
          }}
        >
          <div
            style={{
              fontSize: 10,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: P.muted,
              fontWeight: 600,
            }}
          >
            {c.label}
          </div>
          <div
            style={{
              fontSize: 24,
              fontWeight: 700,
              margin: "4px 0 2px",
              color: c.tone === "bad" ? P.critical : c.tone === "good" ? P.actual : P.text,
            }}
          >
            {c.value}
          </div>
          <div style={{ fontSize: 11, color: P.muted }}>{c.sub}</div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toolbar bits
// ---------------------------------------------------------------------------

function Legend() {
  const item = (swatch: React.ReactNode, label: string) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: P.muted }}>
      {swatch}
      {label}
    </span>
  );
  const box = (bg: string, border?: string) => (
    <span
      style={{
        width: 22,
        height: 12,
        borderRadius: 3,
        background: bg,
        border: border ? `1px solid ${border}` : "none",
        display: "inline-block",
      }}
    />
  );
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 13 }}>
      {item(box(P.accent), "Plan")}
      {item(box(P.critical), "Critical path")}
      {item(
        <span
          style={{
            width: 12,
            height: 12,
            background: P.accent,
            transform: "rotate(45deg)",
            borderRadius: 2,
            display: "inline-block",
          }}
        />,
        "Milestone"
      )}
      {item(box("var(--gantt-weekend, #f4f6f9)", P.line), "Weekend")}
    </div>
  );
}

function ToolbarButton({
  children,
  onClick,
  active,
  dashed,
  dot,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
  dashed?: boolean;
  dot?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "7px 14px",
        borderRadius: 9,
        border: `1px ${dashed ? "dashed" : "solid"} ${active ? P.accent : P.line}`,
        background: active ? P.accentTint : P.surface,
        color: active ? P.accent : P.text,
        fontSize: 13,
        fontWeight: 500,
        cursor: "pointer",
        whiteSpace: "nowrap",
      }}
    >
      {children}
      {dot && (
        <span
          style={{
            position: "absolute",
            top: 6,
            right: 8,
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: P.accent,
          }}
        />
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Display menu
// ---------------------------------------------------------------------------

function DisplayMenu({
  onClose,
  groupBy,
  setGroupBy,
  sortBy,
  setSortBy,
  zoom,
  setZoom,
  projectStart,
  setProjectStart,
  showCritical,
  setShowCritical,
  showTable,
  setShowTable,
  columns,
  toggleColumn,
}: {
  onClose: () => void;
  groupBy: GroupBy;
  setGroupBy: (v: GroupBy) => void;
  sortBy: SortBy;
  setSortBy: (v: SortBy) => void;
  zoom: Zoom;
  setZoom: (v: Zoom) => void;
  projectStart: Date;
  setProjectStart: (d: Date) => void;
  showCritical: boolean;
  setShowCritical: (v: boolean) => void;
  showTable: boolean;
  setShowTable: (v: boolean) => void;
  columns: ColumnKey[];
  toggleColumn: (c: ColumnKey) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <>
      {/* click-away backdrop */}
      <div
        onClick={onClose}
        style={{ position: "fixed", inset: 0, zIndex: 20 }}
      />
      <div
        ref={ref}
        style={{
          position: "absolute",
          top: "calc(100% + 8px)",
          right: 0,
          width: 340,
          background: P.surface,
          border: `1px solid ${P.line}`,
          borderRadius: 14,
          boxShadow: "0 12px 40px rgba(30,36,48,0.16)",
          padding: 18,
          zIndex: 21,
        }}
      >
        <MenuRow label="Group by">
          <Select
            value={groupBy}
            onChange={(v) => setGroupBy(v as GroupBy)}
            options={[
              { value: "milestone", label: "Milestone" },
              { value: "none", label: "None" },
            ]}
          />
        </MenuRow>
        <MenuRow label="Sort by">
          <Select
            value={sortBy}
            onChange={(v) => setSortBy(v as SortBy)}
            options={[
              { value: "milestone", label: "Milestone order" },
              { value: "start", label: "Start date" },
              { value: "finish", label: "Finish date" },
              { value: "duration", label: "Duration" },
              { value: "slack", label: "Slack" },
              { value: "name", label: "Name" },
            ]}
          />
        </MenuRow>
        <MenuRow label="Zoom">
          <Select
            value={zoom}
            onChange={(v) => setZoom(v as Zoom)}
            options={[
              { value: "week", label: "Week" },
              { value: "month", label: "Month" },
              { value: "quarter", label: "Quarter" },
            ]}
          />
        </MenuRow>
        <MenuRow label="Project start">
          <input
            type="date"
            value={toInputDate(projectStart)}
            onChange={(e) => {
              const d = fromInputDate(e.target.value);
              if (d) setProjectStart(d);
            }}
            style={{
              width: 150,
              padding: "7px 10px",
              borderRadius: 8,
              border: `1px solid ${P.line}`,
              fontSize: 13,
              color: P.text,
              fontFamily: "inherit",
            }}
          />
        </MenuRow>

        <div style={{ height: 1, background: P.line, margin: "14px 0" }} />

        <ToggleRow label="Critical path" value={showCritical} onChange={setShowCritical} />
        <ToggleRow label="Show work-package table" value={showTable} onChange={setShowTable} />

        <div
          style={{
            fontSize: 10,
            letterSpacing: 0.6,
            textTransform: "uppercase",
            color: P.muted,
            fontWeight: 600,
            margin: "16px 0 10px",
          }}
        >
          Table columns
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {ALL_COLUMNS.map((c) => {
            const on = columns.includes(c);
            return (
              <button
                key={c}
                onClick={() => toggleColumn(c)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 16,
                  border: `1px solid ${on ? P.accent : P.line}`,
                  background: on ? P.accentTint : P.surface,
                  color: on ? P.accent : P.muted,
                  fontWeight: on ? 600 : 400,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                {COLS[c].label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

function MenuRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 14,
      }}
    >
      <span style={{ fontSize: 14, color: P.text }}>{label}</span>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
      }}
    >
      <span style={{ fontSize: 14 }}>{label}</span>
      <button
        onClick={() => onChange(!value)}
        aria-pressed={value}
        style={{
          width: 40,
          height: 22,
          borderRadius: 11,
          border: "none",
          background: value ? P.accent : P.line,
          position: "relative",
          cursor: "pointer",
          transition: "background .12s",
          padding: 0,
        }}
      >
        <span
          style={{
            position: "absolute",
            top: 2,
            left: value ? 20 : 2,
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: "#fff",
            transition: "left .12s",
          }}
        />
      </button>
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: 168,
        padding: "7px 10px",
        borderRadius: 8,
        border: `1px solid ${P.line}`,
        fontSize: 13,
        color: P.text,
        background: P.surface,
        fontFamily: "inherit",
        cursor: "pointer",
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/** Reorder tasks for display: keep groups contiguous, sort within each. */
function arrangeTasks(
  tasks: GanttTask[],
  schedule: ScheduleResult,
  groupBy: GroupBy,
  sortBy: SortBy
): GanttTask[] {
  const cmp = comparator(sortBy, schedule);

  if (groupBy === "none") {
    const flat = tasks.map((t) => ({ ...t, group: undefined }));
    return sortBy === "milestone" ? flat : flat.sort(cmp);
  }

  const order: string[] = [];
  const buckets = new Map<string, GanttTask[]>();
  for (const t of tasks) {
    const key = t.group ?? "";
    if (!buckets.has(key)) {
      buckets.set(key, []);
      order.push(key);
    }
    buckets.get(key)!.push(t);
  }
  const out: GanttTask[] = [];
  for (const key of order) {
    const members = buckets.get(key)!;
    out.push(...(sortBy === "milestone" ? members : [...members].sort(cmp)));
  }
  return out;
}

function comparator(
  sortBy: SortBy,
  schedule: ScheduleResult
): (a: GanttTask, b: GanttTask) => number {
  switch (sortBy) {
    case "start":
      return (a, b) => (schedule.byId[a.id]?.es ?? 0) - (schedule.byId[b.id]?.es ?? 0);
    case "finish":
      return (a, b) => (schedule.byId[a.id]?.ef ?? 0) - (schedule.byId[b.id]?.ef ?? 0);
    case "slack":
      return (a, b) =>
        (schedule.byId[a.id]?.slack ?? 0) - (schedule.byId[b.id]?.slack ?? 0);
    case "duration":
      return (a, b) => a.duration - b.duration;
    case "name":
      return (a, b) => a.name.localeCompare(b.name);
    default:
      return () => 0;
  }
}

function toInputDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function fromInputDate(v: string): Date | null {
  const [y, m, d] = v.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}
