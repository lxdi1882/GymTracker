import type { Exercise } from './exercises.ts';
import type { Routine } from './routines.ts';
import type { WorkoutExercise } from './workout.ts';

export const muscles = [
  ['chest', 'Chest'], ['lats', 'Lats'], ['upper-back', 'Upper back'], ['lower-back', 'Lower back'], ['front-delts', 'Front delts'], ['side-delts', 'Side delts'],
  ['rear-delts', 'Rear delts'], ['biceps', 'Biceps'], ['triceps', 'Triceps'], ['forearms', 'Forearms'],
  ['quads', 'Quads'], ['adductors', 'Adductors'], ['hamstrings', 'Hamstrings'], ['glutes', 'Glutes'], ['calves', 'Calves'], ['core', 'Core'],
] as const;
export type Muscle = (typeof muscles)[number][0];
export const muscleName = Object.fromEntries(muscles) as Record<Muscle, string>;

export const goalAreas: { name: string; muscles: Muscle[]; subTargets?: 'chest' | 'core' }[] = [
  { name: 'Chest', muscles: ['chest'], subTargets: 'chest' },
  { name: 'Back', muscles: ['lats', 'upper-back', 'lower-back'] },
  { name: 'Shoulders', muscles: ['front-delts', 'side-delts', 'rear-delts'] },
  { name: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
  { name: 'Legs', muscles: ['quads', 'adductors', 'hamstrings', 'glutes', 'calves'] },
  { name: 'Core', muscles: ['core'], subTargets: 'core' },
];

export function goalAreaNames(covered: readonly Muscle[]) {
  return goalAreas.filter(({ muscles }) => muscles.some((muscle) => covered.includes(muscle))).map(({ name }) => name);
}

const push = ['chest', 'front-delts', 'side-delts', 'triceps'] as const;
const torsoBack = ['lats', 'upper-back'] as const;
const pull = [...torsoBack, 'rear-delts', 'biceps', 'forearms'] as const;
const legs = ['quads', 'adductors', 'hamstrings', 'glutes', 'calves', 'lower-back'] as const;

export const splits = [
  { id: 'upper', name: 'Upper', muscles: [...push, ...pull] },
  { id: 'push', name: 'Push', muscles: push },
  { id: 'pull', name: 'Pull', muscles: pull },
  { id: 'torso', name: 'Torso', muscles: ['chest', ...torsoBack] },
  { id: 'arms', name: 'Arms & Shoulders', muscles: ['biceps', 'triceps', 'forearms', 'front-delts', 'side-delts', 'rear-delts'] },
  { id: 'legs', name: 'Legs', muscles: legs },
  { id: 'full-body', name: 'Full Body', muscles: [...push, ...pull, ...legs] },
] as const;

export type Split = (typeof splits)[number]['id'];
export type TrainingFocus = { split: Split | null; core: boolean };
export const defaultFocus: TrainingFocus = { split: null, core: false };
export type Goals = Partial<Record<Muscle, number>>;
export type SavedGoals = Goals & { back?: number };
export type Coverage = { muscle: Muscle; count: number; target: number; supportingDays?: number };
type ExerciseTarget = Pick<Exercise, 'muscleGroup' | 'subTarget'> & Partial<Pick<Exercise, 'id'>>;
export type CoverageRow = ExerciseTarget & { day: string };
export type MuscleGoalGain = { muscle: Muscle; before: number; after: number; target: number };
type GoalSubTarget = { name: string; count: number };
export type PlanContext = {
  focus: TrainingFocus;
  goals: Goals;
  day: string;
  trainedToday: Muscle[];
  coverage: Coverage[];
  subTargetCoverage: Record<'chest' | 'core', GoalSubTarget[]>;
  recent: string[];
  bySplit: Partial<Record<Split, string[]>>;
};

export const isSplit = (value: unknown): value is Split => splits.some(({ id }) => value === id);
export const isMuscle = (value: unknown): value is Muscle => muscles.some(([id]) => id === value);
export const splitName = (value?: Split | null) => splits.find(({ id }) => id === value)?.name ?? 'Just log';

export function focusFromSettings(value?: string | null): TrainingFocus {
  if (!value) return defaultFocus;
  const focus = JSON.parse(value) as Partial<TrainingFocus>;
  return { split: isSplit(focus.split) ? focus.split : null, core: focus.core === true };
}

export function checkFrequency(muscle: Muscle, target: number) {
  if (!isMuscle(muscle) || !Number.isInteger(target) || target < 0 || target > 7) throw new RangeError('Choose from zero to seven days.');
}

export function normalizeMuscleGoals({ back, ...goals }: SavedGoals): Goals {
  if (back === undefined) return goals;
  return { ...goals, lats: goals.lats ?? back, 'upper-back': goals['upper-back'] ?? back };
}

export function exerciseMuscle(exercise: ExerciseTarget): Muscle | null {
  const group = exercise.muscleGroup.trim().toLowerCase();
  const target = exercise.subTarget.trim().toLowerCase();
  if (group === 'back') {
    const backTarget = target.replace(/[-_]/g, ' ').replace(/\s+/g, ' ');
    if (/^(?:lats?|latissimus dorsi)$/.test(backTarget)) return 'lats';
    if (/^(?:upper(?: back)?|mid(?:dle)? back|traps|trapezius|rhomboids?)$/.test(backTarget)) return 'upper-back';
    if (/^(?:lower(?: back)?|lumbar|(?:spinal )?erectors?|erector spinae)$/.test(backTarget)) return 'lower-back';
    return null;
  }
  if (group === 'chest' || group === 'core') return group;
  if (group === 'arms') {
    if (target.includes('triceps')) return 'triceps';
    if (target.includes('biceps')) return 'biceps';
    if (target.includes('forearm')) return 'forearms';
  }
  if (group === 'shoulders') {
    if (target.includes('rear')) return 'rear-delts';
    if (target.includes('side') || target.includes('lateral')) return 'side-delts';
    return 'front-delts';
  }
  if (group === 'legs') {
    if (target.includes('adductor')) return 'adductors';
    if (target.includes('hamstring')) return 'hamstrings';
    if (target.includes('calf') || target.includes('calves')) return 'calves';
    if (target.includes('glute') || target.includes('posterior')) return 'glutes';
    return 'quads';
  }
  return null;
}

export function exerciseGoalMuscles(exercise: ExerciseTarget): Muscle[] {
  const primary = exerciseMuscle(exercise);
  if (!primary) return [];
  if (primary === 'glutes' && exercise.subTarget.trim().toLowerCase() === 'posterior chain') {
    return [primary, 'hamstrings', 'lower-back'];
  }
  if (primary === 'hamstrings' && exercise.id === 'dumbbell-romanian-deadlift') return [primary, 'lower-back'];
  return [primary];
}

function movementPattern(name: string) {
  const patterns = [
    /\b(?:pull[- ]?ups?|chin[- ]?ups?|pull[- ]?downs?)\b/i,
    /\b(?:rows?|rowing)\b/i,
    /\b(?:shoulder|overhead|military) press\b/i,
    /\b(?:bench|chest|incline|decline)\b.*\bpress\b|\b(?:dumbbell|barbell) press\b/i,
    /\b(?:squats?|leg press|lunges?)\b/i,
    /\b(?:deadlifts?|good mornings?)\b/i,
    /\b(?:flies|flyes|fly|pec[k]? deck)\b/i,
    /\bcurls?\b/i,
    /\bextensions?\b/i,
  ];
  return patterns.findIndex((pattern) => pattern.test(name));
}

export function suggestExerciseSwaps(source: Exercise, candidates: Exercise[]) {
  const primary = exerciseMuscle(source);
  const group = source.muscleGroup.trim().toLowerCase();
  const target = source.subTarget.trim().toLowerCase();
  const movement = movementPattern(source.name);
  return candidates
    .filter((exercise) => exercise.id !== source.id)
    .flatMap((exercise) => {
      const sameTarget = group === exercise.muscleGroup.trim().toLowerCase()
        && target === exercise.subTarget.trim().toLowerCase();
      if (!sameTarget && (!primary || primary !== exerciseMuscle(exercise))) return [];
      const sameMovement = movement >= 0 && movement === movementPattern(exercise.name);
      return [{ exercise, score: Number(sameMovement) * 2 + Number(sameTarget) }];
    })
    .sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name))
    .slice(0, 5)
    .map(({ exercise }) => exercise);
}

