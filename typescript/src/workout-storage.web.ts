import { highlightSet, trainingDay, type HistoryDay, type HistorySession, type HistoryWorkout, type HomeTrainingHistory } from './history.ts';
import { estimateStrength, liftPlotSlots, liftRangeStart, liftTrendLimit, type LiftMetric, type LiftPerformance, type LiftPerformancePoint, type LiftRange, type LiftRecords, type LiftTrendPoint, weekBoundaries, weeklyProgress, type StrengthChange, type StrengthRecord } from './progression.ts';
import { careerRank, compareWorkoutOrder, correctedLiftIds, createRankReplay, rankedDetail, rankedSummary, rankHistoryFromWorkouts, rankLift, rankWorkout, type RankedDetail } from './ranking.ts';
import { exercises } from './exercises.ts';
import { checkWorkoutExercises, checkWorkoutSet, sameWorkoutExercises, type Workout, type WorkoutCursor, type WorkoutExercise, type WorkoutSet } from './workout.ts';

const key = 'gym-tracker.workout-log';
const pageSize = 30;

type LegacyWorkout = Pick<Workout, 'id' | 'completedAt' | 'exercises'> & Partial<Workout> & { rank?: RankedDetail };
type BrowserLog = { draft: WorkoutExercise[]; workouts: LegacyWorkout[]; startedAt?: number };

function readLog(): BrowserLog {
  const saved = localStorage.getItem(key);
  return saved ? JSON.parse(saved) : { draft: [], workouts: [] };
}

function writeLog(state: BrowserLog) {
  localStorage.setItem(key, JSON.stringify(state));
}

function normalizeWorkout({ rank: _rank, ...item }: LegacyWorkout): Workout {
  return {
    ...item,
    durationSeconds: item.durationSeconds ?? 0,
    programId: item.programId ?? 0,
    trainingDayId: item.trainingDayId ?? 0,
  };
}

function page(items: LegacyWorkout[]) {
  const workouts = items.slice(0, pageSize).map(normalizeWorkout);
  const last = workouts.at(-1);
  const nextCursor = items.length > pageSize && last ? { id: last.id, completedAt: last.completedAt } : null;
  return { workouts, nextCursor };
}

export async function loadWorkoutLog() {
  const { draft, workouts } = readLog();
  return { draft, catalog: exercises, ...page(workouts) };
}

export async function loadWorkoutPage(cursor: WorkoutCursor) {
  const { workouts } = readLog();
  const index = workouts.findIndex((workout) => workout.id === cursor.id);
  return page(index >= 0 ? workouts.slice(index + 1) : workouts.filter((workout) => workout.completedAt < cursor.completedAt));
}

export async function addWorkoutSet(exerciseId: string, set: WorkoutSet) {
  checkWorkoutSet(set);
  if (!exercises.some((exercise) => exercise.id === exerciseId)) throw new Error('Exercise not found.');
  const state = readLog();
  const existing = state.draft.find((item) => item.exerciseId === exerciseId);
  if (existing) existing.sets.push(set);
  else state.draft.push({ exerciseId, sets: [set] });
  state.startedAt ??= Date.now();
  writeLog(state);
  return state.draft;
}

export async function removeWorkoutSet(exerciseId: string, index: number) {
  const state = readLog();
  const existing = state.draft.find((item) => item.exerciseId === exerciseId);
  if (existing && Number.isInteger(index) && index >= 0 && index < existing.sets.length) {
    existing.sets.splice(index, 1);
    state.draft = state.draft.filter((item) => item.sets.length);
    if (!state.draft.length) delete state.startedAt;
    writeLog(state);
  }
  return state.draft;
}

function createFinishedWorkout({ draft, startedAt }: BrowserLog, now: Date): Workout {
  if (!draft.length) throw new Error('There is no workout to finish.');
  return {
    id: crypto.randomUUID(),
    completedAt: now.toISOString(),
    durationSeconds: startedAt === undefined ? 0 : Math.floor(Math.max(0, now.getTime() - startedAt) / 1000),
    programId: 0,
    trainingDayId: 0,
    exercises: draft,
  };

}

