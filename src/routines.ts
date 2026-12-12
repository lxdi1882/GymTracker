import { exerciseLoad } from './exercises.ts';
import { compareWorkoutOrder } from './ranking/ranking.ts';
import { profileContext, type Profile, type StrengthContext } from './training-profile.ts';
import { isPinLevel, sameSetLoad, type Workout, type WorkoutCheckIn, type WorkoutDraft, type WorkoutExercise, type WorkoutSet } from './workout.ts';

export type SetTarget = { weightKg?: number; pinLevel?: number; minReps?: number; maxReps?: number };
export type PlannedSet = { exerciseId: string; slot: number; target: SetTarget };
export type RoutineLift = { exerciseId: string; setCount: number; targets?: (SetTarget | null)[] };
export type Routine = { id: string; name: string; lifts: RoutineLift[] };
export type RoutineSession = {
  routine: Routine;
  startedAt: number;
  previous: Record<string, WorkoutSet[]>;
  recentSets?: Record<string, WorkoutSet[][]>;
  swappedFrom?: Record<string, string[]>;
  unplanned?: boolean;
  lightDay?: boolean;
  hasDeletedSet?: boolean;
  plan?: PlannedSet[];
  pinLevelExerciseIds?: string[];
  bodyweightKg?: number;
  strengthContext?: StrengthContext;
};
export type WorkoutFinishOptions = WorkoutCheckIn & { note?: string; updateRoutine?: boolean };

export function lightenRoutine(routine: Routine): Routine {
  return {
    ...routine,
    lifts: routine.lifts.map((lift) => {
      const setCount = Math.max(1, lift.setCount - 1);
      return { ...lift, setCount, ...(lift.targets ? { targets: lift.targets.slice(0, setCount) } : {}) };
    }),
  };
}

export function routineProfile(profile: Profile): Pick<RoutineSession, 'bodyweightKg' | 'strengthContext'> {
  const strengthContext = profileContext(profile);
  return {
    ...(profile.bodyweightKg ? { bodyweightKg: profile.bodyweightKg } : {}),
    ...(strengthContext ? { strengthContext } : {}),
  };
}

