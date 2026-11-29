import { checkOpenRoutineSlot, checkRoutine, completedRoutineExercises, swapRoutineExercise, upsertRoutine, type Routine, type RoutineSession, type WorkoutFinishOptions } from './routines.ts';
import { muscleStrengthProgress, workoutMuscleProgress, workoutStrengthRows } from './strength-rank.ts';
import { highlightSet, trainingDay, type HistoryDay, type HistorySession, type HistoryWorkout, type HomeTrainingHistory } from './history.ts';
import { estimateStrength, liftPlotSlots, liftRangeStart, liftTrendLimit, type LiftMetric, type LiftPerformance, type LiftPerformancePoint, type LiftRange, type LiftRecords, type LiftTrendPoint, weekBoundaries, weeklyProgress, type StrengthChange, type StrengthRecord } from './progression.ts';
import { careerRank, compareWorkoutOrder, correctedLiftIds, createRankReplay, rankedDetail, rankedSummary, rankHistoryFromWorkouts, rankLift, rankWorkout, trainingLevel, type RankedDetail } from './ranking.ts';
import { calculateCoverage, checkFrequency, defaultFocus, isSplit, type Goals, type Muscle, type PlanContext, type Split, type TrainingFocus } from './training-plan.ts';
import { exercises } from './exercises.ts';
import { checkWorkoutExercises, checkWorkoutSet, sameWorkoutExercises, type Workout, type WorkoutCursor, type WorkoutDraft, type WorkoutExercise, type WorkoutSet } from './workout.ts';

const key = 'gym-tracker.workout-log';
const pageSize = 30;

type LegacyWorkout = Pick<Workout, 'id' | 'completedAt' | 'exercises'> & Partial<Workout> & { rank?: RankedDetail; routineId?: string };
type BrowserLog = { draft: WorkoutExercise[]; workouts: LegacyWorkout[]; startedAt?: number; focus?: TrainingFocus; goals?: Goals; routines?: Routine[]; activeRoutine?: RoutineSession };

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

function draftState(state: BrowserLog): WorkoutDraft {
  return { exercises: state.draft, elapsedBeforeMs: 0, runningSinceMs: state.draft.length ? state.startedAt ?? null : null };
}

function appendSet(exerciseId: string, set: WorkoutSet, captureTime: boolean) {
  checkWorkoutSet(set);
  if (!exercises.some((exercise) => exercise.id === exerciseId)) throw new Error('Exercise not found.');
  const state = readLog();
  const now = Date.now();
  const record = captureTime ? { ...set, loggedAtMs: now } : set;
  const existing = state.draft.find((item) => item.exerciseId === exerciseId);
  if (set.routineSlot !== undefined) {
    checkOpenRoutineSlot(state.activeRoutine ?? null, exerciseId, state.draft, set.routineSlot);
  }
  if (existing) existing.sets.push(record);
  else state.draft.push({ exerciseId, sets: [record] });
  state.startedAt ??= state.activeRoutine?.startedAt ?? now;
  writeLog(state);
  return draftState(state);
}

export async function addWorkoutSet(exerciseId: string, set: WorkoutSet) {
  return appendSet(exerciseId, set, false).exercises;
}

export async function logTimedSet(exerciseId: string, set: WorkoutSet) {
  return appendSet(exerciseId, set, true);
}

export async function removeWorkoutSet(exerciseId: string, index: number) {
  return (await removeDraftSet(exerciseId, index)).exercises;
}

export async function removeDraftSet(exerciseId: string, index: number) {
  const state = readLog();
  const existing = state.draft.find((item) => item.exerciseId === exerciseId);
  if (existing && Number.isInteger(index) && index >= 0 && index < existing.sets.length) {
    existing.sets.splice(index, 1);
    state.draft = state.draft.filter((item) => item.sets.length);
    if (!state.draft.length) delete state.startedAt;
    writeLog(state);
  }
  return draftState(state);
}

function createFinishedWorkout({ draft, startedAt, focus, activeRoutine }: BrowserLog, now: Date, note?: string): LegacyWorkout {
  if (!draft.length) throw new Error('There is no workout to finish.');
  return {
    id: crypto.randomUUID(),
    completedAt: now.toISOString(),
    durationSeconds: startedAt === undefined ? 0 : Math.floor(Math.max(0, now.getTime() - startedAt) / 1000),
    programId: 0,
    trainingDayId: 0,
    exercises: activeRoutine ? completedRoutineExercises(activeRoutine, draft) : draft,
    ...(activeRoutine ? { routineName: activeRoutine.routine.name, routineId: activeRoutine.routine.id } : {}),
    ...(note?.trim() ? { note: note.trim().slice(0, 1000) } : {}),
    ...(focus?.split ? { split: focus.split } : {}),
  };

}

