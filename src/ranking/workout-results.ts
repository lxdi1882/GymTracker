import { exerciseLoad } from '../exercises.ts';
import { gymStreakNorms } from './gym-streak-norms.ts';
import { estimateStrength } from '../progression.ts';
import { compareWorkoutOrder, trainingLevel } from './ranking.ts';
import { matchesSetTarget, type PlannedSet } from '../routines.ts';
import { strengthNorms } from './strength-norms.ts';
import type { MuscleGoalGain } from '../training-plan.ts';
import { ageBands, type StrengthContext } from '../training-profile.ts';
import { displayWeight, formatWeight, type WeightUnit } from '../weight-units.ts';
import { bodyweightVolumeLoad, type Workout, type WorkoutSet } from '../workout.ts';

export const benchmarkVersion = 'gymstreak-2026-v2';
const previousGymBenchmarkVersion = 'gymstreak-2026-v1';
export const legacyBenchmarkVersion = 'van-den-hoek-2024-v1';
export const muscleGroups = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'] as const;
type Group = typeof muscleGroups[number];
export const benchmarkGroups = {
  deadlift: 'Back',
  'barbell-bench-press': 'Chest',
  'barbell-squat': 'Legs',
} as const satisfies Record<string, Group>;
type SupportedLift = keyof typeof benchmarkGroups;
export const rankedLifts: readonly SupportedLift[] = Object.keys(benchmarkGroups) as SupportedLift[];

export function hasStrengthRank(id: string): id is SupportedLift {
  return Object.hasOwn(benchmarkGroups, id);
}

const tiers = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Emerald', 'Diamond'];
const divisions = ['IV', 'III', 'II', 'I'];
const names = [...tiers.flatMap((tier) => divisions.map((division) => `${tier} ${division}`)), 'Master', 'Grandmaster', 'Challenger'];
// Game divisions anchored to published cut points, with room for novice milestones below the first decile.
const competitionDivisions = [0, 4, 8, 12, 16, 20, 24, 27, 28, 29, 30];
const previousGymDivisions = [0, 8, 12, 20, 30];
const gymDivisions = [0, 8, 12, 18, 22, 24, 28, 29, 30];
// Upper divisions are game milestones based on the published 90th-percentile load.
const upperGymMultipliers = [1.15, 1.5, 1.85, 2.25];

export function personalEstimate(id: string, set: WorkoutSet) {
  const load = exerciseLoad(id);
  if (load === 'reps-only') return null;
  if (load === 'bodyweight-plus-added') {
    return set.bodyweightKg ? estimateStrength({ ...set, weightKg: set.weightKg + set.bodyweightKg }) : null;
  }
  return estimateStrength(set);
}

export function hasGymBenchmark(id: string, context?: StrengthContext) {
  return gymThresholds(id, context) !== undefined;
}

function gymThresholds(id: string, context?: StrengthContext) {
  if (!context || context.ageBand === '12–17' || !Object.hasOwn(gymStreakNorms, id)) return;
  return gymStreakNorms[id as SupportedLift][context.sex].find(([minimum]) =>
    context.bodyweightKg >= minimum && context.bodyweightKg < minimum + 10);
}

function rankIndex(value: number, thresholds: number[], anchors: number[]) {
  const lower = thresholds.findLastIndex((threshold) => threshold <= value);
  if (lower === thresholds.length - 1) return anchors[lower];
  const progress = (value - thresholds[lower]) / (thresholds[lower + 1] - thresholds[lower]);
  return Math.floor(anchors[lower] + (anchors[lower + 1] - anchors[lower]) * progress + 1e-10);
}

type Badge = {
  group: Group;
  exerciseId: SupportedLift;
  index: number;
  name: string;
  estimateKg: number;
  set?: Pick<WorkoutSet, 'weightKg' | 'reps'>;
  next?: { name: string; weightKg: number; reps: number };
};

