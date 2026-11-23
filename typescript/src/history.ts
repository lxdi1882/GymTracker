import { estimateStrength, type LiftChartTarget } from './progression.ts';
import type { RankedDetail, RankedSummary } from './ranking.ts';
import type { Split } from './training-plan.ts';
import type { Workout, WorkoutSet } from './workout.ts';

export type HomeTrainingHistory = {
  weekStart: string;
  trainingDays: string[];
  latest: { day: string; totalSets: number; exerciseId: string | null } | null;
};

export type HistoryDay = { day: string; workoutCount: number; recordCount?: number };

export type HistoryLift = { exerciseId: string; totalSets: number; highlight: WorkoutSet | null };

export type HistorySession = {
  id: string;
  completedAt: string;
  durationSeconds: number;
  lifts: HistoryLift[];
  rank?: RankedSummary;
  split?: Split;
};

export type HistoryWorkout = { workout: Workout; rank: RankedDetail; reconstructed: boolean };

const pad = (value: number) => String(value).padStart(2, '0');

export function trainingDay(date: Date) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateForDay(day: string) {
  const [year, month, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
}

export function shiftMonth(month: string, offset: number) {
  const date = dateForDay(month);
  date.setMonth(date.getMonth() + offset, 1);
  return trainingDay(date).slice(0, 7);
}

export function calendarDays(month: string) {
  const first = dateForDay(month);
  const next = dateForDay(shiftMonth(month, 1));
  next.setDate(0);
  const leading = (first.getDay() + 6) % 7;
  const cells = Math.ceil((leading + next.getDate()) / 7) * 7;
  return Array.from({ length: cells }, (_, index) => {
    const day = index - leading + 1;
    return day < 1 || day > next.getDate() ? null : `${month}-${pad(day)}`;
  });
}

export function highlightSet(sets: WorkoutSet[]) {
  return sets.reduce<WorkoutSet | null>((best, set) => {
    if (set.isWarmup) return best;
    if (!best) return set;
    const score = estimateStrength(set) ?? -1;
    const bestScore = estimateStrength(best) ?? -1;
    if (score !== bestScore) return score > bestScore ? set : best;
    if (set.weightKg !== best.weightKg) return set.weightKg > best.weightKg ? set : best;
    return set.reps > best.reps ? set : best;
  }, null);
}

export function workoutChartTarget(workout: Pick<Workout, 'id' | 'completedAt'>, sets: WorkoutSet[]): LiftChartTarget | null {
  const weighted = sets.filter((set) => !set.isWarmup && set.weightKg > 0);
  if (!weighted.length) return null;
  const metric = weighted.some((set) => estimateStrength(set) !== null) ? 'strength' : 'weight';
  return { workoutId: workout.id, completedAt: workout.completedAt, metric };
}