export function checkRoutine(routine: Routine, allowed: ReadonlySet<string>, unplanned = false, allowZeroSets = false) {
  if (!routine.id || !routine.name.trim() || routine.name.length > 60 || !routine.lifts.length) {
    throw new Error('Name the routine and add at least one exercise.');
  }
  const ids = new Set<string>();
  for (const { exerciseId, setCount, targets } of routine.lifts) {
    if (!allowed.has(exerciseId) || ids.has(exerciseId) || !Number.isSafeInteger(setCount)
      || setCount < (allowZeroSets ? 0 : 1) || (!unplanned && setCount > 30)) {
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

function matchesRoutineSet(set: WorkoutSet, target: SetTarget | null | undefined, pinMode: boolean) {
  return (set.pinLevel !== undefined) === pinMode
    && (!target || setTargetLoad(target, pinMode) === undefined || matchesSetTarget(set, target, pinMode));
}

type RoutineSetHistory = Record<string, (WorkoutSet | undefined)[][]>;

export function comparableRoutineHistory(routine: Routine, history: (Workout & { assessment?: { plan: PlannedSet[] } })[], pinIds: readonly string[] = []) {
  const newestFirst = history.filter(({ lightDay }) => !lightDay).sort((left, right) => compareWorkoutOrder(right, left));
  return Object.fromEntries(routine.lifts.map((lift) => {
    const pinMode = pinIds.includes(lift.exerciseId);
    const comparable: RoutineSetHistory[string] = [];
    const samplesPerSlot = Array.from({ length: lift.setCount }, () => 0);
    for (const { exercises, assessment } of newestFirst) {
      const past = exercises.find(({ exerciseId }) => exerciseId === lift.exerciseId);
      if (!past) continue;
      const working = past.sets.filter((set) => !set.isWarmup);
      const plannedSlots = assessment?.plan.filter(({ exerciseId }) => exerciseId === lift.exerciseId);
      // Legacy workouts without slot IDs only have a reliable order when the whole lift matches.
      const canUseOrder = !working.some(({ routineSlot }) => routineSlot !== undefined)
        && !plannedSlots?.length && working.length === lift.setCount
        && working.every((set, slot) => matchesRoutineSet(set, lift.targets?.[slot], pinMode));
      const workout: (WorkoutSet | undefined)[] = [];
      working.forEach((set, position) => {
        const slot = canUseOrder ? position : set.routineSlot;
        if (slot === undefined || slot < 0 || slot >= lift.setCount || workout[slot] || samplesPerSlot[slot] >= 5) return;
        if (plannedSlots?.length && !plannedSlots.some((entry) => entry.slot === slot)) return;
        if (!matchesRoutineSet(set, lift.targets?.[slot], pinMode)) return;
        workout[slot] = set;
        samplesPerSlot[slot]++;
      });
      if (workout.length) comparable.push(workout);
      if (samplesPerSlot.every((count) => count >= 5)) break;
    }
    return [lift.exerciseId, comparable];
  }));
}

function resolveSetTarget(exerciseId: string, target: SetTarget | null | undefined, history: WorkoutSet[], pinMode: boolean): SetTarget {
  const loads = history.map((set) => pinMode ? set.pinLevel! : set.weightKg).sort((left, right) => left - right);
  // Use a logged load even between two values, so the target can use reps from that exact load.
  const load = setTargetLoad(target, pinMode) ?? loads[Math.floor((loads.length - 1) / 2)]
    ?? (!pinMode && exerciseLoad(exerciseId) === 'reps-only' ? 0 : undefined);
  const reps = history.filter((set) => (pinMode ? set.pinLevel : set.weightKg) === load)
    .map((set) => set.reps).sort((left, right) => left - right);
  const lower = reps[Math.floor((reps.length - 1) / 2)];
  const upper = reps[Math.floor(reps.length / 2)];
  return {
    ...(pinMode ? { pinLevel: load } : { weightKg: load }),
    minReps: target?.minReps ?? lower,
    maxReps: target?.minReps !== undefined || lower === upper ? target?.maxReps : upper,
  };
}

export function resolveRoutinePlan(routine: Routine, history: RoutineSetHistory, pinIds: readonly string[] = []): PlannedSet[] {
  return routine.lifts.flatMap(({ exerciseId, setCount, targets }) =>
    Array.from({ length: setCount }, (_, slot) => ({
      exerciseId, slot,
      target: resolveSetTarget(exerciseId, targets?.[slot],
        history[exerciseId]?.flatMap((sets) => sets[slot] ?? []) ?? [], pinIds.includes(exerciseId)),
    })));
}

export function recentWorkingSets(exerciseIds: string[], history: Workout[]): NonNullable<RoutineSession['recentSets']> {
  const newestFirst = history.filter(({ lightDay }) => !lightDay).sort((left, right) => compareWorkoutOrder(right, left));
  return Object.fromEntries(exerciseIds.map((id) => {
    const sessions: WorkoutSet[][] = [];
    let weightSessions = 0;
    let pinSessions = 0;
    for (const { exercises } of newestFirst) {
      const sets = exercises.find(({ exerciseId }) => exerciseId === id)?.sets ?? [];
      const weight = weightSessions < 5 ? sets.filter((set) => !set.isWarmup && set.pinLevel === undefined) : [];
      const pins = pinSessions < 5 ? sets.filter((set) => !set.isWarmup && set.pinLevel !== undefined) : [];
      if (weight.length) weightSessions++;
      if (pins.length) pinSessions++;
      if (weight.length || pins.length) sessions.push([...weight, ...pins]);
      if (weightSessions === 5 && pinSessions === 5) break;
    }
    return [id, sessions];
  }));
}

export function workoutSetSuggestion(active: RoutineSession, exerciseId: string, slot: number, historySlot: number,
  pinMode: boolean, sets: WorkoutSet[]) {
  const prescription = sessionSetTarget(active, exerciseId, slot, pinMode);
  const prescribedLoad = setTargetLoad(prescription, pinMode);
  const compatible = (set: WorkoutSet) => !set.isWarmup && (set.pinLevel !== undefined) === pinMode;
  const matchesLoad = (set: WorkoutSet) => prescribedLoad === undefined || setTargetLoad(set, pinMode) === prescribedLoad;
  const history = (active.recentSets?.[exerciseId] ?? [active.previous[exerciseId] ?? []])
    .map((session) => session.filter(compatible)).filter((session) => session.length);
  const samePosition = history.flatMap((session) => session.slice(historySlot, historySlot + 1)).filter(matchesLoad);
  const latest = sets.filter((set) => compatible(set) && matchesLoad(set)).reduce<WorkoutSet | undefined>((previous, set) =>
    !previous || (set.loggedAtMs ?? 0) >= (previous.loggedAtMs ?? 0) ? set : previous, undefined);
  const otherPositions = history.flatMap((session) => session.filter(matchesLoad).slice(-1));
  const samples = samePosition.length ? samePosition : latest ? [latest] : otherPositions;
  const target = resolveSetTarget(exerciseId, prescription, samples, pinMode);
  const fromToday = !samePosition.length && !!latest
    && (prescription?.minReps === undefined || setTargetLoad(prescription, pinMode) === undefined);
  return { target, fromToday };
}

export function sessionSetTarget(active: RoutineSession, exerciseId: string, slot: number, pinMode: boolean) {
  const planned = active.plan?.find((entry) => entry.exerciseId === exerciseId && entry.slot === slot);
  if (!planned) return undefined;
  const plannedPin = active.pinLevelExerciseIds?.includes(exerciseId) ?? planned.target.pinLevel !== undefined;
  if (plannedPin === pinMode) return planned.target;
  const lift = active.routine.lifts.find((item) => item.exerciseId === exerciseId);
  return resolveSetTarget(exerciseId, lift?.targets?.[slot], [], pinMode);
}

export function sessionPlan(active: RoutineSession | null | undefined, exercises: WorkoutExercise[], pinIds: readonly string[] = []) {
  return active?.plan?.map((entry) => {
    const set = exercises.find(({ exerciseId }) => exerciseId === entry.exerciseId)?.sets.find(
      ({ routineSlot, isWarmup }) => !isWarmup && routineSlot === entry.slot);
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
      if (!set.isWarmup && set.routineSlot !== undefined) slots.set(set.routineSlot, { exerciseId: lift.exerciseId, set, index });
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

export function removeRoutineSlot(active: RoutineSession, exercises: WorkoutExercise[], exerciseId: string, slot: number) {
  const lift = active.routine.lifts.find((item) => item.exerciseId === exerciseId);
  if (!lift || !Number.isSafeInteger(slot) || slot < 0 || slot >= lift.setCount) throw new Error('That set is unavailable.');
  const ids = new Set([exerciseId, ...(active.swappedFrom?.[exerciseId] ?? [])]);
  const lifts = active.routine.lifts.map((item) => item === lift ? {
    ...item,
    setCount: item.setCount - 1,
    targets: item.targets?.filter((_, index) => index !== slot),
  } : item);
  const plan = active.plan?.flatMap((entry) => {
    if (!ids.has(entry.exerciseId) || entry.slot < slot) return [entry];
    return entry.slot === slot ? [] : [{ ...entry, slot: entry.slot - 1 }];
  });
  for (let index = exercises.length - 1; index >= 0; index--) {
    const exercise = exercises[index];
    if (!ids.has(exercise.exerciseId)) continue;
    const sets = exercise.sets.filter((set) => set.isWarmup || set.routineSlot !== slot);
    if (!sets.length) {
      exercises.splice(index, 1);
      continue;
    }
    exercise.sets = sets.map((set) => {
      const position = set.routineSlot;
      if (position === undefined || position < slot) return set;
      return { ...set, routineSlot: position > slot ? position - 1 : Math.max(0, Math.min(slot, lift.setCount - 2)) };
    });
  }
  return { ...active, hasDeletedSet: true, plan, routine: { ...active.routine, lifts } };
}

export function restoreRoutineSet(active: RoutineSession, exercises: WorkoutExercise[], exerciseId: string, index: number, set: WorkoutSet) {
  const owner = active.routine.lifts.find((lift) => lift.exerciseId === exerciseId
    || active.swappedFrom?.[lift.exerciseId]?.includes(exerciseId));
  if (!owner) throw new Error('That exercise is no longer in the workout.');
  if (!set.isWarmup && set.routineSlot !== undefined) {
    checkOpenRoutineSlot(active, owner.exerciseId, exercises, set.routineSlot);
  }
  let exercise = exercises.find((item) => item.exerciseId === exerciseId);
  if (!exercise) {
    exercise = { exerciseId, sets: [] };
    exercises.push(exercise);
  }
  exercise.sets.splice(index, 0, set);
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
      sets: [...sets].sort((left, right) => (left.routineSlot ?? Infinity) - (right.routineSlot ?? Infinity)
        || Number(!!right.isWarmup) - Number(!!left.isWarmup)),
    }));
}
