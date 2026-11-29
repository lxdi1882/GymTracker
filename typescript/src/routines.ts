import type { WorkoutExercise, WorkoutSet } from './workout.ts';

export type RoutineLift = { exerciseId: string; setCount: number };
export type Routine = { id: string; name: string; lifts: RoutineLift[] };
export type RoutineSession = {
  routine: Routine;
  startedAt: number;
  previous: Record<string, WorkoutSet[]>;
  swappedFrom?: Record<string, string[]>;
};
export type WorkoutFinishOptions = { note?: string; updateRoutine?: boolean };

export function checkRoutine(routine: Routine, allowed: ReadonlySet<string>) {
  if (!routine.id || !routine.name.trim() || routine.name.length > 60 || !routine.lifts.length) {
    throw new Error('Name the routine and add at least one exercise.');
  }
  const ids = new Set<string>();
  for (const { exerciseId, setCount } of routine.lifts) {
    if (!allowed.has(exerciseId) || ids.has(exerciseId) || !Number.isInteger(setCount) || setCount < 1 || setCount > 30) {
      throw new Error('Use each exercise once and give it between 1 and 30 sets.');
    }
    ids.add(exerciseId);
  }
}

export function upsertRoutine(routines: Routine[], routine: Routine) {
  const existing = routines.some(({ id }) => id === routine.id);
  return existing ? routines.map((item) => item.id === routine.id ? routine : item) : [...routines, routine];
}

export function plannedExerciseIds(active: RoutineSession) {
  return new Set(active.routine.lifts.flatMap(({ exerciseId }) => [...(active.swappedFrom?.[exerciseId] ?? []), exerciseId]));
}

export function completedRoutineSlots(active: RoutineSession, exerciseId: string, exercises: WorkoutExercise[]) {
  const slots = new Map<number, { exerciseId: string; set: WorkoutSet; index: number }>();
  const ids = new Set([exerciseId, ...(active.swappedFrom?.[exerciseId] ?? [])]);
  for (const lift of exercises) {
    if (!ids.has(lift.exerciseId)) continue;
    lift.sets.forEach((set, index) => {
      if (set.routineSlot !== undefined) slots.set(set.routineSlot, { exerciseId: lift.exerciseId, set, index });
    });
  }
  return slots;
}

export function checkOpenRoutineSlot(active: RoutineSession | null, exerciseId: string, exercises: WorkoutExercise[], slot: number) {
  const lift = active?.routine.lifts.find((item) => item.exerciseId === exerciseId);
  if (!active || !lift || slot >= lift.setCount || completedRoutineSlots(active, exerciseId, exercises).has(slot)) {
    throw new Error('That routine set is unavailable or already completed.');
  }
}

export function swapRoutineExercise(active: RoutineSession | null, exercises: WorkoutExercise[], from: string, to: string): RoutineSession {
  const lift = active?.routine.lifts.find(({ exerciseId }) => exerciseId === from);
  if (!active || !lift || completedRoutineSlots(active, from, exercises).size >= lift.setCount) {
    throw new Error('That exercise has no sets left to swap.');
  }
  if (plannedExerciseIds(active).has(to) || exercises.some(({ exerciseId }) => exerciseId === to)) {
    throw new Error('That exercise is already in the workout.');
  }
  const swappedFrom = { ...active.swappedFrom };
  const retained = [...(swappedFrom[from] ?? [])];
  if (exercises.some(({ exerciseId }) => exerciseId === from)) retained.push(from);
  delete swappedFrom[from];
  if (retained.length) swappedFrom[to] = retained;
  const lifts = active.routine.lifts.map((item) => item === lift ? { ...item, exerciseId: to } : item);
  return { ...active, routine: { ...active.routine, lifts }, swappedFrom };
}

export function completedRoutineExercises(active: RoutineSession, exercises: WorkoutExercise[]) {
  const order = new Map([...plannedExerciseIds(active)].map((id, index) => [id, index]));
  return [...exercises]
    .sort((left, right) => (order.get(left.exerciseId) ?? Infinity) - (order.get(right.exerciseId) ?? Infinity))
    .map(({ exerciseId, sets }) => ({
      exerciseId,
      sets: [...sets].sort((left, right) => (left.routineSlot ?? Infinity) - (right.routineSlot ?? Infinity)),
    }));
}
