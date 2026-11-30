import { parseWeightInput, type WeightUnit } from './weight-units.ts';
import { exerciseLoad } from './exercises.ts';
import type { Split } from './training-plan.ts';

export type WorkoutSet = {
  reps: number;
  weightKg: number;
  isWarmup?: boolean;
  loggedAtMs?: number;
  bodyweightKg?: number;
  routineSlot?: number;
};

export type WorkoutExercise = {
  exerciseId: string;
  sets: WorkoutSet[];
};

export type Workout = {
  id: string;
  completedAt: string;
  localTrainingDay?: string;
  durationSeconds: number;
  split?: Split;
  routineName?: string;
  note?: string;
  programId: number;
  trainingDayId: number;
  exercises: WorkoutExercise[];
};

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

export function workingSetVolume(exerciseId: string, set: WorkoutSet) {
  return set.isWarmup ? 0 : (bodyweightVolumeLoad(exerciseId, set) ?? set.weightKg) * set.reps;
}

export function workingVolume(exercises: WorkoutExercise[]) {
  let volume = 0;
  for (const { exerciseId, sets } of exercises) {
    for (const set of sets) volume += workingSetVolume(exerciseId, set);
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

export function checkWorkoutSet({ reps, weightKg, loggedAtMs, bodyweightKg, routineSlot }: WorkoutSet) {
  if (!Number.isSafeInteger(reps) || reps < 1 || !Number.isFinite(weightKg) || weightKg < 0) {
    throw new RangeError('Enter at least one rep and a finite, non-negative weight.');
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
  unit: WeightUnit = 'kg', original?: Partial<Pick<WorkoutSet, 'weightKg' | 'bodyweightKg'>>): WorkoutSet {
  weight = weight.trim();
  reps = reps.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(weight) || !/^\d+$/.test(reps)) {
    throw new RangeError('Enter at least one rep and a finite, non-negative weight.');
  }
  bodyweight = bodyweight.trim();
  if (bodyweight && !/^\d+(?:[.,]\d+)?$/.test(bodyweight)) throw new RangeError('Enter a positive bodyweight.');
  const set: WorkoutSet = { reps: Number(reps), weightKg: parseWeightInput(weight, unit, original?.weightKg), ...(isWarmup ? { isWarmup: true } : {}) };
  if (bodyweight) set.bodyweightKg = parseWeightInput(bodyweight, unit, original?.bodyweightKg);
  checkWorkoutSet(set);
  return set;
}

export function sameWorkoutSets(left: WorkoutSet[], right: WorkoutSet[]) {
  return left.length === right.length && left.every((set, index) => {
    const other = right[index];
    return set.reps === other.reps && set.weightKg === other.weightKg && set.bodyweightKg === other.bodyweightKg && set.routineSlot === other.routineSlot && !!set.isWarmup === !!other.isWarmup;
  });
}

export function sameWorkoutExercises(left: WorkoutExercise[], right: WorkoutExercise[]) {
  return left.length === right.length && left.every((lift, index) => (
    lift.exerciseId === right[index].exerciseId && sameWorkoutSets(lift.sets, right[index].sets)
  ));
}
