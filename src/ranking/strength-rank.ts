import { estimateStrength } from '../progression.ts';
import { hasStrengthRank } from './workout-results.ts';
import type { WorkoutSet } from '../workout.ts';

const groups = {
  Chest: ['Chest'],
  Back: ['Lats', 'Upper back'],
  Legs: ['Quads', 'Posterior chain', 'Calves'],
  Shoulders: ['Front delts', 'Side delts', 'Rear delts'],
  Arms: ['Biceps', 'Triceps', 'Forearms'],
  Core: ['Core'],
} as const;

type Group = keyof typeof groups;
type Subgroup = (typeof groups)[Group][number];

type Benchmark = {
  subgroup: Subgroup;
  referenceKg: number;
  load?: 'per-hand' | 'bodyweight-plus-added';
};

// Initial game balance. These are exercise-specific targets, not population percentiles.
const benchmarks: Record<string, Benchmark> = {
  'barbell-bench-press': { subgroup: 'Chest', referenceKg: 90 },
  'incline-dumbbell-press': { subgroup: 'Chest', referenceKg: 36, load: 'per-hand' },
  'peck-deck-machine': { subgroup: 'Chest', referenceKg: 65 },
  'close-grip-pull-ups': { subgroup: 'Lats', referenceKg: 95, load: 'bodyweight-plus-added' },
  'lat-pulldown-machine': { subgroup: 'Lats', referenceKg: 70 },
  't-bar-rows-wide-grip': { subgroup: 'Upper back', referenceKg: 65 },
  'barbell-squat': { subgroup: 'Quads', referenceKg: 110 },
  'leg-press-machine': { subgroup: 'Quads', referenceKg: 170 },
  'leg-extension': { subgroup: 'Quads', referenceKg: 65 },
  deadlift: { subgroup: 'Posterior chain', referenceKg: 140 },
  'romanian-deadlift': { subgroup: 'Posterior chain', referenceKg: 110 },
  'hamstring-curls': { subgroup: 'Posterior chain', referenceKg: 55 },
  'standing-calf-raise': { subgroup: 'Calves', referenceKg: 85 },
  'machine-shoulder-press': { subgroup: 'Front delts', referenceKg: 55 },
  'lateral-raise': { subgroup: 'Side delts', referenceKg: 15, load: 'per-hand' },
  'reverse-pec-deck': { subgroup: 'Rear delts', referenceKg: 45 },
  'preacher-curls-machine': { subgroup: 'Biceps', referenceKg: 40 },
  'single-arm-cable-extension': { subgroup: 'Triceps', referenceKg: 20 },
  dips: { subgroup: 'Triceps', referenceKg: 95, load: 'bodyweight-plus-added' },
  'reverse-curls': { subgroup: 'Forearms', referenceKg: 30 },
  'cable-crunch': { subgroup: 'Core', referenceKg: 50 },
};

const tiers = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Emerald', 'Diamond', 'Master', 'Grandmaster', 'Challenger'];
const divisions = ['IV', 'III', 'II', 'I'];
const thresholds = [...Array.from({ length: 28 }, (_, index) => 40 + index * 5), 180, 200, 225];
const slots = [1, 0.75, 0.5];

function rankAt(index: number) {
  return index < 0 ? 'Unranked'
    : index < 28 ? `${tiers[Math.floor(index / 4)]} ${divisions[index % 4]}`
    : tiers[index - 21];
}

export function leagueRank(score: number) {
  const index = thresholds.findLastIndex((threshold) => score >= threshold);
  return { name: rankAt(index), next: thresholds[index + 1] === undefined ? null : {
    name: rankAt(index + 1), score: thresholds[index + 1],
  } };
}

export function rankedSetEstimate(exerciseId: string, set: WorkoutSet) {
  const benchmark = benchmarks[exerciseId];
  if (!benchmark) return null;
  if (benchmark.load !== 'bodyweight-plus-added') return estimateStrength(set);
  if (set.bodyweightKg === undefined || !Number.isFinite(set.bodyweightKg) || set.bodyweightKg <= 0) return null;
  return estimateStrength({ ...set, weightKg: set.bodyweightKg + set.weightKg });
}

export function liftStrengthRank(exerciseId: string, estimateKg: number) {
  if (!hasStrengthRank(exerciseId) || !Number.isFinite(estimateKg) || estimateKg <= 0) return null;
  const benchmark = benchmarks[exerciseId];
  const score = estimateKg / benchmark.referenceKg * 100;
  const rank = leagueRank(score);
  return { score, ...rank, nextEstimateKg: rank.next ? rank.next.score / 100 * benchmark.referenceKg : null };
}

