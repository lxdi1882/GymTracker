export type WorkoutSet = {
  reps: number;
  weightKg: number;
  isWarmup?: boolean;
};

export type WorkoutExercise = {
  exerciseId: string;
  sets: WorkoutSet[];
};

export type Workout = {
  id: string;
  completedAt: string;
  durationSeconds: number;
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

export function elapsedWorkoutMs(draft: WorkoutDraft, now = Date.now()) {
  return draft.elapsedBeforeMs + (draft.runningSinceMs === null ? 0 : Math.max(0, now - draft.runningSinceMs));
}

export function checkWorkoutSet({ reps, weightKg }: WorkoutSet) {
  if (!Number.isSafeInteger(reps) || reps < 1 || !Number.isFinite(weightKg) || weightKg < 0) {
    throw new RangeError('Enter at least one rep and a finite, non-negative weight.');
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

export function parseSetInput(weight: string, reps: string, isWarmup: boolean): WorkoutSet {
  weight = weight.trim();
  reps = reps.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(weight) || !/^\d+$/.test(reps)) {
    throw new RangeError('Enter at least one rep and a finite, non-negative weight.');
  }
  const set = { reps: Number(reps), weightKg: Number(weight.replace(',', '.')), ...(isWarmup ? { isWarmup: true } : {}) };
  checkWorkoutSet(set);
  return set;
}

export function sameWorkoutSets(left: WorkoutSet[], right: WorkoutSet[]) {
  return left.length === right.length && left.every((set, index) => {
    const other = right[index];
    return set.reps === other.reps && set.weightKg === other.weightKg && !!set.isWarmup === !!other.isWarmup;
  });
}

export function sameWorkoutExercises(left: WorkoutExercise[], right: WorkoutExercise[]) {
  return left.length === right.length && left.every((lift, index) => (
    lift.exerciseId === right[index].exerciseId && sameWorkoutSets(lift.sets, right[index].sets)
  ));
}