export function performanceBadge(id: string, set: WorkoutSet, context?: StrengthContext, version = benchmarkVersion): Badge | null {
  if (!context || !hasStrengthRank(id)) return null;
  const lift = id;
  const estimate = personalEstimate(lift, set);
  if (estimate === null || !Number.isFinite(estimate) || set.reps < 1) return null;
  const { weightKg, reps } = set;
  const evidence = { weightKg, reps };
  if (version === legacyBenchmarkVersion) {
    const deciles = strengthNorms[context.sex][lift].map((row) => row[ageBands.indexOf(context.ageBand)]);
    const index = rankIndex(estimate / context.bodyweightKg, [0, deciles[0] / 2, ...deciles], competitionDivisions);
    return { group: benchmarkGroups[lift], exerciseId: lift, index, name: names[index], estimateKg: estimate, set: evidence };
  }

  const previousGym = version === previousGymBenchmarkVersion;
  const bracket = version === benchmarkVersion || previousGym ? gymThresholds(lift, context) : undefined;
  if (!bracket) return null;
  const [, ...cutoffs] = bracket;
  const thresholds = [0, ...cutoffs];
  const anchors = previousGym ? previousGymDivisions : gymDivisions;
  if (!previousGym) {
    const topPublished = cutoffs[3];
    thresholds.push(...upperGymMultipliers.map((multiplier) => topPublished * multiplier));
  }
  // GymStreak uses Epley even for singles. Use its convention for these ranks.
  const estimateKg = weightKg * (1 + reps / 30);
  const index = rankIndex(estimateKg, thresholds, anchors);
  const segment = anchors.findIndex((anchor) => anchor > index);
  let next: Badge['next'];
  if (segment > 0) {
    const portion = (index + 1 - anchors[segment - 1]) / (anchors[segment] - anchors[segment - 1]);
    const target = thresholds[segment - 1] + portion * (thresholds[segment] - thresholds[segment - 1]);
    const targetReps = Math.max(reps + 1, Math.ceil(30 * (target / weightKg - 1) - 1e-9));
    next = targetReps <= 10
      ? { name: names[index + 1], weightKg, reps: targetReps }
      : { name: names[index + 1], weightKg: Math.ceil(target / (1 + reps / 30) * 2) / 2, reps };
  }
  return { group: benchmarkGroups[lift], exerciseId: lift, index, name: names[index], estimateKg, set: evidence, next };
}

export type SessionGrade = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS';
export type Highlight = { kind: 'reps' | 'estimate' | 'weight' | 'pin'; exerciseId: string; before: number; after: number; loadKg?: number; pinLevel?: number };
export type BadgeChange = Badge & { previous?: string };
export type SessionAssessment = {
  muscleGoalGains?: MuscleGoalGain[];
  version: 1;
  benchmarkVersion: string;
  plan: PlannedSet[];
  context?: StrengthContext;
  grade: SessionGrade | null;
  workingSets: number;
  plannedSets: number;
  completedSets: number;
  targets: number;
  hits: number;
  baselines: string[];
  highlights: Highlight[];
  badgeChanges: BadgeChange[];
  recordCount: number;
  training: ReturnType<typeof trainingLevel>;
  newTrainingDay: boolean;
};
export type SessionResult = SessionAssessment & { workout: Workout; muscleGoalGains: MuscleGoalGain[] };
export type AssessmentWorkout = Workout & { assessment?: SessionAssessment };
const working = (sets: WorkoutSet[]) => sets.filter((set) => !set.isWarmup);
const hasTarget = (entry: PlannedSet) => (entry.target.weightKg !== undefined || entry.target.pinLevel !== undefined) && entry.target.minReps !== undefined;

export function badgeLifts(group: Group) {
  return Object.entries(benchmarkGroups)
    .filter(([id, primary]) => primary === group || (id === 'deadlift' && group === 'Legs'))
    .map(([id]) => id);
}

export function groupBadges(group: Group, badges: Badge[]) {
  const lifts = badgeLifts(group);
  return badges.filter(({ exerciseId }) => lifts.includes(exerciseId)).sort((a, b) => b.index - a.index);
}

function bestBadge(exerciseId: string, sets: WorkoutSet[], context: StrengthContext | undefined, version: string) {
  let best: Badge | null = null;
  for (const set of sets) {
    const badge = performanceBadge(exerciseId, set, context, version);
    if (badge && (!best || badge.index > best.index)) best = badge;
  }
  return best;
}

export function badgesFromHistory(history: AssessmentWorkout[], version = benchmarkVersion) {
  const best = new Map<string, Badge>();
  for (const workout of [...history].sort(compareWorkoutOrder)) {
    const assessment = workout.assessment;
    if (!assessment?.context) continue;
    const recalibrate = version === benchmarkVersion && assessment.benchmarkVersion === previousGymBenchmarkVersion;
    if (assessment.benchmarkVersion !== version && !recalibrate) continue;
    for (const { exerciseId, sets } of workout.exercises) {
      const badge = bestBadge(exerciseId, sets, assessment.context, version);
      if (badge && badge.index > (best.get(exerciseId)?.index ?? -1)) best.set(exerciseId, badge);
    }
  }
  return [...best.values()];
}