export async function finishDraft() {
  const state = readLog();
  const workout = createFinishedWorkout(state, new Date());
  writeLog({ goals: state.goals, routines: state.routines, draft: [], workouts: [workout, ...state.workouts] });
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

export async function finishRankedWorkout(options: WorkoutFinishOptions = {}) {
  const state = readLog();
  const now = new Date();
  const today = trainingDay(now);
  const workouts = savedRankWorkouts(state, now);
  const history = rankHistoryFromWorkouts(workouts, today, workoutDay);
  const days = new Set(workouts.map(workoutDay));
  const newTrainingDay = !days.has(today);
  const careerPpBefore = careerRank(history, days.size).pp;
  days.add(today);
  const saved = createFinishedWorkout(state, now, options.note);
  const workout = normalizeWorkout(saved);
  const ranked = rankWorkout(workout, history, days.size, newTrainingDay);
  const routines = options.updateRoutine && state.activeRoutine
    ? upsertRoutine(state.routines ?? [], state.activeRoutine.routine) : state.routines;
  writeLog({ goals: state.goals, routines, draft: [], workouts: [{ ...saved, rank: rankedDetail(ranked) }, ...state.workouts] });
  return {
    ...ranked, careerPpBefore,
    muscleProgress: workoutMuscleProgress(workoutStrengthHistory(workouts), workoutStrengthRows(today, workout.exercises)),
  };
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
  const state = readLog();
  return { draft: state.draft, draftState: draftState(state), catalog: exercises, routines: state.routines ?? [], activeRoutine: state.activeRoutine ?? null };
}

export async function loadHistoryMonth(month: string): Promise<HistoryDay[]> {
  const days = new Map<string, HistoryDay>();
  for (const workout of readLog().workouts) {
    const day = trainingDay(new Date(workout.completedAt));
    if (!day.startsWith(month + '-')) continue;
    const prior = days.get(day);
    const recordCount = (prior?.recordCount ?? 0) + (workout.rank?.recordCount ?? 0);
    const routineName = prior?.routineName && workout.routineName
      ? (prior.routineName < workout.routineName ? prior.routineName : workout.routineName)
      : prior?.routineName ?? workout.routineName;
    days.set(day, { day, workoutCount: (prior?.workoutCount ?? 0) + 1,
      ...(recordCount ? { recordCount } : {}), ...(routineName ? { routineName } : {}) });
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export async function loadWorkingSetCounts(start: string, end: string) {
  const counts = new Map<string, number>();
  for (const workout of readLog().workouts) {
    const day = trainingDay(new Date(workout.completedAt));
    if (day < start || day > end) continue;
    for (const { exerciseId, sets } of workout.exercises) {
      const working = sets.filter((set) => !set.isWarmup).length;
      if (working) counts.set(exerciseId, (counts.get(exerciseId) ?? 0) + working);
    }
  }
  return [...counts].map(([exerciseId, workingSets]) => ({ exerciseId, workingSets }));
}

export async function loadHistoryDay(day: string): Promise<HistorySession[]> {
  return readLog().workouts.filter((workout) => trainingDay(new Date(workout.completedAt)) === day).map((workout) => ({
    id: workout.id,
    completedAt: workout.completedAt,
    durationSeconds: workout.durationSeconds ?? 0,
    ...(workout.routineName ? { routineName: workout.routineName } : {}),
    lifts: workout.exercises.map(({ exerciseId, sets }) => ({ exerciseId, totalSets: sets.length, workingSets: sets.filter((set) => !set.isWarmup).length, highlight: highlightSet(sets) })),
    ...(workout.rank ? { rank: rankedSummary(workout.rank) } : {}),
    ...(workout.split ? { split: workout.split } : {}),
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

export async function loadTrainingPlan(): Promise<PlanContext> {
  const state = readLog();
  const now = new Date();
  const workouts = savedRankWorkouts(state, now).sort((a, b) => compareWorkoutOrder(b, a));
  const start = trainingDay(new Date(weekBoundaries(now).start));
  const catalog = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const bySplit: PlanContext['bySplit'] = {};
  const recent = new Set<string>();
  const trained: { day: string; muscleGroup: string; subTarget: string }[] = [];
  for (const [index, workout] of workouts.entries()) {
    const day = workoutDay(workout);
    const workingLifts = workout.exercises.filter(({ sets }) => sets.some((set) => !set.isWarmup));
    if (workout.split && !bySplit[workout.split]) bySplit[workout.split] = workingLifts.map(({ exerciseId }) => exerciseId);
    for (const { exerciseId } of workingLifts) {
      if (index < 24) recent.add(exerciseId);
      const exercise = catalog.get(exerciseId);
      if (day >= start && day <= trainingDay(now) && exercise) trained.push({ day, ...exercise });
    }
  }
  const goals = state.goals ?? {};
  return { focus: state.focus ?? defaultFocus, goals, coverage: calculateCoverage(trained, goals), recent: [...recent], bySplit };
}

export async function saveTrainingFocus(focus: TrainingFocus) {
  if (focus.split !== null && !isSplit(focus.split)) throw new Error('Unknown workout split.');
  writeLog({ ...readLog(), focus });
}

export async function saveMuscleGoal(muscle: Muscle, target: number) {
  checkFrequency(muscle, target);
  const state = readLog();
  writeLog({ ...state, goals: { ...state.goals, [muscle]: target } });
}

export async function saveHistorySplit(id: string, split: Split | null) {
  if (split !== null && !isSplit(split)) throw new Error('Unknown workout split.');
  const state = readLog();
  const workout = state.workouts.find((item) => item.id === id);
  if (!workout) throw new Error('This workout is no longer available.');
  if (split) workout.split = split;
  else delete workout.split;
  writeLog(state);
}

function workoutStrengthHistory(workouts: Workout[]) {
  return workouts.flatMap((workout) => workoutStrengthRows(workoutDay(workout), workout.exercises));
}

export async function loadStrengthProgress() {
  return muscleStrengthProgress(workoutStrengthHistory(savedRankWorkouts(readLog(), new Date())));
}

export async function loadMuscleCareer() {
  const workouts = savedRankWorkouts(readLog(), new Date());
  const { pp, rank } = muscleStrengthProgress(workoutStrengthHistory(workouts));
  return { pp, rank, training: trainingLevel(new Set(workouts.map(workoutDay)).size) };
}

const routineExerciseIds = new Set(exercises.map(({ id }) => id));

function routinePrevious(state: BrowserLog, routine: Routine, ids: string[]) {
  const workouts = state.workouts
    .filter(({ completedAt }) => completedAt <= new Date().toISOString())
    .sort((a, b) => Number(b.routineId === routine.id) - Number(a.routineId === routine.id)
      || compareWorkoutOrder(normalizeWorkout(b), normalizeWorkout(a)));
  const previous: RoutineSession['previous'] = {};
  for (const id of ids) {
    const lift = workouts.map((workout) => workout.exercises.find(({ exerciseId }) => exerciseId === id))
      .find((exercise) => exercise?.sets.some((set) => !set.isWarmup));
    previous[id] = lift?.sets.filter((set) => !set.isWarmup) ?? [];
  }
  return previous;
}

export async function saveRoutine(routine: Routine) {
  checkRoutine(routine, routineExerciseIds);
  const state = readLog();
  state.routines = upsertRoutine(state.routines ?? [], routine);
  writeLog(state);
  return state.routines;
}

export async function startRoutine(routine: Routine) {
  checkRoutine(routine, routineExerciseIds);
  const state = readLog();
  if (state.draft.length || state.activeRoutine) throw new Error('Resume the current workout first.');
  const previous = routinePrevious(state, routine, routine.lifts.map(({ exerciseId }) => exerciseId));
  delete state.focus;
  state.activeRoutine = { routine, startedAt: Date.now(), previous };
  writeLog(state);
  return state.activeRoutine;
}

export async function updateActiveRoutine(routine: Routine) {
  checkRoutine(routine, routineExerciseIds);
  const state = readLog();
  const active = state.activeRoutine;
  if (!active || active.routine.id !== routine.id) throw new Error('The routine changed.');
  const added = routine.lifts.map(({ exerciseId }) => exerciseId).filter((id) => !Object.hasOwn(active.previous, id));
  state.activeRoutine = { ...active, routine, previous: { ...active.previous, ...routinePrevious(state, routine, added) } };
  writeLog(state);
  return state.activeRoutine;
}

export async function swapActiveRoutineExercise(from: string, to: string) {
  const state = readLog();
  const next = swapRoutineExercise(state.activeRoutine ?? null, state.draft, from, to);
  checkRoutine(next.routine, routineExerciseIds);
  if (!Object.hasOwn(next.previous, to)) {
    next.previous = { ...next.previous, ...routinePrevious(state, next.routine, [to]) };
  }
  state.activeRoutine = next;
  writeLog(state);
  return next;
}

export async function discardRoutine() {
  const state = readLog();
  writeLog({ workouts: state.workouts, draft: [], goals: state.goals, routines: state.routines });
}

export async function loadHistoryWorkoutPp(id: string) {
  const { workouts } = readLog();
  const saved = workouts.find((item) => item.id === id);
  if (!saved) return null;
  const workout = normalizeWorkout(saved);
  const current = workoutStrengthRows(workoutDay(workout), workout.exercises);
  if (!current.length) return { pp: 0, gains: [] };
  const prior = workouts.map(normalizeWorkout).filter((item) => compareWorkoutOrder(item, workout) < 0);
  const { gains } = workoutMuscleProgress(workoutStrengthHistory(prior), current);
  return { pp: gains.reduce((total, gain) => total + gain.pp, 0), gains };
}
