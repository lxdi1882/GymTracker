import { baseExerciseId, groupExerciseMachines, type Exercise } from './exercises.ts';
import { exerciseMuscleAllocation, hasForearmSupport, type HeatmapCounts, type HeatmapRegion } from './muscle-heatmap.ts';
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
  'single-arm-dumbbell-row', 'seated-cable-row', 'close-grip-seated-cable-row', 'chest-supported-dumbbell-row', 'chest-supported-machine-row',
  'cable-face-pull', 'hanging-leg-raise', 'hanging-knee-raise', 'captains-chair-knee-raise', 'ab-wheel-rollout',
]);

const liftOrder = { main: 0, smaller: 1, afterChestAndBack: 2, isolation: 3, unclassified: 4 } as const;
const isolationFirst = new Set<HeatmapRegion>(['triceps', 'biceps', 'forearms', 'sideDelts', 'calves']);
const preferredUpperBackRows = ['chest-supported-machine-row', 'chest-supported-dumbbell-row', 't-bar-rows-wide-grip'];
const reversePecDeck = 'reverse-pec-deck';
const overheadPresses = new Set([
  'barbell-overhead-press', 'machine-shoulder-press', 'seated-dumbbell-shoulder-press', 'arnold-press',
]);
const verticalPullIds = new Set([
  'pull-up', 'chin-up', 'close-grip-pull-ups', 'neutral-grip-pull-up',
  'lat-pulldown-machine', 'wide-grip-lat-pulldown', 'neutral-grip-lat-pulldown', 'single-arm-cable-pulldown',
]);
const preferredExerciseSlots: Partial<Record<HeatmapRegion, readonly ReadonlySet<string>[]>> = {
  chest: [
    new Set(['barbell-bench-press', 'dumbbell-bench-press', 'machine-chest-press', 'smith-machine-bench-press', 'push-up']),
    new Set(['incline-barbell-bench-press', 'incline-dumbbell-press', 'incline-machine-chest-press']),
  ],
  lats: [
    verticalPullIds,
    new Set(['single-arm-dumbbell-row', 'straight-arm-cable-pulldown', 'machine-pullover']),
  ],
  frontDelts: [overheadPresses],
  forearms: [new Set(['reverse-curls'])],
};

// Each slot uses the first available group. History breaks ties within that group.
const hamstringHinges = [
  new Set(['romanian-deadlift', 'dumbbell-romanian-deadlift']),
  new Set(['barbell-good-morning', 'back-extension']),
  new Set(['deadlift', 'sumo-deadlift', 'trap-bar-deadlift']),
];
const legExerciseSlots = {
  quads: [
    [
      new Set(['hack-squat', 'leg-press-machine', 'smith-machine-squat']),
      new Set(['barbell-squat', 'front-squat', 'belt-squat', 'single-leg-leg-press']),
      new Set(['dumbbell-bulgarian-split-squat', 'goblet-squat']),
    ],
    [new Set(['leg-extension'])],
  ],
  hamstrings: [
    hamstringHinges,
    [new Set(['seated-leg-curl']), new Set(['lying-leg-curl', 'hamstring-curls', 'nordic-hamstring-curl'])],
  ],
};
const hingeIds = new Set(hamstringHinges.flatMap((group) => [...group]));
const quadCompoundIds = new Set(legExerciseSlots.quads[0].flatMap((group) => [...group]));
const hamstringCurlIds = new Set(legExerciseSlots.hamstrings[1].flatMap((group) => [...group]));
const rowIds = new Set([...preferredUpperBackRows, 'seated-cable-row', 'barbell-row', 'pendlay-row']);

export const routineModes = [
  { value: 'minimalist', label: 'Minimalist' },
  { value: 'standard', label: 'Standard' },
  { value: 'maximalist', label: 'Maximalist' },
] as const;

export type RoutineMode = (typeof routineModes)[number]['value'];

export function isFullBodySelection(selected: ReadonlySet<HeatmapRegion>) {
  return selected.has('chest') && (selected.has('lats') || selected.has('upperBack'))
    && selected.has('quads') && (selected.has('hamstrings') || selected.has('glutes'));
}

function plannedLift(exerciseId: string, setCount: number): RoutineLift {
  return { exerciseId, setCount, targets: Array.from({ length: setCount }, () => ({ minReps: 8, maxReps: 12 })) };
}