function plannedPerformance(workout: AssessmentWorkout, exerciseId: string, sets: WorkoutSet[]) {
  if (!workout.assessment?.plan.length) return working(sets);
  const slots = new Set(workout.assessment.plan.filter((entry) => entry.exerciseId === exerciseId).map(({ slot }) => slot));
  return working(sets).filter(({ routineSlot }) => routineSlot !== undefined && slots.has(routineSlot));
}

export function assessWorkout(workout: Workout, history: AssessmentWorkout[], plan: PlannedSet[], context: StrengthContext | undefined,
  totalDays: number, newTrainingDay: boolean, version = benchmarkVersion): SessionAssessment {
  const current = new Map(workout.exercises.map(({ exerciseId, sets }) => [exerciseId, working(sets)]));
  const priorBadges = new Map<string, Badge>(badgesFromHistory(history, version).map((badge) => [badge.exerciseId, badge]));
  const highlights: Highlight[] = [];
  const badgeChanges: BadgeChange[] = [];
  const qualifying = new Set<string>();
  const plannedLifts = new Set(plan.map(({ exerciseId }) => exerciseId));
  let completedSets = 0;
  let targets = 0;
  let hits = 0;
  let skips = 0;
  let requiredReps = 0;
  let missedReps = 0;
  let missedRepsWithLoadFlexibility = 0;
  let wrongLoad = false;
  const baselines = new Set<string>();

  for (const { exerciseId, slot, target } of plan) {
    const set = current.get(exerciseId)?.find(({ routineSlot }) => routineSlot === slot);
    if (set) completedSets += 1;
    if (!hasTarget({ exerciseId, slot, target }) || target.minReps === undefined) {
      baselines.add(exerciseId);
      continue;
    }
    targets += 1;
    requiredReps += target.minReps;
    const matchesLoad = set !== undefined && matchesSetTarget(set, target);
    const attemptedReps = Math.min(set?.reps ?? 0, target.minReps);
    const credited = matchesLoad ? attemptedReps : 0;
    missedReps += target.minReps - credited;
    const sameTrackingMode = set !== undefined && (set.pinLevel !== undefined) === (target.pinLevel !== undefined);
    missedRepsWithLoadFlexibility += target.minReps - (sameTrackingMode ? attemptedReps : 0);
    if (credited === target.minReps) hits += 1;
    if (!set) skips += 1;
    else if (!matchesLoad) wrongLoad = true;
  }

  let singleLiftPromotion = false;
  for (const [exerciseId, sets] of current) {
    if (!sets.length) continue;
    const entries = plan.filter((entry) => entry.exerciseId === exerciseId);
    const slots = new Set(entries.map(({ slot }) => slot));
    const gradableSlots = new Set(entries.filter(hasTarget).map(({ slot }) => slot));
    const planned = sets.filter(({ routineSlot }) => routineSlot !== undefined && slots.has(routineSlot));
    const gradable = planned.filter(({ routineSlot }) => gradableSlots.has(routineSlot!));
    const previous = history.flatMap((past) => {
      const lift = past.exercises.find((entry) => entry.exerciseId === exerciseId);
      return lift ? [{ all: working(lift.sets), planned: plannedPerformance(past, exerciseId, lift.sets) }] : [];
    });
    const historicalSets = previous.flatMap(({ all }) => all);
    const previousWeight = historicalSets.reduce((best, { weightKg }) => Math.max(best, weightKg), 0);
    const currentWeight = Math.max(...sets.map(({ weightKg }) => weightKg));
    if (previousWeight > 0 && currentWeight > previousWeight) {
      highlights.push({ exerciseId, kind: 'weight', before: previousWeight, after: currentWeight });
    }

    const previousPin = Math.max(0, ...historicalSets.map(({ pinLevel }) => pinLevel ?? 0));
    const currentPin = Math.max(0, ...sets.map(({ pinLevel }) => pinLevel ?? 0));
    if (previousPin && currentPin > previousPin) {
      highlights.push({ exerciseId, kind: 'pin', before: previousPin, after: currentPin });
      if (gradable.some(({ pinLevel }) => (pinLevel ?? 0) > previousPin)) qualifying.add(exerciseId);
    }
    const pins = new Set(sets.flatMap(({ pinLevel }) => pinLevel === undefined ? [] : [pinLevel]));
    for (const pinLevel of pins) {
      const bestReps = (attempts: WorkoutSet[]) => Math.max(0, ...attempts.filter((set) =>
        set.pinLevel === pinLevel).map(({ reps }) => reps));
      const before = bestReps(historicalSets);
      const after = bestReps(sets);
      if (before && after > before) {
        highlights.push({ exerciseId, kind: 'reps', before, after, pinLevel });
        if (bestReps(gradable) > before) qualifying.add(exerciseId);
      }
    }

    const recordSets = (entries.length ? planned : sets).filter(({ pinLevel }) => pinLevel === undefined);
    const recordCount = entries.length || sets.length;
    const load = recordSets[0]?.weightKg;
    if (load !== undefined && recordSets.length === recordCount && recordSets.every((set) => set.weightKg === load)) {
      const totals = previous.flatMap(({ planned: old, all }) => {
        const comparable = entries.length ? old : all;
        return comparable.length === recordCount && comparable.every((set) => set.pinLevel === undefined && set.weightKg === load)
          ? [comparable.reduce((sum, set) => sum + set.reps, 0)] : [];
      });
      const before = Math.max(0, ...totals);
      const after = recordSets.reduce((sum, set) => sum + set.reps, 0);
      if (before > 0 && after > before) {
        highlights.push({ exerciseId, kind: 'reps', before, after, loadKg: load });
        if (entries.length && entries.length === gradableSlots.size) qualifying.add(exerciseId);
      }
    }

    const bestEstimate = (sets: WorkoutSet[]) => sets.reduce((best, set) => Math.max(best, personalEstimate(exerciseId, set) ?? 0), 0);
    const priorEstimate = bestEstimate(historicalSets);
    const currentEstimate = bestEstimate(recordSets);
    if (priorEstimate > 0 && currentEstimate > priorEstimate + 1e-9) {
      highlights.push({ exerciseId, kind: 'estimate', before: priorEstimate, after: currentEstimate });
      if (bestEstimate(gradable) > priorEstimate + 1e-9) qualifying.add(exerciseId);
    }

    const previousBadge = priorBadges.get(exerciseId);
    const badge = bestBadge(exerciseId, sets, context, version);
    if (badge && badge.index > (previousBadge?.index ?? -1)) {
      badgeChanges.push({ ...badge, previous: previousBadge?.name });
    }
    const plannedBadge = bestBadge(exerciseId, gradable, context, version);
    if (previousBadge && plannedBadge && plannedBadge.index > previousBadge.index && qualifying.has(exerciseId)) {
      singleLiftPromotion = true;
    }
  }

  let grade: SessionGrade | null = null;
  if (targets && hits === targets) grade = qualifying.size >= 2 || (plannedLifts.size === 1 && singleLiftPromotion) ? 'SS' : qualifying.size ? 'S' : 'A';
  else if (targets && qualifying.size && missedRepsWithLoadFlexibility * 10 <= requiredReps * 3) {
    grade = completedSets === plan.length && missedRepsWithLoadFlexibility * 10 <= requiredReps ? 'S' : 'A';
  }
  else if (targets && !wrongLoad && skips === 0 && (missedReps === 1 || missedReps / requiredReps <= 0.1)) grade = 'B';
  else if (targets) grade = missedReps * 2 >= requiredReps || skips * 2 >= targets ? 'D' : 'C';

  return {
    version: 1, benchmarkVersion: version, plan, context, grade, workingSets: [...current.values()].reduce((sum, sets) => sum + sets.length, 0),
    plannedSets: plan.length, completedSets, targets, hits, baselines: [...baselines], highlights, badgeChanges,
    recordCount: new Set(highlights.map(({ exerciseId }) => exerciseId)).size,
    training: trainingLevel(totalDays), newTrainingDay,
  };
}