export async function finishDraft() {
  const state = readLog();
  const workout = createFinishedWorkout(state, new Date());
  writeLog({ draft: [], workouts: [workout, ...state.workouts] });
  return workout;
}

function savedRankWorkouts(state: BrowserLog, now: Date) {
  const through = now.toISOString();
  return state.workouts.filter((workout) => workout.completedAt <= through).map(normalizeWorkout);
}

function workoutDay(workout: Workout) {
  return trainingDay(new Date(workout.completedAt));
}

export async function loadCareerRank() {
  const now = new Date();
  const workouts = savedRankWorkouts(readLog(), now);
  return careerRank(rankHistoryFromWorkouts(workouts, trainingDay(now), workoutDay), new Set(workouts.map(workoutDay)).size);
}

export async function previewLiftResult(exerciseId: string) {
  const state = readLog();
  const exercise = state.draft.find((item) => item.exerciseId === exerciseId);
  if (!exercise) return null;
  const now = new Date();
  const workouts = savedRankWorkouts(state, now);
  const [history] = rankHistoryFromWorkouts(workouts, trainingDay(now), workoutDay, [exerciseId]);
  return rankLift(exercise, history);
}

export async function finishRankedWorkout() {
  const state = readLog();
  const now = new Date();
  const today = trainingDay(now);
  const workouts = savedRankWorkouts(state, now);
  const history = rankHistoryFromWorkouts(workouts, today, workoutDay, state.draft.map(({ exerciseId }) => exerciseId));
  const days = new Set(workouts.map(workoutDay));
  const newTrainingDay = !days.has(today);
  days.add(today);
  const workout = createFinishedWorkout(state, now);
  const ranked = rankWorkout(workout, history, days.size, newTrainingDay);
  writeLog({ draft: [], workouts: [{ ...workout, rank: rankedDetail(ranked) }, ...state.workouts] });
  return ranked;
}

function refreshRankHistory(state: BrowserLog, changed: LegacyWorkout, lifts: Set<string>, deleted: boolean) {
  const replay = createRankReplay();
  for (const row of [...state.workouts].sort(compareWorkoutOrder)) {
    const affected = compareWorkoutOrder(row, changed) >= 0;
    const rescore = affected && (row.id === changed.id
      || (!!row.rank && row.exercises.some(({ exerciseId }) => lifts.has(exerciseId))));
    const workout = normalizeWorkout(row);
    const result = replay(workout, workoutDay(workout), rescore);
    if (result.ranked) row.rank = result.ranked;
    else if (deleted && affected && row.rank) {
      row.rank = { ...row.rank, training: result.training, newTrainingDay: result.newTrainingDay };
    }
  }
}

export async function updateHistoryWorkout(id: string, replacement: WorkoutExercise[], expected: WorkoutExercise[]) {
  const state = readLog();
  const current = state.workouts.find((workout) => workout.id === id);
  if (!current) throw new Error('This workout is no longer available.');
  if (!sameWorkoutExercises(current.exercises, expected)) {
    throw new Error('This workout changed. Close the editor and reopen it.');
  }
  checkWorkoutExercises(replacement, new Set(exercises.map((exercise) => exercise.id)));
  if (sameWorkoutExercises(current.exercises, replacement)) return;
  const changed = correctedLiftIds(current.exercises, replacement);
  current.exercises = replacement;
  refreshRankHistory(state, current, changed, false);
  writeLog(state);
}

export async function deleteHistoryWorkout(id: string) {
  const state = readLog();
  const current = state.workouts.find((workout) => workout.id === id);
  if (!current) return { changes: 0 };
  state.workouts = state.workouts.filter((workout) => workout.id !== id);
  refreshRankHistory(state, current, correctedLiftIds(current.exercises, []), true);
  writeLog(state);
  return { changes: 1 };
}

