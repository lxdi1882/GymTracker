import { formatWeight, parseWeightInput, type WeightUnit } from './weight-units.ts';
import { exerciseLoad } from './exercises.ts';
import type { Split } from './training-plan.ts';

export type WorkoutSet = {
  reps: number;
  weightKg: number;
  pinLevel?: number;
  isWarmup?: boolean;
  loggedAtMs?: number;
  bodyweightKg?: number;
  routineSlot?: number;
};

export type WorkoutExercise = {
  exerciseId: string;
  sets: WorkoutSet[];
};

export type WorkoutLogGuard = { session: number; lastSetAt: number | null; setCount: number };

export function checkWorkoutLogGuard(guard: WorkoutLogGuard, session: number | undefined, exercises: WorkoutExercise[]) {
  const setCount = exercises.reduce((count, exercise) => count + exercise.sets.length, 0);
  if (guard.session !== session || guard.setCount !== setCount ||
      guard.lastSetAt !== (lastTimedSet(exercises)?.set.loggedAtMs ?? null)) {
    throw new Error('The workout changed. Open the updated set.');
  }
}

export type WorkoutRating = 1 | 2 | 3 | 4 | 5;
export type WorkoutCheckIn = { sleepRating?: WorkoutRating; energyRating?: WorkoutRating };

export function workoutCheckIn(value: { sleepRating?: unknown; energyRating?: unknown }): WorkoutCheckIn {
  const valid = (rating: unknown): rating is WorkoutRating =>
    typeof rating === 'number' && Number.isInteger(rating) && rating >= 1 && rating <= 5;
  const { sleepRating, energyRating } = value;
  return {
    ...(valid(sleepRating) ? { sleepRating } : {}),
    ...(valid(energyRating) ? { energyRating } : {}),
  };
}

export type Workout = WorkoutCheckIn & {
  id: string;
  completedAt: string;
  localTrainingDay?: string;
  durationSeconds: number;
  split?: Split;
  routineName?: string;
  note?: string;
  lightDay?: boolean;
  programId: number;
  trainingDayId: number;
  exercises: WorkoutExercise[];
};

export type WorkoutCheckInSummary = Pick<Workout, 'id' | 'completedAt' | 'localTrainingDay' | 'routineName' | 'lightDay' | keyof WorkoutCheckIn>;
export type WorkoutCursor = Pick<Workout, 'id' | 'completedAt'>;
export type WorkoutPage = { workouts: Workout[]; nextCursor: WorkoutCursor | null };

export type WorkoutDraft = {
  exercises: WorkoutExercise[];
  elapsedBeforeMs: number;
  runningSinceMs: number | null;
};

export function bodyweightVolumeLoad(exerciseId: string, { bodyweightKg, weightKg }: Pick<WorkoutSet, 'bodyweightKg' | 'weightKg'>) {
  const load = exerciseLoad(exerciseId);
  if (bodyweightKg === undefined) return undefined;
  if (load === 'reps-only') return bodyweightKg;
  if (load === 'bodyweight-plus-added') return bodyweightKg + weightKg;
}

