import type { Exercise } from './exercises.ts';
import { estimateStrength, supportsRepChart, type LiftChartTarget } from './progression.ts';
import type { RankedDetail, RankedSummary } from './ranking.ts';
import type { Split } from './training-plan.ts';
import type { Workout, WorkoutSet } from './workout.ts';
import type { SessionAssessment } from './workout-results.ts';

export type HomeTrainingHistory = {
  weekStart: string;
  trainingDays: string[];
  latest: { day: string; totalSets: number; exerciseId: string | null } | null;
};

export type HistoryDay = { day: string; workoutCount: number; recordCount?: number; routineName?: string };

export type HistoryLift = { exerciseId: string; totalSets: number; workingSets: number; highlight: WorkoutSet | null };

export type HistoryRankSummary = { grade: RankedSummary['grade'] | SessionAssessment['grade']; recordCount: number; legacy?: boolean };

export type HistorySession = {
  id: string;
  completedAt: string;
  durationSeconds: number;
  lifts: HistoryLift[];
  rank?: HistoryRankSummary;
  split?: Split;
  routineName?: string;
};

export type HistoryWorkout = { workout: Workout; rank: RankedDetail | null; assessment?: SessionAssessment; reconstructed: boolean };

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

export const muscleRanges = [
  { id: 'today', label: 'Today' },
  { id: 'month', label: 'Last 30 days' },
  { id: 'quarter', label: 'Last 3 months' },
  { id: 'year', label: 'Last year' },
] as const;

export type MuscleRange = (typeof muscleRanges)[number]['id'];

export function muscleRangeStart(today: string, range: MuscleRange): string {
  const date = dateForDay(today);
  if (range === 'today') return today;
  if (range === 'month') {
    date.setDate(date.getDate() - 29);
    return trainingDay(date);
  }
  const startMonth = dateForDay(shiftMonth(today.slice(0, 7), range === 'quarter' ? -3 : -12));
  const lastDay = new Date(startMonth.getFullYear(), startMonth.getMonth() + 1, 0).getDate();
  startMonth.setDate(Math.min(date.getDate(), lastDay));
  return trainingDay(startMonth);
}

export function previousMusclePeriod(start: string, end: string) {
  const dayMs = 24 * 60 * 60 * 1000;
  const first = Date.parse(start);
  const days = Math.round((Date.parse(end) - first) / dayMs) + 1;
  return {
    start: new Date(first - days * dayMs).toISOString().slice(0, 10),
    end: new Date(first - dayMs).toISOString().slice(0, 10),
  };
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

export function workoutChartTarget(workout: Pick<Workout, 'id' | 'completedAt'>, sets: WorkoutSet[], exerciseId?: string): LiftChartTarget | null {
  const weighted = sets.filter((set) => !set.isWarmup && set.weightKg > 0);
  const focus = { workoutId: workout.id, completedAt: workout.completedAt };
  if (!weighted.length) {
    return exerciseId && supportsRepChart(exerciseId) && sets.some((set) => !set.isWarmup)
      ? { ...focus, metric: 'reps' } : null;
  }
  return { ...focus, metric: weighted.some((set) => estimateStrength(set) !== null) ? 'strength' : 'weight' };
}

function withSetShares<T extends { sets: number }>(groups: T[], total: number) {
  return groups.map((group) => ({ ...group, percent: Math.round(group.sets / total * 100) }));
}

export function muscleSetBreakdown(lifts: readonly Pick<HistoryLift, 'exerciseId' | 'workingSets'>[], catalog: readonly Exercise[]) {
  const exercises = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const counts = new Map<string, { name: string; sets: number; subgroups: Map<string, { name: string; sets: number }> }>();
  let total = 0;
  for (const { exerciseId, workingSets } of lifts) {
    if (workingSets <= 0) continue;
    const exercise = exercises.get(exerciseId);
    const name = exercise?.muscleGroup.trim() || 'Other';
    const key = name.toLowerCase();
    const group = counts.get(key) ?? { name, sets: 0, subgroups: new Map() };
    const target = exercise?.subTarget.trim() || 'Unspecified';
    const targetKey = target.toLowerCase();
    let subgroupName = target;
    if (key === 'arms') {
      if (targetKey.startsWith('triceps')) subgroupName = 'Triceps';
      if (targetKey.startsWith('biceps')) subgroupName = 'Biceps';
    }
    if (key === 'chest' && ['upper', 'mid', 'lower'].includes(targetKey)) subgroupName = `${target} chest`;

    const subgroupKey = subgroupName.toLowerCase();
    const subgroup = group.subgroups.get(subgroupKey) ?? { name: subgroupName, sets: 0 };
    subgroup.sets += workingSets;
    group.subgroups.set(subgroupKey, subgroup);
    group.sets += workingSets;
    counts.set(key, group);
    total += workingSets;
  }

  const bySets = (a: { name: string; sets: number }, b: { name: string; sets: number }) =>
    b.sets - a.sets || a.name.localeCompare(b.name);
  const groupsBySets = [...counts.values()].sort(bySets);
  const breakdown = withSetShares(groupsBySets, total).map(({ name, sets, percent, subgroups }) => ({
    name, sets, percent, subgroups: withSetShares([...subgroups.values()].sort(bySets), sets),
  }));
  return { total, breakdown };
}

const muscleRegionGroups = {
  Upper: ['upper', 'upper body', 'chest', 'back', 'shoulders', 'arms', 'biceps', 'triceps', 'forearms', 'delts', 'lats', 'traps'],
  Lower: ['lower', 'lower body', 'legs', 'quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'],
  Core: ['core', 'abs', 'abdominals', 'obliques'],
};
type MuscleRegion = keyof typeof muscleRegionGroups | 'Other';
const muscleRegions: MuscleRegion[] = ['Upper', 'Lower', 'Core', 'Other'];
const regionByMuscle = new Map<string, MuscleRegion>();
for (const [region, groups] of Object.entries(muscleRegionGroups)) {
  for (const group of groups) regionByMuscle.set(group, region as MuscleRegion);
}

export function muscleRegionBreakdown({ breakdown, total }: ReturnType<typeof muscleSetBreakdown>) {
  const counts = { Upper: 0, Lower: 0, Core: 0, Other: 0 };
  for (const { name, sets } of breakdown) {
    const group = name.trim().toLowerCase().replace(/[-_]+/g, ' ');
    counts[regionByMuscle.get(group) ?? 'Other'] += sets;
  }
  return withSetShares(
    muscleRegions.filter((name) => counts[name] > 0).map((name) => ({ name, sets: counts[name] })),
    total,
  );
}

export function largestMuscleShareChange(current: ReturnType<typeof muscleSetBreakdown>, previous: ReturnType<typeof muscleSetBreakdown>) {
  if (!current.total || !previous.total) return null;

  const older = new Map(previous.breakdown.map(({ name, sets }) => [name.toLowerCase(), sets / previous.total]));
  const changes = current.breakdown.map(({ name, sets }) => ({
    name, points: Math.round((sets / current.total - (older.get(name.toLowerCase()) ?? 0)) * 100),
  }));
  const currentNames = new Set(current.breakdown.map(({ name }) => name.toLowerCase()));
  for (const { name, sets } of previous.breakdown) {
    if (!currentNames.has(name.toLowerCase())) changes.push({ name, points: -Math.round(sets / previous.total * 100) });
  }
  return changes.reduce((largest, change) => Math.abs(change.points) > Math.abs(largest.points) ? change : largest);
}
