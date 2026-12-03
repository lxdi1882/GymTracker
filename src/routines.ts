import { exerciseLoad } from './exercises.ts';
import { profileContext, type Profile, type StrengthContext } from './training-profile.ts';
import { isPinLevel, sameSetLoad, type Workout, type WorkoutDraft, type WorkoutExercise, type WorkoutSet } from './workout.ts';

export type SetTarget = { weightKg?: number; pinLevel?: number; minReps?: number; maxReps?: number };
export type PlannedSet = { exerciseId: string; slot: number; target: SetTarget };
export type RoutineLift = { exerciseId: string; setCount: number; targets?: (SetTarget | null)[] };
export type Routine = { id: string; name: string; lifts: RoutineLift[] };
export type RoutineSession = {
  routine: Routine;
  startedAt: number;
  previous: Record<string, WorkoutSet[]>;
  swappedFrom?: Record<string, string[]>;
  unplanned?: boolean;
  plan?: PlannedSet[];
  pinLevelExerciseIds?: string[];
  bodyweightKg?: number;
  strengthContext?: StrengthContext;
};
export type WorkoutFinishOptions = { note?: string; updateRoutine?: boolean };

export function routineProfile(profile: Profile): Pick<RoutineSession, 'bodyweightKg' | 'strengthContext'> {
  const strengthContext = profileContext(profile);
  return {
    ...(profile.bodyweightKg ? { bodyweightKg: profile.bodyweightKg } : {}),
    ...(strengthContext ? { strengthContext } : {}),
  };
}

export function checkRoutine(routine: Routine, allowed: ReadonlySet<string>, unplanned = false) {
  if (!routine.id || !routine.name.trim() || routine.name.length > 60 || !routine.lifts.length) {
    throw new Error('Name the routine and add at least one exercise.');
  }
  const ids = new Set<string>();
  for (const { exerciseId, setCount, targets } of routine.lifts) {
    if (!allowed.has(exerciseId) || ids.has(exerciseId) || !Number.isSafeInteger(setCount) || setCount < 1 || (!unplanned && setCount > 30)) {
      throw new Error(unplanned ? 'Use each exercise once and give it at least one set.' : 'Use each exercise once and give it between 1 and 30 sets.');
    }
    ids.add(exerciseId);
    for (const target of targets ?? []) {
      if (!target) continue;
      const { weightKg, pinLevel, minReps, maxReps } = target;
      if ((weightKg !== undefined && (!Number.isFinite(weightKg) || weightKg < 0))
        || (pinLevel !== undefined && !isPinLevel(pinLevel))
        || (minReps !== undefined && (!Number.isSafeInteger(minReps) || minReps < 1))
        || (maxReps !== undefined && (!Number.isSafeInteger(maxReps) || minReps === undefined || maxReps < minReps))) {
        throw new Error('Enter a non-negative load and a valid rep target or range.');
      }
    }
  }
}

export function setTargetLoad(target: SetTarget | undefined | null, pinMode: boolean) {
  return pinMode ? target?.pinLevel : target?.weightKg;
}

export function matchesSetTarget(set: WorkoutSet, target: SetTarget, pinMode = target.pinLevel !== undefined) {
  return sameSetLoad(set, pinMode ? { pinLevel: target.pinLevel } : { weightKg: target.weightKg });
}

export function comparableRoutineSets(lift: RoutineLift, candidates: WorkoutSet[][], pinMode = false) {
  return candidates.find((sets) => sets.length === lift.setCount && sets.every((set, index) => {
    const target = lift.targets?.[index];
    return (set.routineSlot === undefined || set.routineSlot === index)
      && (set.pinLevel !== undefined) === pinMode
      && (setTargetLoad(target, pinMode) === undefined || matchesSetTarget(set, target!, pinMode));
  })) ?? [];
}