export async function loadExerciseBaseline(exerciseId: string) {
  for (const workout of readLog().workouts) {
    const sets = workout.exercises.find((exercise) => exercise.exerciseId === exerciseId)?.sets.filter((set) => !set.isWarmup);
    if (sets?.length) return { completedAt: workout.completedAt, sets };
  }
  return null;
}

export async function loadWeeklyProgress() {
  const { start, prior, through } = weekBoundaries(new Date());
  const changes = new Map<string, StrengthChange>();
  const records: StrengthRecord[] = [];
  const best = new Map<string, number>();

  for (const workout of [...readLog().workouts].reverse()) {
    if (workout.completedAt > through) continue;
    for (const { exerciseId, sets } of workout.exercises) {
      for (const set of sets) {
        if (set.isWarmup) continue;
        const estimate = estimateStrength(set);
        if (workout.completedAt >= prior && estimate !== null) {
          const entry = changes.get(exerciseId) ?? { exerciseId, previous: null, current: null };
          const period = workout.completedAt < start ? 'previous' : 'current';
          entry[period] = Math.max(entry[period] ?? 0, estimate);
          changes.set(exerciseId, entry);
        }
        for (const [kind, value] of [['weight', set.weightKg], ['strength', estimate]] as const) {
          const key = `${exerciseId}:${kind}`;
          const score = Math.round((value ?? 0) * 1e8) / 1e8;
          const previous = best.get(key) ?? 0;
          if (score <= previous) continue;
          best.set(key, score);
          if (previous > 0 && workout.completedAt >= start) records.unshift({ ...set, exerciseId, completedAt: workout.completedAt, day: trainingDay(new Date(workout.completedAt)), kind });
        }
      }
    }
  }
  return weeklyProgress([...changes.values()], records);
}

export async function loadWorkoutContext() {
  return { draft: readLog().draft, catalog: exercises };
}

