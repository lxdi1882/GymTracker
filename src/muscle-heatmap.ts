import { baseExerciseId, type Exercise } from './exercises.ts';
import type { HistoryLift } from './history.ts';
import type { WorkoutExercise } from './workout.ts';

export const heatmapRegions = {
  chest: 'Chest',
  frontDelts: 'Front delts',
  sideDelts: 'Side delts',
  rearDelts: 'Rear delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  upperBack: 'Upper back',
  lats: 'Lats',
  lowerBack: 'Lower back',
  abs: 'Abs',
  hipFlexors: 'Hip flexors',
  glutes: 'Glutes',
  adductors: 'Adductors',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
  unmapped: 'Unmapped',
} as const;

export type HeatmapRegion = keyof typeof heatmapRegions;
type Allocation = Partial<Record<HeatmapRegion, number>>;

// The studies guide muscle selection. Shares are display defaults, in percent of a set.
// Bench: PMC7579505, push-ups: PMC7196742, dips: doi:10.3390/ijerph192013211.
// Pulldowns: PMC11057623. Rows: https://air.unimi.it/handle/2434/1189176. Presses: PMC9354811.
// Squats/hip thrusts: PMC10593473, lunges/step-ups: PMC7112217, RDLs: PMC8835508.
// Deadlift variants: PMID 11932579 and 39705135.
const compoundProfiles: readonly [readonly string[], Allocation][] = [
  [['barbell-bench-press', 'dumbbell-bench-press', 'machine-chest-press', 'smith-machine-bench-press', 'push-up'],
    { chest: 50, triceps: 25, frontDelts: 25 }],
  [['incline-barbell-bench-press', 'incline-machine-chest-press', 'incline-dumbbell-press'],
    { chest: 50, frontDelts: 30, triceps: 20 }],
  [['decline-barbell-bench-press'], { chest: 60, triceps: 25, frontDelts: 15 }],
  [['close-grip-barbell-bench-press', 'dips'], { triceps: 50, chest: 30, frontDelts: 20 }],
  [['pull-up', 'close-grip-pull-ups', 'neutral-grip-pull-up', 'lat-pulldown-machine',
    'wide-grip-lat-pulldown', 'neutral-grip-lat-pulldown', 'single-arm-cable-pulldown'],
    { lats: 60, biceps: 25, upperBack: 15 }],
  [['chin-up'], { lats: 50, biceps: 35, upperBack: 15 }],
  [['single-arm-dumbbell-row'], { lats: 50, upperBack: 25, biceps: 15, rearDelts: 10 }],
  [['barbell-row', 'pendlay-row', 'chest-supported-dumbbell-row', 'chest-supported-machine-row'],
    { upperBack: 40, lats: 30, biceps: 15, rearDelts: 15 }],
  // Grip-width emphasis follows PMID 43081124. Shares are app estimates, not EMG measurements.
  [['seated-cable-row'], { upperBack: 50, rearDelts: 20, lats: 15, biceps: 10, forearms: 5 }],
  [['close-grip-seated-cable-row'], { lats: 50, upperBack: 20, biceps: 15, rearDelts: 10, forearms: 5 }],
  [['t-bar-rows-wide-grip'], { upperBack: 50, rearDelts: 25, lats: 15, biceps: 10 }],
  [['machine-pullover'], { lats: 65, chest: 35 }],
  [['back-extension'], { lowerBack: 50, glutes: 30, hamstrings: 20 }],
  [['barbell-squat', 'smith-machine-squat'], { quads: 45, glutes: 35, adductors: 20 }],
  [['front-squat', 'goblet-squat', 'hack-squat', 'belt-squat', 'leg-press-machine', 'single-leg-leg-press'],
    { quads: 60, glutes: 25, adductors: 15 }],
  [['dumbbell-bulgarian-split-squat', 'dumbbell-walking-lunge', 'dumbbell-step-up'],
    { quads: 45, glutes: 40, hamstrings: 15 }],
  [['deadlift'], { glutes: 27, hamstrings: 27, lowerBack: 27, quads: 19 }],
  [['sumo-deadlift'], { glutes: 30, quads: 25, adductors: 20, hamstrings: 15, lowerBack: 10 }],
  [['trap-bar-deadlift'], { quads: 35, glutes: 30, hamstrings: 20, lowerBack: 15 }],
  [['romanian-deadlift', 'dumbbell-romanian-deadlift', 'barbell-good-morning'],
    { hamstrings: 40, glutes: 40, lowerBack: 20 }],
  [['barbell-hip-thrust', 'machine-hip-thrust'], { glutes: 80, hamstrings: 20 }],
  [['barbell-overhead-press', 'machine-shoulder-press', 'seated-dumbbell-shoulder-press', 'arnold-press'],
    { frontDelts: 45, sideDelts: 25, triceps: 25, upperBack: 5 }],
  [['landmine-press'], { frontDelts: 50, triceps: 30, chest: 20 }],
  [['cable-face-pull'], { rearDelts: 60, upperBack: 40 }],
  [['hanging-leg-raise', 'hanging-knee-raise', 'captains-chair-knee-raise'], { abs: 60, hipFlexors: 40 }],
  [['lying-leg-raise'], { hipFlexors: 60, abs: 40 }],
  [['ab-wheel-rollout'], { abs: 80, lats: 20 }],
];

