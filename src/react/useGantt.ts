import { useMemo } from "react";
import {
  runCPM,
  computeEVM,
  addDays,
  diffDays,
} from "../core";
import type {
  Dependency,
  EvmMetrics,
  GanttTask,
  ScheduleResult,
} from "../core";

export interface UseGanttOptions {
  tasks: GanttTask[];
  dependencies?: Dependency[];
  /** Calendar date that day-offset 0 maps to. */
  projectStart: Date;
  /** "Today" for earned-value + the today marker. Date or day-offset. */
  asOf?: Date | number;
}

export interface UseGanttResult {
  schedule: ScheduleResult;
  evm: EvmMetrics;
  /** day-offset → Date */
  dateAt: (offset: number) => Date;
  projectStart: Date;
  projectEndDate: Date;
  /** "today" expressed as a day-offset */
  asOfOffset: number;
  criticalSet: Set<string>;
  hasCycle: boolean;
}

/**
 * Derives the full schedule from tasks + dependencies. Pure: it owns no state,
 * so the parent stays the single source of truth and edits flow back through
 * its own setState. The CPM/EVM solve is memoised on the inputs, so re-renders
 * that don't touch tasks cost nothing.
 */
export function useGantt(opts: UseGanttOptions): UseGanttResult {
  const { tasks, dependencies = [], projectStart, asOf } = opts;

  const schedule = useMemo(
    () => runCPM(tasks, dependencies),
    [tasks, dependencies]
  );

  const asOfOffset = useMemo(() => {
    if (asOf == null) return 0;
    return typeof asOf === "number" ? asOf : diffDays(projectStart, asOf);
  }, [asOf, projectStart]);

  const evm = useMemo(
    () => computeEVM(tasks, schedule, asOfOffset),
    [tasks, schedule, asOfOffset]
  );

  const criticalSet = useMemo(
    () => new Set(schedule.criticalPath),
    [schedule]
  );

  const dateAt = useMemo(
    () => (offset: number) => addDays(projectStart, offset),
    [projectStart]
  );

  return {
    schedule,
    evm,
    dateAt,
    projectStart,
    projectEndDate: addDays(projectStart, schedule.projectEnd),
    asOfOffset,
    criticalSet,
    hasCycle: !!schedule.cycle,
  };
}
