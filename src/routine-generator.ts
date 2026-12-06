import { groupExerciseMachines, type Exercise } from './exercises.ts';
import { exerciseMuscleAllocation, type HeatmapCounts, type HeatmapRegion } from './muscle-heatmap.ts';
import type { RoutineLift } from './routines.ts';

const mainCompounds = new Set([
  'barbell-squat', 'front-squat', 'smith-machine-squat', 'hack-squat', 'belt-squat', 'leg-press-machine',
  'deadlift', 'sumo-deadlift', 'trap-bar-deadlift', 'romanian-deadlift', 'barbell-hip-thrust',
  'barbell-bench-press', 'incline-barbell-bench-press', 'decline-barbell-bench-press', 'close-grip-barbell-bench-press',
  'smith-machine-bench-press', 'dumbbell-bench-press', 'incline-dumbbell-press', 'barbell-overhead-press',
  'barbell-row', 'pendlay-row', 't-bar-rows-wide-grip',
  'pull-up', 'chin-up', 'close-grip-pull-ups', 'neutral-grip-pull-up',
]);

const smallerCompounds = new Set([
  'goblet-squat', 'dumbbell-bulgarian-split-squat', 'dumbbell-walking-lunge', 'dumbbell-step-up', 'single-leg-leg-press',
  'dumbbell-romanian-deadlift', 'barbell-good-morning', 'machine-hip-thrust', 'back-extension',
  'machine-chest-press', 'incline-machine-chest-press', 'push-up', 'dips',
  'machine-shoulder-press', 'seated-dumbbell-shoulder-press', 'arnold-press', 'landmine-press',
  'lat-pulldown-machine', 'wide-grip-lat-pulldown', 'neutral-grip-lat-pulldown', 'single-arm-cable-pulldown',
  'single-arm-dumbbell-row', 'seated-cable-row', 'chest-supported-dumbbell-row', 'chest-supported-machine-row',
  'cable-face-pull', 'hanging-leg-raise', 'hanging-knee-raise', 'captains-chair-knee-raise', 'ab-wheel-rollout',
]);

const liftOrder = { main: 0, smaller: 1, afterChestAndBack: 2, isolation: 3, unclassified: 4 } as const;
const isolationFirst = new Set<HeatmapRegion>(['triceps', 'biceps', 'forearms', 'sideDelts', 'calves']);
const wideGripRow = 't-bar-rows-wide-grip';
const overheadPresses = new Set([
  'barbell-overhead-press', 'machine-shoulder-press', 'seated-dumbbell-shoulder-press', 'arnold-press',
]);
const preferredExerciseSlots: Partial<Record<HeatmapRegion, readonly ReadonlySet<string>[]>> = {
  chest: [
    new Set(['barbell-bench-press', 'dumbbell-bench-press', 'machine-chest-press', 'smith-machine-bench-press', 'push-up']),
    new Set(['incline-barbell-bench-press', 'incline-dumbbell-press', 'incline-machine-chest-press']),
  ],
  lats: [
    new Set([
      'pull-up', 'chin-up', 'close-grip-pull-ups', 'neutral-grip-pull-up',
      'lat-pulldown-machine', 'wide-grip-lat-pulldown', 'neutral-grip-lat-pulldown', 'single-arm-cable-pulldown',
    ]),
    new Set(['single-arm-dumbbell-row', 'straight-arm-cable-pulldown', 'machine-pullover']),
  ],
  upperBack: [new Set([wideGripRow])],
  frontDelts: [overheadPresses],
};

function routineLiftOrder(exercise: Exercise) {
  if (mainCompounds.has(exercise.id)) return liftOrder.main;
  if (smallerCompounds.has(exercise.id)) return liftOrder.smaller;
  return exercise.isDefault ? liftOrder.isolation : liftOrder.unclassified;
}

export function generateRoutineLifts(
  selected: readonly HeatmapRegion[],
  catalog: Exercise[],
  history: HeatmapCounts,
  lastUsed: Readonly<Record<string, string>> = {},
): RoutineLift[] {
  const workingSets = new Map(history.map(({ exerciseId, workingSets: sets }) => [exerciseId, sets]));
  const candidates = groupExerciseMachines(catalog).map(({ exercise, machines }) => {
    const allocation = exerciseMuscleAllocation(exercise.id, exercise);
    const highest = Math.max(...Object.values(allocation));
    const seen = machines.reduce((total, { id }) => total + (workingSets.get(id) ?? 0), 0);
    const machine = machines.find(({ id }) => id === lastUsed[exercise.id])
      ?? machines.reduce((best, option) => (workingSets.get(option.id) ?? 0) > (workingSets.get(best.id) ?? 0) ? option : best);
    return { id: machine.id, baseId: exercise.id, allocation, highest, seen, order: routineLiftOrder(exercise) };
  });
  const targets = [...new Set(selected)].filter((region) => region !== 'unmapped');
  type Candidate = (typeof candidates)[number];
  const picks = new Set<Candidate>();
  const covered = new Set<HeatmapRegion>();
  const preferIsolation = new Set(targets.filter((region) => isolationFirst.has(region)
    && candidates.some(({ allocation, highest, order }) => order === liftOrder.isolation && allocation[region] === highest)));
  const combiningUpperBackAndRearDelts = targets.includes('upperBack') && targets.includes('rearDelts');

  type Target = (typeof targets)[number];
  function covers(candidate: Candidate, region: Target) {
    if (preferIsolation.has(region) && candidate.order !== liftOrder.isolation) return false;
    return candidate.allocation[region] === candidate.highest
      || (combiningUpperBackAndRearDelts && region === 'rearDelts' && candidate.baseId === wideGripRow);
  }

  function addBest(options: Candidate[], region: Target) {
    const newTargets = (candidate: Candidate) => targets.filter((target) =>
      !covered.has(target) && covers(candidate, target)).length;
    const otherTargets = (candidate: Candidate) => targets.filter((target) =>
      target !== region && !covered.has(target) && (candidate.allocation[target] ?? 0) > 0).length;
    const best = options.sort((a, b) => newTargets(b) - newTargets(a)
      || Number(b.seen > 0) - Number(a.seen > 0)
      || a.order - b.order
      || otherTargets(b) - otherTargets(a)
      || (b.allocation[region] ?? 0) - (a.allocation[region] ?? 0)
      || b.seen - a.seen)[0];
    if (!best) return;
    picks.add(best);
    covered.add(region);
    for (const target of targets) {
      if (covers(best, target)) covered.add(target);
    }
  }

  // Fill distinct movement slots before combining coverage for the remaining targets.
  for (const region of targets) {
    for (const slot of preferredExerciseSlots[region] ?? []) {
      addBest(candidates.filter(({ baseId }) => slot.has(baseId)), region);
    }
  }
  for (const region of targets) {
    if (covered.has(region)) continue;
    const direct = candidates.filter((candidate) => covers(candidate, region));
    addBest(direct.length ? direct : candidates.filter(({ allocation }) => (allocation[region] ?? 0) > 0), region);
  }

  const includesChestOrBack = targets.some((region) => region === 'chest' || region === 'lats' || region === 'upperBack' || region === 'rearDelts' || region === 'lowerBack');
  const order = (candidate: Candidate) => includesChestOrBack && (overheadPresses.has(candidate.baseId) || candidate.baseId === 'landmine-press')
    ? liftOrder.afterChestAndBack : candidate.order;
  return [...picks].sort((a, b) => order(a) - order(b)).map(({ id }) => ({
    exerciseId: id,
    setCount: 2,
    targets: [{ minReps: 8, maxReps: 12 }, { minReps: 8, maxReps: 12 }],
  }));
}