export function calculateCoverage(rows: CoverageRow[], goals: Goals): Coverage[] {
  const days = new Map<Muscle, Set<string>>();
  const lowerBackSupport = new Set<string>();
  for (const row of rows) {
    const worked = exerciseGoalMuscles(row);
    if (worked[0] !== 'lower-back' && worked.includes('lower-back')) lowerBackSupport.add(row.day);
    for (const muscle of worked) {
      const seen = days.get(muscle) ?? new Set<string>();
      seen.add(row.day);
      days.set(muscle, seen);
    }
  }
  return muscles.map(([muscle]) => ({
    muscle, count: days.get(muscle)?.size ?? 0, target: goals[muscle] ?? 2,
    ...(muscle === 'lower-back' && lowerBackSupport.size ? { supportingDays: lowerBackSupport.size } : {}),
  }));
}

export function calculateGoalSubTargets(rows: CoverageRow[]): PlanContext['subTargetCoverage'] {
  const days = {
    chest: new Map<string, Set<string>>(['Upper chest', 'Mid chest', 'Lower chest'].map((name) => [name, new Set()])),
    core: new Map<string, Set<string>>([['Abs', new Set()]]),
  };
  const chestNames: Record<string, string> = { upper: 'Upper chest', mid: 'Mid chest', lower: 'Lower chest' };
  for (const row of rows) {
    const muscle = exerciseMuscle(row);
    if (muscle !== 'chest' && muscle !== 'core') continue;
    const target = row.subTarget.trim();
    if (!target) continue;
    const key = target.toLowerCase().replace(/\s+chest$/, '');
    const name = muscle === 'chest' && Object.hasOwn(chestNames, key) ? chestNames[key] : target;
    const targets = days[muscle];
    const label = [...targets.keys()].find((known) => known.toLowerCase() === name.toLowerCase()) ?? name;
    const dates = targets.get(label) ?? new Set<string>();
    dates.add(row.day);
    targets.set(label, dates);
  }
  return {
    chest: [...days.chest].map(([name, dates]) => ({ name, count: dates.size })),
    core: [...days.core].map(([name, dates]) => ({ name, count: dates.size })),
  };
}