export async function loadHistoryMonth(month: string): Promise<HistoryDay[]> {
  const days = new Map<string, HistoryDay>();
  for (const workout of readLog().workouts) {
    const day = trainingDay(new Date(workout.completedAt));
    if (!day.startsWith(month + '-')) continue;
    const prior = days.get(day);
    const recordCount = (prior?.recordCount ?? 0) + (workout.rank?.recordCount ?? 0);
    days.set(day, { day, workoutCount: (prior?.workoutCount ?? 0) + 1, ...(recordCount ? { recordCount } : {}) });
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export async function loadHistoryDay(day: string): Promise<HistorySession[]> {
  return readLog().workouts.filter((workout) => trainingDay(new Date(workout.completedAt)) === day).map((workout) => ({
    id: workout.id,
    completedAt: workout.completedAt,
    durationSeconds: workout.durationSeconds ?? 0,
    lifts: workout.exercises.map(({ exerciseId, sets }) => ({ exerciseId, totalSets: sets.length, highlight: highlightSet(sets) })),
    ...(workout.rank ? { rank: rankedSummary(workout.rank) } : {}),
  }));
}

export async function loadHistoryWorkout(id: string): Promise<HistoryWorkout | null> {
  const { workouts } = readLog();
  const saved = workouts.find((workout) => workout.id === id);
  if (!saved) return null;
  const workout = normalizeWorkout(saved);
  if (saved.rank) return { workout, rank: saved.rank, reconstructed: false };

  const prior = workouts.filter(({ completedAt, id }) => (
    completedAt < workout.completedAt || (completedAt === workout.completedAt && id < workout.id)
  )).map(normalizeWorkout);
  const today = workoutDay(workout);
  const days = new Set(prior.map(workoutDay));
  const history = rankHistoryFromWorkouts(prior, today, workoutDay, workout.exercises.map(({ exerciseId }) => exerciseId));
  const newTrainingDay = !days.has(today);
  days.add(today);
  const ranked = rankWorkout(workout, history, days.size, newTrainingDay);
  return { workout, rank: rankedDetail(ranked), reconstructed: true };
}

export async function loadHomeTrainingHistory(): Promise<HomeTrainingHistory> {
  const { start, through } = weekBoundaries(new Date());
  const weekStart = trainingDay(new Date(start));
  const workouts = readLog().workouts.filter((workout) => workout.completedAt <= through);
  const dates = workouts
    .filter(({ completedAt }) => completedAt >= start)
    .map(({ completedAt }) => trainingDay(new Date(completedAt)));
  const last = workouts[0];
  return {
    weekStart,
    trainingDays: [...new Set(dates)].sort(),
    latest: last ? {
      day: trainingDay(new Date(last.completedAt)),
      totalSets: last.exercises.reduce((total, { sets }) => total + sets.length, 0),
      exerciseId: last.exercises[0]?.exerciseId ?? null,
    } : null,
  };
}

export async function loadLiftTrend(exerciseId: string): Promise<LiftTrendPoint[]> {
  const through = new Date().toISOString();
  const points: LiftTrendPoint[] = [];
  for (const workout of readLog().workouts) {
    if (workout.completedAt > through) continue;
    const sets = workout.exercises.find((item) => item.exerciseId === exerciseId)?.sets ?? [];
    let best: { weightKg: number; reps: number; estimate: number } | null = null;
    for (const { weightKg, reps, isWarmup } of sets) {
      const estimate = estimateStrength({ weightKg, reps, isWarmup });
      if (estimate !== null && (!best || estimate > best.estimate)) best = { weightKg, reps, estimate };
    }
    if (best) points.push({
      ...best, id: workout.id, completedAt: workout.completedAt, day: trainingDay(new Date(workout.completedAt)),
    });
    if (points.length === liftTrendLimit) break;
  }
  return points.reverse();
}

function liftWorkouts(exerciseId: string, now: Date, start: string | null = null) {
  const through = now.toISOString();
  return readLog().workouts.filter(({ completedAt }) => completedAt <= through && (!start || completedAt >= start))
    .map((workout) => ({
      workout,
      sets: workout.exercises.find((exercise) => exercise.exerciseId === exerciseId)?.sets
        .filter(({ isWarmup, weightKg }) => !isWarmup && weightKg > 0) ?? [],
    }));
}

export async function loadLiftPerformance(exerciseId: string, metric: LiftMetric, range: LiftRange, focusId?: string): Promise<LiftPerformance> {
  const now = new Date();
  const points: LiftPerformancePoint[] = [];
  for (const { workout, sets } of liftWorkouts(exerciseId, now, liftRangeStart(now, range)).reverse()) {
    let best: LiftPerformancePoint | undefined;
    for (const set of sets) {
      const value = metric === 'strength' ? estimateStrength(set) : set.weightKg;
      if (value !== null && (!best || value > best.value)) {
        best = {
          id: workout.id, completedAt: workout.completedAt, day: trainingDay(new Date(workout.completedAt)),
          weightKg: set.weightKg, reps: set.reps, value,
        };
      }
    }
    if (best) points.push(best);
  }
  const sessionCount = points.length;
  return {
    sessionCount,
    points: sessionCount <= liftPlotSlots + 1 ? points : points.filter((point, index) => {
      const slot = (position: number) => Math.floor(position * (liftPlotSlots - 1) / (sessionCount - 1));
      return point.id === focusId || index === 0 || index >= sessionCount - 2 || slot(index) > slot(index - 1);
    }),
  };
}

export async function loadLiftRecords(exerciseId: string): Promise<LiftRecords> {
  const records: LiftRecords = { bestEstimate: null, heaviestWeight: null };
  for (const { sets } of liftWorkouts(exerciseId, new Date())) {
    for (const set of sets) {
      const estimate = estimateStrength(set);
      if (estimate !== null && estimate > (records.bestEstimate ?? 0)) records.bestEstimate = estimate;
      if (set.weightKg > (records.heaviestWeight ?? 0)) records.heaviestWeight = set.weightKg;
    }
  }
  return records;
}

export async function loadWorkoutForEdit(id: string) {
  const workout = readLog().workouts.find((item) => item.id === id);
  return workout ? normalizeWorkout(workout) : null;
}
