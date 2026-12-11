import { exerciseLoad } from './exercises.ts';
import type { SetTarget } from './routines.ts';
import { displayWeight, formatWeight, type WeightUnit } from './weight-units.ts';
import { sameSetLoad, type WorkoutSet } from './workout.ts';

export const liftTrendLimit = 12;

export type LiftTrendPoint = {
  id: string;
  day: string;
  completedAt: string;
  weightKg: number;
  reps: number;
  estimate: number;
};

export type LiftMetric = 'strength' | 'weight' | 'reps' | 'pin';
export type LiftRange = 'month' | 'quarter' | 'all';
export type LiftChartTarget = { workoutId: string; completedAt: string; metric: LiftMetric };
export type LiftPerformancePoint = Omit<LiftTrendPoint, 'estimate'> & { value: number; pinLevel?: number };
export type LiftPerformance = { points: LiftPerformancePoint[]; sessionCount: number };
export type LiftRecords = { bestEstimate: number | null; heaviestWeight: number | null; bestRepsByPin?: Record<number, number> };

// Leave room for the two most recent sessions when sampling a long trend.
export const liftPlotSlots = 71;
export const pinScoreRepScale = 30;

// Pin scores compare sets on the same machine without estimating kilograms.
export function pinPerformanceScore(pinLevel: number, reps: number) {
  return pinLevel * (pinScoreRepScale + reps) / pinScoreRepScale;
}

export function supportsRepChart(exerciseId: string) {
  const mode = exerciseLoad(exerciseId);
  return mode === 'bodyweight-plus-added' || mode === 'reps-only';
}

export function liftRangeStart(now: Date, range: LiftRange) {
  if (range === 'all') return null;
  const start = new Date(now);
  start.setDate(start.getDate() - (range === 'month' ? 30 : 90));
  return start.toISOString();
}

export type ExerciseBaseline = { completedAt: string; sets: WorkoutSet[] };

export type StrengthChange = { exerciseId: string; previous: number | null; current: number | null };
export type StrengthRecord = WorkoutSet & {
  exerciseId: string;
  completedAt: string;
  day?: string;
  kind: 'weight' | 'strength';
};
export type WeeklyProgress = {
  improvements: (StrengthChange & { gain: number })[];
  records: StrengthRecord[];
  recordCount: number;
  comparedCount: number;
};

export function estimateStrength(set: WorkoutSet) {
  if (set.isWarmup || set.pinLevel !== undefined || set.weightKg <= 0 || set.reps > 10) return null;
  return set.reps === 1 ? set.weightKg : set.weightKg * (1 + set.reps / 30);
}

export function weekBoundaries(now: Date) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const prior = new Date(start);
  prior.setDate(prior.getDate() - 7);
  return { start: start.toISOString(), prior: prior.toISOString(), through: now.toISOString() };
}

export function weeklyProgress(changes: StrengthChange[], records: StrengthRecord[]): WeeklyProgress {
  const comparable = changes.filter(({ previous, current }) => previous != null && current != null);
  const bestRecords = new Map<string, StrengthRecord>();
  for (const record of records) {
    const key = `${record.exerciseId}:${record.kind}`;
    const previous = bestRecords.get(key);
    const score = (item: StrengthRecord) => item.kind === 'weight' ? item.weightKg : estimateStrength(item) ?? 0;
    if (!previous || score(record) > score(previous)) bestRecords.set(key, record);
  }
  return {
    improvements: comparable.map((change) => ({
      ...change,
      gain: Math.round(((change.current ?? 0) - (change.previous ?? 0)) * 10) / 10,
    })).filter(({ gain }) => gain > 0).sort((left, right) => right.gain - left.gain).slice(0, 3),
    records: [...bestRecords.values()]
      .sort((left, right) => right.completedAt.localeCompare(left.completedAt)).slice(0, 3),
    recordCount: bestRecords.size,
    comparedCount: comparable.length,
  };
}

function strongest(sets: WorkoutSet[]) {
  return sets.reduce<WorkoutSet | null>((best, set) => {
    const score = estimateStrength(set);
    return score !== null && (best === null || score > (estimateStrength(best) ?? 0)) ? set : best;
  }, null);
}

export function baselineTarget(baseline: Pick<ExerciseBaseline, 'sets'>, weight: number | null) {
  const sameWeight = baseline.sets.filter((set) => set.weightKg === weight && !set.isWarmup);
  return sameWeight.reduce<WorkoutSet | null>((best, set) => !best || set.reps > best.reps ? set : best, null)
    ?? strongest(baseline.sets)
    ?? baseline.sets.find((set) => !set.isWarmup)
    ?? null;
}