export function muscleGoalGains(previous: CoverageRow[], workout: CoverageRow[], goals: Goals): MuscleGoalGain[] {
  if (!workout.length) return [];
  const before = new Map(calculateCoverage(previous, goals).map(({ muscle, count }) => [muscle, count]));
  return calculateCoverage([...previous, ...workout], goals).flatMap(({ muscle, count, target }) => {
    const prior = before.get(muscle) ?? 0;
    return target > 0 && count > prior ? [{ muscle, before: prior, after: count, target }] : [];
  });
}

export function weeklyMuscleProgress(rows: CoverageRow[], goals: Goals, day: string) {
  return {
    day,
    trainedToday: [...new Set(rows.filter((row) => row.day === day).flatMap(exerciseGoalMuscles))],
    coverage: calculateCoverage(rows, goals),
    subTargetCoverage: calculateGoalSubTargets(rows),
  };
}

export function routineGoalMuscles(routine: Routine, catalog: ReadonlyMap<string, Exercise>) {
  return [...new Set(routine.lifts.flatMap(({ exerciseId }) => {
    const exercise = catalog.get(exerciseId);
    return exercise ? exerciseGoalMuscles(exercise) : [];
  }))];
}

export function recommendRoutine(routines: Routine[], catalog: ReadonlyMap<string, Exercise>, plan: Pick<PlanContext, 'coverage' | 'trainedToday'>) {
  const trained = new Set(plan.trainedToday);
  const due = plan.coverage.filter(({ muscle, count, target }) => count < target && !trained.has(muscle));
  let best: { routine: Routine; muscles: Muscle[]; score: number } | undefined;
  for (const routine of routines) {
    const covered = new Set(routineGoalMuscles(routine, catalog));
    const matched = due.filter(({ muscle }) => covered.has(muscle));
    if (!matched.length) continue;
    const score = matched.reduce((total, { count, target }) => total + (target - count) / target, 0);
    if (!best || score > best.score || (score === best.score && matched.length > best.muscles.length)) {
      best = { routine, muscles: matched.map(({ muscle }) => muscle), score };
    }
  }
  return best;
}

export function suggestedSplit(coverage: Coverage[]) {
  let best: { id: Split; due: Coverage[]; score: number } | undefined;
  for (const split of splits) {
    const due = coverage.filter(({ muscle, count, target }) =>
      (split.muscles as readonly Muscle[]).includes(muscle) && count < target);
    if (!due.length) continue;
    const score = due.reduce((sum, { count, target }) => sum + (target - count) / target, 0) / split.muscles.length;
    if (!best || score > best.score) best = { id: split.id, due, score };
  }
  return best;
}

export function workoutShortcuts(catalog: Exercise[], focus: TrainingFocus, plan?: PlanContext) {
  const ordered = new Set<string>();
  const group = splits.find(({ id }) => id === focus.split);
  const available = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  function append(ids: string[]) {
    for (const id of ids) {
      const exercise = available.get(id);
      const muscle = exercise && exerciseMuscle(exercise);
      if (exercise && (muscle === 'core' ? focus.core || !group : !group || (muscle && (group.muscles as readonly Muscle[]).includes(muscle)))) {
        ordered.add(id);
      }
    }
  }
  if (focus.split) append(plan?.bySplit[focus.split] ?? []);
  append(plan?.recent ?? []);
  if (group) append(catalog.map(({ id }) => id));
  const list = [...ordered];
  if (!focus.core) return list;
  const core = (plan?.recent ?? []).map((id) => available.get(id))
    .find((exercise) => exercise && exerciseMuscle(exercise) === 'core')
    ?? catalog.find((exercise) => exerciseMuscle(exercise) === 'core');
  return core ? [...list.filter((id) => id !== core.id).slice(0, 4), core.id, ...list.filter((id) => id !== core.id).slice(4)] : list;
}

export function nextWorkoutLift(order: string[], selected: string, logged: WorkoutExercise[]) {
  const position = order.indexOf(selected);
  const used = new Set(logged.filter((lift) => lift.sets.some((set) => !set.isWarmup)).map(({ exerciseId }) => exerciseId));
  return [...order.slice(position + 1), ...order.slice(0, Math.max(0, position))]
    .find((id) => !used.has(id));
}
