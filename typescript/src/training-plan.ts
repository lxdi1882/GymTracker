import type { Exercise } from './exercises.ts';
import type { WorkoutExercise } from './workout.ts';

export const muscles = [
  ['chest', 'Chest'], ['back', 'Back'], ['front-delts', 'Front delts'], ['side-delts', 'Side delts'],
  ['rear-delts', 'Rear delts'], ['biceps', 'Biceps'], ['triceps', 'Triceps'], ['forearms', 'Forearms'],
  ['quads', 'Quads'], ['hamstrings', 'Hamstrings'], ['glutes', 'Glutes'], ['calves', 'Calves'], ['core', 'Core'],
] as const;
export type Muscle = (typeof muscles)[number][0];
export const muscleName = Object.fromEntries(muscles) as Record<Muscle, string>;

const push = ['chest', 'front-delts', 'side-delts', 'triceps'] as const;
const pull = ['back', 'rear-delts', 'biceps', 'forearms'] as const;
const legs = ['quads', 'hamstrings', 'glutes', 'calves'] as const;

export const splits = [
  { id: 'upper', name: 'Upper', muscles: [...push, ...pull] },
  { id: 'push', name: 'Push', muscles: push },
  { id: 'pull', name: 'Pull', muscles: pull },
  { id: 'torso', name: 'Torso', muscles: ['chest', 'back'] },
  { id: 'arms', name: 'Arms & Shoulders', muscles: ['biceps', 'triceps', 'forearms', 'front-delts', 'side-delts', 'rear-delts'] },
  { id: 'legs', name: 'Legs', muscles: legs },
  { id: 'full-body', name: 'Full Body', muscles: [...push, ...pull, ...legs] },
] as const;

export type Split = (typeof splits)[number]['id'];
export type TrainingFocus = { split: Split | null; core: boolean };
export const defaultFocus: TrainingFocus = { split: null, core: false };
export type Goals = Partial<Record<Muscle, number>>;
export type Coverage = { muscle: Muscle; count: number; target: number };
export type PlanContext = { focus: TrainingFocus; goals: Goals; coverage: Coverage[]; recent: string[]; bySplit: Partial<Record<Split, string[]>> };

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

export function exerciseMuscle(exercise: Pick<Exercise, 'muscleGroup' | 'subTarget'>): Muscle | null {
  const group = exercise.muscleGroup.trim().toLowerCase();
  const target = exercise.subTarget.trim().toLowerCase();
  if (group === 'chest' || group === 'back' || group === 'core') return group;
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
    if (target.includes('hamstring')) return 'hamstrings';
    if (target.includes('calf') || target.includes('calves')) return 'calves';
    if (target.includes('glute') || target.includes('posterior')) return 'glutes';
    return 'quads';
  }
  return null;
}

export function calculateCoverage(rows: { day: string; muscleGroup: string; subTarget: string }[], goals: Goals): Coverage[] {
  const days = new Map<Muscle, Set<string>>();
  for (const row of rows) {
    const muscle = exerciseMuscle(row);
    if (!muscle) continue;
    const seen = days.get(muscle) ?? new Set<string>();
    seen.add(row.day);
    days.set(muscle, seen);
  }
  return muscles.map(([muscle]) => ({ muscle, count: days.get(muscle)?.size ?? 0, target: goals[muscle] ?? 2 }));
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