const compounds = new Map(compoundProfiles.flatMap(([ids, shares]) => ids.map((id) => [id, shares] as const)));
// Grip credit is additive so the other muscle credits stay the same.
const forearmSupportExercises = new Set([
  'pull-up', 'close-grip-pull-ups', 'neutral-grip-pull-up', 'chin-up',
  'lat-pulldown-machine', 'wide-grip-lat-pulldown', 'neutral-grip-lat-pulldown',
  'single-arm-cable-pulldown', 'straight-arm-cable-pulldown',
  'single-arm-dumbbell-row', 'barbell-row', 'pendlay-row',
  'chest-supported-dumbbell-row', 'chest-supported-machine-row', 't-bar-rows-wide-grip',
  'deadlift', 'sumo-deadlift', 'trap-bar-deadlift', 'romanian-deadlift', 'dumbbell-romanian-deadlift',
]);
const forearmSupportPercent = 25;

export function hasForearmSupport(exerciseId: string) {
  return forearmSupportExercises.has(baseExerciseId(exerciseId));
}

type MappedRegion = Exclude<HeatmapRegion, 'unmapped'>;

function primaryRegion(exercise: Exercise): MappedRegion | undefined {
  const target = exercise.subTarget.trim().toLowerCase();
  const group = exercise.muscleGroup.trim().toLowerCase();
  if (group === 'chest' || /\b(chest|pecs?|pectorals?)\b/.test(target)) return 'chest';
  if (/\b(triceps|tricep)\b/.test(target)) return 'triceps';
  if (/\b(biceps|bicep)\b/.test(target)) return 'biceps';
  if (/\b(forearms?|brachioradialis|grip)\b/.test(target)) return 'forearms';
  if (/\b(rear|posterior) delt/.test(target)) return 'rearDelts';
  if (/\b(side|lateral|medial) delt/.test(target)) return 'sideDelts';
  if (/\b(front|anterior) delt/.test(target)) return 'frontDelts';
  if (/\b(lats?|latissimus)\b/.test(target)) return 'lats';
  if (/\b(lower back|erectors?)\b/.test(target)) return 'lowerBack';
  if (/\b(upper back|traps?|trapezius|rhomboids?)\b/.test(target)) return 'upperBack';
  if (/\b(quads?|quadriceps)\b/.test(target)) return 'quads';
  if (/\b(hamstrings?|hams)\b/.test(target)) return 'hamstrings';
  if (/\b(glutes?|gluteus|gluteals?|abductors?)\b/.test(target)) return 'glutes';
  if (/\b(adductors?|inner thighs?)\b/.test(target)) return 'adductors';
  if (/\b(calves|calf|gastrocnemius|soleus)\b/.test(target)) return 'calves';
  if (/\b(hip flexors?|iliopsoas)\b/.test(target)) return 'hipFlexors';
  if (group === 'core' || /\b(abs|abdominals?|obliques?)\b/.test(target)) return 'abs';
}

export function exerciseMuscleAllocation(exerciseId: string, exercise?: Exercise): Allocation {
  return compounds.get(baseExerciseId(exerciseId)) ?? { [(exercise && primaryRegion(exercise)) ?? 'unmapped']: 100 };
}

export const weeklyHeatmapSetTarget = 10;

export function heatmapProgress(sets: number, fullColorSets: number) {
  return Math.min(sets / fullColorSets, 1);
}

export function heatmapOpacity(sets: number, fullColorSets: number) {
  if (sets <= 0) return 0;
  const minimumOpacity = 0.18;
  const oneSetOpacity = 0.28;
  if (sets <= 1) return minimumOpacity + (oneSetOpacity - minimumOpacity) * sets;
  return oneSetOpacity + (1 - oneSetOpacity) * heatmapProgress(sets - 1, fullColorSets - 1);
}

export type HeatmapCounts = readonly Pick<HistoryLift, 'exerciseId' | 'workingSets'>[];

export function workoutHeatmapCounts(exercises: readonly WorkoutExercise[]): HeatmapCounts {
  return exercises.map(({ exerciseId, sets }) => ({
    exerciseId,
    workingSets: sets.filter(({ isWarmup }) => !isWarmup).length,
  }));
}

export function muscleHeatmap(
  counts: HeatmapCounts,
  catalog: readonly Exercise[],
  credit: 'proportional' | 'full-primary' = 'proportional',
) {
  const exercises = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const contributions = new Map<HeatmapRegion, Map<string, number>>();
  let total = 0;
  let totalPoints = 0;

  for (const { exerciseId, workingSets } of counts) {
    if (workingSets <= 0) continue;
    total += workingSets;
    const allocation = exerciseMuscleAllocation(exerciseId, exercises.get(exerciseId));
    const regions = Object.entries(allocation) as [HeatmapRegion, number][];
    // Equal highest allocations are co-primary, as with glutes and hamstrings in Romanian deadlifts.
    const highestShare = Math.max(...regions.map(([, share]) => share));
    if (credit === 'full-primary' && hasForearmSupport(exerciseId) && allocation.forearms === undefined) {
      regions.push(['forearms', forearmSupportPercent]);
    }
    for (const [region, share] of regions) {
      const pointsPerSet = credit === 'full-primary' && allocation[region] === highestShare ? 100 : share;
      const points = workingSets * pointsPerSet;
      const lifts = contributions.get(region) ?? new Map<string, number>();
      lifts.set(exerciseId, (lifts.get(exerciseId) ?? 0) + points);
      totalPoints += points;
      contributions.set(region, lifts);
    }
  }

  const regions = [...contributions].map(([region, lifts]) => {
    const points = [...lifts.values()].reduce((sum, value) => sum + value, 0);
    return {
      region,
      share: points / totalPoints,
      sets: points / 100,
      lifts: [...lifts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id, value]) => ({
        id, name: exercises.get(id)?.name ?? id, sets: value / 100,
      })),
    };
  }).sort((a, b) => b.share - a.share || heatmapRegions[a.region].localeCompare(heatmapRegions[b.region]));

  return { total, regions };
}
