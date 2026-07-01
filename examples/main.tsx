import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
// Import straight from source so edits to the library hot-reload with no build step.
import { Timeline } from "../src/react";
import type { Dependency, GanttTask } from "../src/core";

const projectStart = new Date(2026, 2, 2); // Mon Mar 2, 2026

const groupLabels: Record<string, string> = {
  M0: "Preconstruction",
  M1: "Foundation",
  M2: "Plinth & ground slab",
};

const initialTasks: GanttTask[] = [
  // ---- M0 Preconstruction ----
  { id: "t1", group: "M0", name: "Advance for JSW commissioning", duration: 3, baselineStart: 0, baselineDuration: 3, actualStart: 0, progress: 1, cost: 20 },
  { id: "t2", group: "M0", name: "Site survey, layout marking & clearing", duration: 3, baselineStart: 1, baselineDuration: 3, actualStart: 1, progress: 1, cost: 25 },
  { id: "m0", group: "M0", name: "Mobilisation complete", duration: 0, isMilestone: true },

  // ---- M1 Foundation ----
  { id: "t3", group: "M1", name: "Excavation for footings", duration: 6, baselineStart: 6, baselineDuration: 6, progress: 0.4, cost: 60 },
  { id: "t4", group: "M1", name: "PCC & footing RCC", duration: 8, baselineStart: 12, baselineDuration: 8, cost: 80 },
  { id: "t5", group: "M1", name: "Column starters up to plinth", duration: 5, baselineStart: 20, baselineDuration: 5, cost: 45 },

  // ---- M2 Plinth & ground slab ----
  { id: "t6", group: "M2", name: "TMT Fe550D supply (plinth)", duration: 15, baselineStart: 25, baselineDuration: 15, cost: 120 },
  { id: "t7", group: "M2", name: "UG sump 6000L — RCC watertank", duration: 3, baselineStart: 25, baselineDuration: 3, cost: 30 },
  { id: "t8", group: "M2", name: "Septic tank & soak pit", duration: 3, baselineStart: 25, baselineDuration: 3, cost: 28 },
  { id: "t9", group: "M2", name: "Backfill upto ground level", duration: 2, baselineStart: 27, baselineDuration: 2, cost: 15 },
  { id: "t10", group: "M2", name: "Backfill upto plinth level", duration: 4, baselineStart: 29, baselineDuration: 4, cost: 22 },
  { id: "t11", group: "M2", name: "Shuttering to plinth beams", duration: 7, baselineStart: 33, baselineDuration: 7, cost: 40 },
  { id: "t12", group: "M2", name: "Reinforcement — cut, bend & place", duration: 14, baselineStart: 40, baselineDuration: 14, cost: 90 },
  { id: "t13", group: "M2", name: "RCC M20 in plinth beams", duration: 3, baselineStart: 54, baselineDuration: 3, cost: 35 },
];

const initialDependencies: Dependency[] = [
  { from: "t1", to: "t2", type: "FS" },
  { from: "t2", to: "m0", type: "FS" },
  { from: "m0", to: "t3", type: "FS" },
  { from: "t3", to: "t4", type: "FS" },
  { from: "t4", to: "t5", type: "FS" },
  { from: "t5", to: "t6", type: "FS" },
  { from: "t5", to: "t7", type: "SS" },
  { from: "t5", to: "t8", type: "SS" },
  { from: "t6", to: "t11", type: "FS" },
  { from: "t9", to: "t10", type: "FS" },
  { from: "t11", to: "t12", type: "FS" },
  { from: "t12", to: "t13", type: "FS" },
];

function App() {
  const [tasks, setTasks] = useState<GanttTask[]>(initialTasks);
  const [dependencies, setDependencies] = useState<Dependency[]>(initialDependencies);
  const [seq, setSeq] = useState(1);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  // keep the page background in sync with the chosen theme
  useEffect(() => {
    document.body.style.background = theme === "dark" ? "#0d0f14" : "#f2f4f7";
    document.body.style.color = theme === "dark" ? "#e6e9ef" : "#1e2430";
  }, [theme]);

  const onTaskChange = (id: string, patch: Partial<GanttTask>) =>
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  // Removing a dependency changes the CPM input → critical path recomputes.
  const onDependencyRemove = (dep: Dependency) =>
    setDependencies((ds) => ds.filter((d) => !(d.from === dep.from && d.to === dep.to)));

  // Toolbar actions — real behaviour so the buttons visibly do something.
  const addWorkPackage = () => {
    const id = `new${seq}`;
    setSeq((n) => n + 1);
    setTasks((ts) => [
      ...ts,
      { id, group: "M2", name: `New work package ${seq}`, duration: 4, baselineStart: 57, baselineDuration: 4, cost: 20 },
    ]);
  };

  const simulateActuals = () =>
    setTasks((ts) =>
      ts.map((t) =>
        t.isMilestone ? t : { ...t, progress: Math.min(1, Math.round(Math.random() * 10) / 10) }
      )
    );

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "0 0 16px" }}>
        <h1 style={{ margin: 0 }}>Timeline</h1>
        <button
          onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
          style={{
            padding: "8px 14px",
            borderRadius: 9,
            border: "1px solid",
            borderColor: theme === "dark" ? "#333a45" : "#e2e6ec",
            background: theme === "dark" ? "#1b1f27" : "#fff",
            color: "inherit",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          {theme === "dark" ? "☀ Light mode" : "🌙 Dark mode"}
        </button>
      </div>
      <Timeline
        tasks={tasks}
        dependencies={dependencies}
        projectStart={projectStart}
        asOf={20}
        groupLabels={groupLabels}
        theme={theme}
        planName="Plan · building"
        onTaskChange={onTaskChange}
        onDependencyRemove={onDependencyRemove}
        onToday={() => {}}
        onAddWorkPackage={addWorkPackage}
        onSimulateActuals={simulateActuals}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