function loadChange(set: WorkoutSet, referenceLoad: number, referenceReps: number | undefined,
  reference: 'Target' | 'Last time', unit: WeightUnit) {
  const isPin = set.pinLevel !== undefined;
  const actualLoad = set.pinLevel ?? set.weightKg;
  const load = isPin ? 'pin' : 'weight';
  const direction = actualLoad > referenceLoad ? 'Higher' : 'Lower';
  const reps = referenceReps === undefined || set.reps === referenceReps ? ''
    : set.reps > referenceReps ? ' and more reps' : ' and fewer reps';
  const label = (value: number) => isPin ? `Pin ${value}` : formatWeight(value, unit);
  return {
    headline: `${direction} ${load}${reps}`,
    detail: `${reference} ${label(referenceLoad)}${referenceReps === undefined ? '' : ` × ${referenceReps}`} · Logged ${label(actualLoad)} × ${set.reps}`,
  };
}

function estimatedStrengthChange(set: WorkoutSet, reference: WorkoutSet, unit: WeightUnit) {
  const current = estimateStrength(set);
  const previous = estimateStrength(reference);
  if (current === null || previous === null) return null;
  const difference = Math.round(displayWeight(current - previous, unit) * 10) / 10;
  if (difference > 0) return `+${difference} ${unit} estimated strength`;
  if (difference === 0) return 'Matched estimated strength';
  return `${-difference} ${unit} below last estimate`;
}

export function setComparison(set: WorkoutSet, baseline: Pick<ExerciseBaseline, 'sets'> | null, unit: WeightUnit = 'kg') {
  if (set.isWarmup) return { headline: 'Warm-up logged', detail: null };
  if (!baseline) return { headline: 'Baseline logged', detail: null };

  const comparable = baseline.sets.filter((old) => !old.isWarmup && (old.pinLevel !== undefined) === (set.pinLevel !== undefined));
  const target = set.pinLevel === undefined
    ? baselineTarget({ sets: comparable }, set.weightKg)
    : comparable.find((old) => old.pinLevel === set.pinLevel) ?? comparable[0];
  if (!target) return { headline: 'Baseline logged', detail: null };

  if (sameSetLoad(set, target)) {
    const difference = set.reps - target.reps;
    const reps = Math.abs(difference) === 1 ? 'rep' : 'reps';
    if (difference > 0) return { headline: `${difference} more ${reps} than last time`, detail: null };
    if (difference === 0) return { headline: 'Matched last time', detail: null };
    return { headline: `${-difference} ${reps} short of last time`, detail: `${target.reps} reps is your mark to match.` };
  }

  const headline = set.pinLevel === undefined ? estimatedStrengthChange(set, target, unit) : null;
  if (!headline) {
    return loadChange(set, target.pinLevel ?? target.weightKg, target.reps, 'Last time', unit);
  }

  const detail = `${formatWeight(target.weightKg, unit)} × ${target.reps} last time · ${formatWeight(set.weightKg, unit)} × ${set.reps} today`;
  return { headline, detail };
}

export function workoutSetComparison(set: WorkoutSet, target: SetTarget | undefined, previous: WorkoutSet | undefined, unit: WeightUnit) {
  if (set.isWarmup) return setComparison(set, null, unit);
  const targetLoad = set.pinLevel === undefined ? target?.weightKg : target?.pinLevel;
  const actualLoad = set.pinLevel ?? set.weightKg;
  if (targetLoad !== undefined && targetLoad !== actualLoad) {
    const info = loadChange(set, targetLoad, target?.minReps, 'Target', unit);
    const estimate = previous && set.pinLevel === undefined && previous.pinLevel === undefined
      && !sameSetLoad(set, previous) ? estimatedStrengthChange(set, previous, unit) : null;
    return estimate ? { ...info, detail: `${info.detail}\n${estimate}` } : info;
  }
  if (target?.minReps !== undefined) {
    const difference = set.reps - target.minReps;
    if (!difference) return { headline: 'Matched target', detail: null };
    const count = Math.abs(difference);
    const reps = count === 1 ? 'rep' : 'reps';
    return {
      headline: difference > 0 ? `${count} more ${reps} than target` : `${count} ${reps} below target`,
      detail: null,
    };
  }
  return setComparison(set, previous ? { sets: [previous] } : null, unit);
}