function routineLiftOrder(exercise: Pick<Exercise, 'id' | 'isDefault'>) {
  if (mainCompounds.has(exercise.id)) return liftOrder.main;
  if (smallerCompounds.has(exercise.id)) return liftOrder.smaller;
  return exercise.isDefault ? liftOrder.isolation : liftOrder.unclassified;
}

export function generateRoutineLifts(
  selected: readonly HeatmapRegion[],
  catalog: Exercise[],
  history: HeatmapCounts,
  lastUsed: Readonly<Record<string, string>> = {},
  mode: RoutineMode = 'standard',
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
  const includesHamstrings = targets.includes('hamstrings');

  type Target = (typeof targets)[number];
  function covers(candidate: Candidate, region: Target) {
    if (preferIsolation.has(region) && candidate.order !== liftOrder.isolation) return false;
    return candidate.allocation[region] === candidate.highest
      || (combiningUpperBackAndRearDelts && region === 'rearDelts' && preferredUpperBackRows.includes(candidate.baseId))
      || (includesHamstrings && region === 'lowerBack' && hingeIds.has(candidate.baseId)
        && (candidate.allocation.lowerBack ?? 0) > 0);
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
    if (region === 'upperBack') {
      for (const rowId of preferredUpperBackRows) {
        const row = candidates.find(({ baseId }) => baseId === rowId);
        if (!row) continue;
        addBest([row], region);
        break;
      }
      continue;
    }
    if (region === 'quads' || region === 'hamstrings') {
      for (const slot of legExerciseSlots[region]) {
        for (const group of slot) {
          const options = candidates.filter(({ baseId }) => group.has(baseId));
          if (options.length === 0) continue;
          addBest(options, region);
          break;
        }
      }
      continue;
    }
    for (const slot of preferredExerciseSlots[region] ?? []) {
      addBest(candidates.filter(({ baseId }) => slot.has(baseId)), region);
    }
  }
  const remainingCandidates = includesHamstrings ? candidates.filter(({ baseId }) => !hingeIds.has(baseId)) : candidates;
  for (const region of targets) {
    if (covered.has(region) || region === 'quads' || region === 'hamstrings') continue;
    if (region === 'rearDelts') {
      const machineFly = candidates.find(({ baseId }) => baseId === reversePecDeck);
      if (machineFly) {
        addBest([machineFly], region);
        continue;
      }
    }
    const direct = remainingCandidates.filter((candidate) => covers(candidate, region));
    addBest(direct.length ? direct : remainingCandidates.filter(({ allocation }) => (allocation[region] ?? 0) > 0), region);
  }

  const includesChestOrBack = targets.some((region) => region === 'chest' || region === 'lats' || region === 'upperBack' || region === 'rearDelts' || region === 'lowerBack');
  const order = (candidate: Candidate) => includesChestOrBack && (overheadPresses.has(candidate.baseId) || candidate.baseId === 'landmine-press')
    ? liftOrder.afterChestAndBack : candidate.order;
  const standard = [...picks].sort((a, b) => order(a) - order(b));
  const fullBody = isFullBodySelection(new Set(targets));
  if (!fullBody && mode === 'standard') return standard.map(({ id }) => plannedLift(id, 2));
  if (!fullBody && mode === 'maximalist') {
    const lifts = standard.map(({ id }) => plannedLift(id, 2));
    for (const setCount of [3, 4]) {
      for (const [index, lift] of lifts.entries()) {
        const expanded = lifts.map((item, slot) => slot === index ? plannedLift(lift.exerciseId, setCount) : item);
        if (estimateRoutineDuration(expanded, mode).maxMinutes <= 120) lifts[index] = expanded[index];
      }
    }
    return lifts;
  }

  const plan = new Set<Candidate>();
  function choose(match: (candidate: Candidate) => boolean) {
    const candidate = standard.find(match);
    if (candidate) plan.add(candidate);
  }
  function direct(region: Target) {
    if (targets.includes(region)) choose(({ allocation, highest }) => allocation[region] === highest);
  }
  function fillCoverage(limit: number) {
    for (const region of targets) {
      if (plan.size >= limit) break;
      if ([...plan].some(({ allocation }) => (allocation[region] ?? 0) >= 20)) continue;
      direct(region);
      if (![...plan].some(({ allocation }) => (allocation[region] ?? 0) > 0)) {
        choose(({ allocation }) => (allocation[region] ?? 0) > 0);
      }
    }
  }

  choose(({ baseId }) => quadCompoundIds.has(baseId));
  if (!plan.size && targets.includes('quads')) direct('quads');
  if (fullBody) direct('chest');
  choose(({ baseId }) => hingeIds.has(baseId));
  if (fullBody && !targets.includes('hamstrings') && ![...plan].some(({ baseId }) => hingeIds.has(baseId))) {
    direct('glutes');
  }

  if (mode === 'minimalist') {
    if (fullBody) {
      choose(({ baseId }) => (targets.includes('upperBack') ? rowIds : verticalPullIds).has(baseId));
      if (targets.includes('hamstrings')) choose(({ baseId }) => hamstringCurlIds.has(baseId));
    } else if (targets.includes('hamstrings')) {
      choose(({ baseId }) => hamstringCurlIds.has(baseId));
    }
    fillCoverage(6);
    return [...plan].sort((a, b) => order(a) - order(b)).map(({ id }) => plannedLift(id, 2));
  }

  choose(({ baseId }) => rowIds.has(baseId));
  choose(({ baseId }) => verticalPullIds.has(baseId));
  const mainLifts = new Set(plan);
  choose(({ baseId }) => baseId === 'leg-extension');
  choose(({ baseId }) => hamstringCurlIds.has(baseId));
  direct('sideDelts');
  direct('calves');
  if (mode === 'maximalist') {
    direct('biceps');
    direct('triceps');
    direct('abs');
  }
  fillCoverage(mode === 'maximalist' ? 12 : 9);
  return [...plan].map((candidate) => plannedLift(candidate.id, mainLifts.has(candidate) ? mode === 'maximalist' ? 4 : 3 : 2));
}