export const bodyweightLiftIds = Object.keys(benchmarks).filter((id) => benchmarks[id].load === 'bodyweight-plus-added');

export function rankedLoad(exerciseId: string) {
  return benchmarks[exerciseId]?.load;
}

export type ExerciseDayStrength = { day: string; exerciseId: string; estimateKg: number };

export function muscleStrengthProgress(rows: readonly ExerciseDayStrength[], includeHistory = true) {
  const dayScores = new Map<string, Map<Subgroup, number>>();
  const liftBests = new Map<string, number>();
  for (const { day, exerciseId, estimateKg } of rows) {
    const benchmark = Object.hasOwn(benchmarks, exerciseId) ? benchmarks[exerciseId] : undefined;
    if (!benchmark || !Number.isFinite(estimateKg) || estimateKg <= 0) continue;
    if (hasStrengthRank(exerciseId)) {
      liftBests.set(exerciseId, Math.max(liftBests.get(exerciseId) ?? 0, estimateKg));
    }
    const { subgroup, referenceKg } = benchmark;
    const scores = dayScores.get(day) ?? new Map<Subgroup, number>();
    scores.set(subgroup, Math.max(scores.get(subgroup) ?? 0, estimateKg / referenceKg * 100));
    dayScores.set(day, scores);
  }

  const bestDays = new Map<Subgroup, number[]>();
  const groupEntries = Object.entries(groups) as [Group, readonly Subgroup[]][];
  function summarize() {
    const results = groupEntries.map(([name, subgroups]) => {
      const parts = subgroups.map((subgroup) => ({
        name: subgroup,
        pp: (bestDays.get(subgroup) ?? []).reduce((total, score, index) => total + score * slots[index], 0),
        best: bestDays.get(subgroup)?.[0] ?? 0,
      }));
      const pp = parts.reduce((total, part) => total + part.pp, 0) / parts.length;
      const strength = parts.reduce((total, part) => total + part.best, 0) / parts.length;
      return { name, pp, strength, subgroups: parts };
    });
    const active = results.filter(({ pp }) => pp > 0);
    const pp = active.reduce((total, group) => total + group.pp, 0);
    const strength = active.reduce((total, group) => total + group.strength, 0) / (active.length || 1);
    return { pp, rank: leagueRank(strength).name, groups: results };
  }

  const history: { day: string; pp: number }[] = [];
  for (const [day, scores] of [...dayScores].sort(([left], [right]) => left.localeCompare(right))) {
    for (const [subgroup, score] of scores) {
      const best = [...(bestDays.get(subgroup) ?? []), score].sort((a, b) => b - a).slice(0, slots.length);
      bestDays.set(subgroup, best);
    }
    if (includeHistory) history.push({ day, pp: summarize().pp });
  }
  return { ...summarize(), history, liftBests: Object.fromEntries(liftBests) };
}

export function workoutStrengthRows(day: string, exercises: readonly { exerciseId: string; sets: WorkoutSet[] }[]) {
  const rows: ExerciseDayStrength[] = [];
  for (const { exerciseId, sets } of exercises) {
    for (const set of sets) {
      const estimateKg = rankedSetEstimate(exerciseId, set);
      if (estimateKg !== null) rows.push({ day, exerciseId, estimateKg });
    }
  }
  return rows;
}

export function workoutMuscleProgress(previous: readonly ExerciseDayStrength[], current: readonly ExerciseDayStrength[]) {
  const before = muscleStrengthProgress(previous, false);
  const after = muscleStrengthProgress([...previous, ...current], false);
  const gains = after.groups.flatMap((group, index) => group.subgroups.flatMap((subgroup, partIndex) => {
    const pp = (subgroup.pp - before.groups[index].subgroups[partIndex].pp) / group.subgroups.length;
    return pp > 1e-9 ? [{ name: subgroup.name, pp }] : [];
  }));
  const promotions = [...new Set(current.map(({ exerciseId }) => exerciseId))].flatMap((exerciseId) => {
    const oldRank = liftStrengthRank(exerciseId, before.liftBests[exerciseId] ?? 0)?.name;
    const rank = liftStrengthRank(exerciseId, after.liftBests[exerciseId])?.name;
    return rank && rank !== 'Unranked' && rank !== oldRank ? [{ exerciseId, rank }] : [];
  });
  return { before: before.pp, pp: after.pp, rank: after.rank, gains, promotions };
}