export type LiftHistory = { exerciseId: string; sessions: number; weightKg: number; reps: number; bestReps: number; pinLevel?: number };

function compareLiftSets(a: Pick<WorkoutSet, 'weightKg' | 'pinLevel' | 'reps'>, b: Pick<WorkoutSet, 'weightKg' | 'pinLevel' | 'reps'>) {
  return a.weightKg - b.weightKg || (a.pinLevel ?? 0) - (b.pinLevel ?? 0) || a.reps - b.reps;
}

export function profileLiftHistory(history: AssessmentWorkout[]) {
  const lifts = new Map<string, LiftHistory>();
  for (const { exercises } of history) {
    for (const { exerciseId, sets } of exercises) {
      const actual = working(sets);
      if (!actual.length) continue;
      const previous = lifts.get(exerciseId);
      const latestBest = actual.reduce((best, set) => compareLiftSets(set, best) > 0 ? set : best);
      const best = previous && compareLiftSets(previous, latestBest) >= 0 ? previous : latestBest;
      lifts.set(exerciseId, {
        exerciseId, sessions: (previous?.sessions ?? 0) + 1, bestReps: Math.max(previous?.bestReps ?? 0, ...actual.map(({ reps }) => reps)),
        weightKg: best.weightKg, reps: best.reps, ...(best.pinLevel === undefined ? {} : { pinLevel: best.pinLevel }),
      });
    }
  }
  return [...lifts.values()];
}