export function estimateRoutineDuration(lifts: readonly RoutineLift[], mode: RoutineMode = 'standard') {
  const workingSets = lifts.reduce((total, lift) => total + lift.setCount, 0);
  const compoundLifts = lifts.filter(({ exerciseId }) => routineLiftOrder({ id: baseExerciseId(exerciseId), isDefault: true }) < liftOrder.isolation);
  const compoundRests = compoundLifts.reduce((total, lift) => total + lift.setCount - 1, 0);
  const isolationRests = workingSets - lifts.length - compoundRests;
  const transitions = Math.max(0, lifts.length - 1);
  const extendedRest = mode === 'maximalist';
  const warmup = compoundLifts.length ? Math.min(extendedRest ? 8 : 6, 2 + compoundLifts.length * (extendedRest ? 2 : 1)) : 2;
  const min = workingSets * 0.5 + compoundRests * (extendedRest ? 2.75 : 2) + isolationRests * (extendedRest ? 1.5 : 1) + transitions + warmup;
  const max = workingSets * 0.75 + compoundRests * (extendedRest ? 3.5 : 3) + isolationRests * (extendedRest ? 2 : 1.5) + transitions * 1.5 + warmup + 4;
  const minMinutes = Math.max(5, Math.round(min / 5) * 5);
  return { workingSets, minMinutes, maxMinutes: Math.max(minMinutes + 5, Math.round(max / 5) * 5) };
}

export function routineMuscleCoverage(selected: ReadonlySet<HeatmapRegion>, lifts: readonly RoutineLift[], catalog: ReadonlyMap<string, Exercise>) {
  const allocations = lifts.map(({ exerciseId }) => exerciseMuscleAllocation(exerciseId, catalog.get(exerciseId)));
  const direct: HeatmapRegion[] = [];
  const indirect: HeatmapRegion[] = [];
  const uncovered: HeatmapRegion[] = [];
  for (const region of selected) {
    if (allocations.some((allocation) => allocation[region] === Math.max(...Object.values(allocation)))) direct.push(region);
    else if (allocations.some((allocation) => (allocation[region] ?? 0) > 0)
      || (region === 'forearms' && lifts.some(({ exerciseId }) => hasForearmSupport(exerciseId)))) indirect.push(region);
    else uncovered.push(region);
  }
  return { direct, indirect, uncovered };
}