export function comparableRoutineHistory(routine: Routine, history: (Workout & { assessment?: { plan: PlannedSet[] } })[], pinIds: readonly string[] = []) {
  return Object.fromEntries(routine.lifts.map((lift) => [
    lift.exerciseId,
    comparableRoutineSets(lift, history.flatMap(({ exercises, assessment }) => {
      const past = exercises.find(({ exerciseId }) => exerciseId === lift.exerciseId);
      if (!past) return [];
      const slots = assessment?.plan.filter(({ exerciseId }) => exerciseId === lift.exerciseId);
      const actual = past.sets.filter(({ isWarmup }) => !isWarmup);
      if (!assessment?.plan.length) return [actual];
      if (slots?.length !== lift.setCount) return [];
      return [actual.filter((set) => slots.some(({ slot }) => set.routineSlot === slot))];
    }), pinIds.includes(lift.exerciseId)),
  ]));
}

function resolveSetTarget(exerciseId: string, target: SetTarget | null | undefined, previous: WorkoutSet | undefined, pinMode: boolean): SetTarget {
  return {
    ...(pinMode ? { pinLevel: target?.pinLevel ?? previous?.pinLevel }
      : { weightKg: target?.weightKg ?? previous?.weightKg ?? (exerciseLoad(exerciseId) === 'reps-only' ? 0 : undefined) }),
    minReps: target?.minReps ?? previous?.reps,
    maxReps: target?.maxReps,
  };
}

export function resolveRoutinePlan(routine: Routine, previous: RoutineSession['previous'], pinIds: readonly string[] = []): PlannedSet[] {
  return routine.lifts.flatMap(({ exerciseId, setCount, targets }) =>
    Array.from({ length: setCount }, (_, slot) => ({
      exerciseId, slot,
      target: resolveSetTarget(exerciseId, targets?.[slot], previous[exerciseId]?.[slot], pinIds.includes(exerciseId)),
    })));
}

export function sessionSetTarget(active: RoutineSession, exerciseId: string, slot: number, pinMode: boolean) {
  const planned = active.plan?.find((entry) => entry.exerciseId === exerciseId && entry.slot === slot);
  if (!planned) return undefined;
  const plannedPin = active.pinLevelExerciseIds?.includes(exerciseId) ?? planned.target.pinLevel !== undefined;
  if (plannedPin === pinMode) return planned.target;
  const lift = active.routine.lifts.find((item) => item.exerciseId === exerciseId);
  return resolveSetTarget(exerciseId, lift?.targets?.[slot], undefined, pinMode);
}

export function sessionPlan(active: RoutineSession | null | undefined, exercises: WorkoutExercise[], pinIds: readonly string[] = []) {
  return active?.plan?.map((entry) => {
    const set = exercises.find(({ exerciseId }) => exerciseId === entry.exerciseId)?.sets.find(({ routineSlot }) => routineSlot === entry.slot);
    const pinMode = set ? set.pinLevel !== undefined : pinIds.includes(entry.exerciseId);
    return { ...entry, target: sessionSetTarget(active, entry.exerciseId, entry.slot, pinMode) ?? entry.target };
  }) ?? [];
}

export function createUnplannedWorkout(draft: WorkoutDraft, now: number) {
  const exercises = draft.exercises.map(({ exerciseId, sets }) => ({
    exerciseId,
    sets: sets.map((set, routineSlot) => ({ ...set, routineSlot })),
  }));
  const active: RoutineSession = {
    routine: {
      id: 'unplanned-workout',
      name: 'Workout',
      lifts: exercises.map(({ exerciseId, sets }) => ({ exerciseId, setCount: sets.length })),
    },
    startedAt: Math.max(0, (draft.runningSinceMs ?? now) - draft.elapsedBeforeMs),
    previous: {},
    unplanned: true,
  };
  return { active, draft: { ...draft, exercises } };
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
  const lifts = active.routine.lifts.map((item) => item === lift ? { exerciseId: to, setCount: item.setCount } : item);
  const completed = completedRoutineSlots(active, from, exercises);
  const plan = active.plan?.map((entry) => entry.exerciseId === from && !completed.has(entry.slot)
    ? { exerciseId: to, slot: entry.slot, target: {} }
    : entry);
  return { ...active, routine: { ...active.routine, lifts }, swappedFrom, plan };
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