export function isPinLevel(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

export function sameSetLoad(left: Pick<WorkoutSet, 'weightKg' | 'pinLevel'>,
  right: { weightKg?: number; pinLevel?: number }) {
  return left.pinLevel === right.pinLevel && (left.pinLevel !== undefined || left.weightKg === right.weightKg);
}

export const recapPinKgPerLevel = 5;

export function formatSetLoad(set: Pick<WorkoutSet, 'weightKg' | 'pinLevel'>, unit: WeightUnit) {
  return set.pinLevel === undefined ? formatWeight(set.weightKg, unit) : `Pin ${set.pinLevel}`;
}

export function setVolume(exerciseId: string, set: WorkoutSet, pinKgPerLevel = 0) {
  if (set.pinLevel !== undefined) return set.pinLevel * pinKgPerLevel * set.reps;
  return (bodyweightVolumeLoad(exerciseId, set) ?? set.weightKg) * set.reps;
}

export function workingSetVolume(exerciseId: string, set: WorkoutSet, pinKgPerLevel = 0) {
  return set.isWarmup ? 0 : setVolume(exerciseId, set, pinKgPerLevel);
}

export function totalVolume(exercises: WorkoutExercise[], pinKgPerLevel = 0) {
  return exercises.reduce((total, { exerciseId, sets }) =>
    total + sets.reduce((volume, set) => volume + setVolume(exerciseId, set, pinKgPerLevel), 0), 0);
}

export function sessionVolume(exercises: WorkoutExercise[]) {
  return {
    kg: totalVolume(exercises, recapPinKgPerLevel),
    label: exercises.some(({ sets }) => sets.some((set) => set.pinLevel !== undefined))
      ? 'Estimated total volume' : 'Total volume',
  };
}

export function workingVolume(exercises: WorkoutExercise[], pinKgPerLevel = 0) {
  let volume = 0;
  for (const { exerciseId, sets } of exercises) {
    for (const set of sets) volume += workingSetVolume(exerciseId, set, pinKgPerLevel);
  }
  return volume;
}

export function emptyWorkoutDraft(): WorkoutDraft {
  return { exercises: [], elapsedBeforeMs: 0, runningSinceMs: null };
}

export function lastTimedSet(exercises: WorkoutExercise[]) {
  let latest: { exerciseId: string; set: WorkoutSet & { loggedAtMs: number } } | undefined;
  for (const { exerciseId, sets } of exercises) {
    for (const set of sets) {
      if (set.loggedAtMs !== undefined && (!latest || set.loggedAtMs >= latest.set.loggedAtMs)) {
        latest = { exerciseId, set: { ...set, loggedAtMs: set.loggedAtMs } };
      }
    }
  }
  return latest;
}

// Sort a display copy. Routine slots and the editor's optimistic save check depend on stored order.
export function inCompletionOrder(exercises: readonly WorkoutExercise[]) {
  const lastLog = (lift: WorkoutExercise) => lift.sets.reduce(
    (latest, set) => Math.max(latest, set.loggedAtMs ?? -1), -1);
  const times = new Map(exercises.map(lift => [lift, lastLog(lift)]));
  return [...exercises].sort((a, b) => {
    const left = times.get(a)!;
    const right = times.get(b)!;
    return (left < 0 ? Infinity : left) - (right < 0 ? Infinity : right);
  });
}

export function loggedSetGaps(exercises: WorkoutExercise[]) {
  const timed = exercises.flatMap(({ sets }) => sets.flatMap((set) =>
    set.loggedAtMs === undefined ? [] : [{ set, at: set.loggedAtMs }]));
  timed.sort((a, b) => a.at - b.at);
  const gaps = new Map<WorkoutSet, number>();
  for (let index = 1; index < timed.length; index++) {
    gaps.set(timed[index].set, timed[index].at - timed[index - 1].at);
  }
  return gaps;
}

export function formatElapsed(milliseconds: number) {
  const seconds = Math.floor(Math.max(0, milliseconds) / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const tail = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${tail}` : `${minutes}:${tail}`;
}

export function formatSessionMinutes(milliseconds: number) {
  const minutes = Math.floor(Math.max(0, milliseconds) / 60_000);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function elapsedWorkoutMs(draft: WorkoutDraft, now = Date.now()) {
  return draft.elapsedBeforeMs + (draft.runningSinceMs === null ? 0 : Math.max(0, now - draft.runningSinceMs));
}

export function checkWorkoutSet({ reps, weightKg, pinLevel, loggedAtMs, bodyweightKg, routineSlot }: WorkoutSet) {
  if (!Number.isSafeInteger(reps) || reps < 1 || !Number.isFinite(weightKg) || weightKg < 0) {
    throw new RangeError('Enter at least one rep and a finite, non-negative weight.');
  }
  if (pinLevel !== undefined && (!isPinLevel(pinLevel) || weightKg !== 0)) {
    throw new RangeError('Enter a pin level of 1 or higher.');
  }
  if (routineSlot !== undefined && (!Number.isSafeInteger(routineSlot) || routineSlot < 0)) {
    throw new RangeError('The set slot is invalid.');
  }
  if (bodyweightKg !== undefined && (!Number.isFinite(bodyweightKg) || bodyweightKg <= 0)) {
    throw new RangeError('Enter a positive bodyweight.');
  }
  if (loggedAtMs !== undefined && (!Number.isSafeInteger(loggedAtMs) || loggedAtMs < 0)) {
    throw new RangeError('The set timestamp is invalid.');
  }
}

export function checkWorkoutExercises(exercises: WorkoutExercise[], allowedIds: ReadonlySet<string>) {
  if (!exercises.length) throw new Error('Keep at least one set, or delete the workout.');
  const ids = new Set<string>();
  for (const { exerciseId, sets } of exercises) {
    if (!allowedIds.has(exerciseId)) throw new Error('An exercise is no longer available.');
    if (ids.has(exerciseId)) throw new Error('Use each exercise once per workout.');
    ids.add(exerciseId);
    if (!sets.length) throw new Error('Each exercise needs at least one set.');
    sets.forEach(checkWorkoutSet);
  }
}

export function parseSetInput(weight: string, reps: string, isWarmup: boolean, bodyweight = '',
  unit: WeightUnit = 'kg', original?: Partial<Pick<WorkoutSet, 'weightKg' | 'bodyweightKg'>>, pinMode = false): WorkoutSet {
  weight = weight.trim();
  reps = reps.trim();
  if (pinMode && (!/^\d+$/.test(weight) || !isPinLevel(Number(weight)))) {
    throw new RangeError('Enter a pin level of 1 or higher.');
  }
  if (!/^\d+(?:[.,]\d+)?$/.test(weight) || !/^\d+$/.test(reps)) {
    throw new RangeError('Enter at least one rep and a finite, non-negative weight.');
  }
  bodyweight = bodyweight.trim();
  if (bodyweight && !/^\d+(?:[.,]\d+)?$/.test(bodyweight)) throw new RangeError('Enter a positive bodyweight.');
  const set: WorkoutSet = { reps: Number(reps), ...(pinMode ? { weightKg: 0, pinLevel: Number(weight) } : { weightKg: parseWeightInput(weight, unit, original?.weightKg) }), ...(isWarmup ? { isWarmup: true } : {}) };
  if (bodyweight) set.bodyweightKg = parseWeightInput(bodyweight, unit, original?.bodyweightKg);
  checkWorkoutSet(set);
  return set;
}

export function sameWorkoutSets(left: WorkoutSet[], right: WorkoutSet[]) {
  return left.length === right.length && left.every((set, index) => {
    const other = right[index];
    return set.reps === other.reps && sameSetLoad(set, other) && set.bodyweightKg === other.bodyweightKg && set.routineSlot === other.routineSlot && !!set.isWarmup === !!other.isWarmup;
  });
}

export function sameWorkoutExercises(left: WorkoutExercise[], right: WorkoutExercise[]) {
  return left.length === right.length && left.every((lift, index) => (
    lift.exerciseId === right[index].exerciseId && sameWorkoutSets(lift.sets, right[index].sets)
  ));
}