export function describeSessionGrade(result: SessionAssessment) {
  if (!result.grade) return result.plannedSets ? 'Baseline recorded for next time.' : 'Freestyle session logged.';
  if (result.grade === 'SS') return new Set(result.plan.map(({ exerciseId }) => exerciseId)).size === 1
    ? 'Hit every target, set a lift record, and reached a new division.'
    : 'Hit every target and set records on two or more planned lifts.';
  if (result.grade === 'S' && result.hits === result.targets) return 'Hit every target and set a planned-lift record.';
  const label = result.targets === 1 ? 'working-set target' : 'working-set targets';
  if (result.hits === result.targets) return `Hit all ${result.targets} ${label}.`;
  const targets = `Hit ${result.hits} of ${result.targets} ${label}.`;
  return result.grade === 'A' || result.grade === 'S' ? `${targets} Your PR boosted the grade.` : targets;
}

const highlightNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function describeWorkingSet(exerciseId: string, set: Pick<WorkoutSet, 'weightKg' | 'reps' | 'bodyweightKg' | 'pinLevel'>, unit: WeightUnit = 'kg') {
  const { weightKg, reps, pinLevel } = set;
  if (pinLevel !== undefined) return `Pin ${pinLevel} × ${reps} reps`;
  const bodyweightLoad = bodyweightVolumeLoad(exerciseId, set);
  if (bodyweightLoad !== undefined) {
    const load = bodyweightLoad === set.bodyweightKg ? 'bodyweight' : 'total';
    return `${formatWeight(bodyweightLoad, unit)} ${load} × ${reps}`;
  }
  if (!weightKg) return `${reps} reps`;
  const mode = exerciseLoad(exerciseId);
  const load = mode === 'per-hand' ? ' per hand' : mode === 'bodyweight-plus-added' ? ' added' : '';
  return `${formatWeight(weightKg, unit)}${load} × ${reps}`;
}

export function describeBadgeTarget(badge: Badge, unit: WeightUnit = 'kg') {
  return badge.next ? `${badge.next.name} target · ${describeWorkingSet(badge.exerciseId, badge.next, unit)}` : undefined;
}

export function describePersonalTarget(lift: LiftHistory, unit: WeightUnit = 'kg') {
  const reps = lift.weightKg > 0 || lift.pinLevel !== undefined ? lift.reps : lift.bestReps;
  return describeWorkingSet(lift.exerciseId, { weightKg: lift.weightKg, pinLevel: lift.pinLevel, reps: reps + 1 }, unit);
}

export function describeHighlight(highlight: Highlight, exerciseName: (id: string) => string, unit: WeightUnit = 'kg') {
  const name = exerciseName(highlight.exerciseId);
  const values = [highlight.before, highlight.after].map((value) =>
    highlightNumber.format((highlight.kind === 'reps' || highlight.kind === 'pin') ? value : displayWeight(value, unit))).join(' → ');
  const loadStyle = exerciseLoad(highlight.exerciseId);
  const load = loadStyle === 'per-hand' ? ' each' : loadStyle === 'bodyweight-plus-added' ? ' added' : '';
  if (highlight.kind === 'pin') return `Highest ${name} pin · ${values}`;
  if (highlight.pinLevel !== undefined) return `${name} · ${values} reps at Pin ${highlight.pinLevel}`;
  if (highlight.kind === 'weight') return `Heaviest ${name} · ${values} ${unit}${load}`;
  if (highlight.kind === 'estimate') return `Estimated ${name} max · ${values} ${unit}${loadStyle === 'bodyweight-plus-added' ? ' total' : load}`;
  return highlight.loadKg ? `${name} · ${values} reps at ${formatWeight(highlight.loadKg, unit)}${load}` : `${name} · ${values} reps`;
}
