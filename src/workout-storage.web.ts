import { exerciseRecords } from './exercise-records.ts';
import { validateWeek, weekSchedule, type WeeklyRoutine } from './weekly-routine.ts';
import { withPendingSetInput, type PendingSetInput, type WorkoutResume } from './workout-resume.ts';
import { normalizePreferences, type AppPreferences } from './app-preferences.ts';
import { lightenRoutine, checkOpenRoutineSlot, checkRoutine, comparableRoutineHistory, recentWorkingSets, removeRoutineSlot, restoreRoutineSet, resolveRoutinePlan, sessionPlan, routineProfile, completedRoutineExercises, createUnplannedWorkout, swapRoutineExercise, upsertRoutine, type Routine, type RoutineSession, type WorkoutFinishOptions } from './routines.ts';
import { muscleStrengthProgress, workoutMuscleProgress, workoutStrengthRows } from './ranking/strength-rank.ts';
import { highlightSet, trainingDay, type HistoryDay, type HistoryMonth, type HistorySession, type HistoryWorkout, type HomeTrainingHistory } from './history.ts';
import { estimateStrength, liftPlotSlots, liftRangeStart, liftTrendLimit, pinPerformanceScore, type LiftMetric, type LiftPerformance, type LiftPerformancePoint, type LiftRange, type LiftRecords, type LiftTrendPoint, weekBoundaries, weeklyProgress, type StrengthChange, type StrengthRecord } from './progression.ts';
import { careerRank, compareWorkoutOrder, rankedSummary, rankHistoryFromWorkouts, rankLift, trainingLevel, type RankedDetail } from './ranking/ranking.ts';
import { checkFrequency, defaultFocus, isSplit, muscleGoalGains, normalizeMuscleGoals, weeklyMuscleProgress, type CoverageRow, type Muscle, type PlanContext, type SavedGoals, type Split, type TrainingFocus } from './training-plan.ts';
import { exerciseName, exercises, namedMachine, type Exercise } from './exercises.ts';
import { assessWorkout, badgesFromHistory, legacyBenchmarkVersion, profileLiftHistory, type AssessmentWorkout, type SessionAssessment, type SessionResult } from './ranking/workout-results.ts';
import { defaultProfile, profileContext, summarizeProfileWorkouts, updateProfile, type Profile, type ProfileAction } from './training-profile.ts';
import { countWorkoutWeeks, scheduleWorkoutGoal, summarizeWeeklyWorkouts, type WeeklyWorkoutGoals } from './weekly-workouts.ts';
import { inCompletionOrder, workoutCheckIn, checkWorkoutExercises, checkWorkoutLogGuard, checkWorkoutSet, recapPinKgPerLevel, sameWorkoutExercises, workingSetVolume, type Workout, type WorkoutCheckInSummary, type WorkoutCursor, type WorkoutDraft, type WorkoutExercise, type WorkoutLogGuard, type WorkoutSet } from './workout.ts';

const key = 'gym-tracker.workout-log';
const pageSize = 30;
const machineCatalogKey = 'gym-tracker:named-machines';

function namedMachines(): Exercise[] {
  const stored: Exercise[] = JSON.parse(localStorage.getItem(machineCatalogKey) ?? '[]');
  return stored.map((machine) => machine.id.startsWith('machine-variant/seated-cable-row/')
    && machine.name.startsWith('Seated Cable Row · ')
    ? { ...machine, name: machine.name.replace('Seated Cable Row', exerciseName('seated-cable-row')) }
    : machine);
}

function exerciseCatalog() {
  return [...exercises, ...namedMachines()];
}

export async function saveNamedMachine(baseId: string, designation: string) {
  const machine = namedMachine(baseId, designation);
  const machines = namedMachines();
  const existing = machines.find(({ id }) => id === machine.id);
  if (existing) return existing;
  localStorage.setItem(machineCatalogKey, JSON.stringify([...machines, machine]));
  return machine;
}

type LegacyWorkout = Pick<Workout, 'id' | 'completedAt' | 'exercises'> & Partial<Workout> & { rank?: RankedDetail; routineId?: string; assessment?: SessionAssessment; localTrainingDay?: string };
type BrowserLog = { draft: WorkoutExercise[]; workouts: LegacyWorkout[]; startedAt?: number; focus?: TrainingFocus; goals?: SavedGoals; weeklyWorkoutGoals?: WeeklyWorkoutGoals; weeklyRoutine?: WeeklyRoutine; routines?: Routine[]; activeRoutine?: RoutineSession; workoutResume?: WorkoutResume; profile?: Profile };

function readLog(): BrowserLog {
  const saved = localStorage.getItem(key);
  return saved ? JSON.parse(saved) : { draft: [], workouts: [] };
}

function writeLog(state: BrowserLog) {
  localStorage.setItem(key, JSON.stringify(state));
}

function normalizeWorkout({ rank: _rank, routineId: _routine, sleepRating, energyRating, ...item }: LegacyWorkout): AssessmentWorkout {
  return {
    ...item,
    ...workoutCheckIn({ sleepRating, energyRating }),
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
  return { draft, catalog: exerciseCatalog(), ...page(workouts) };
}

export async function loadWorkoutPage(cursor: WorkoutCursor) {
  const { workouts } = readLog();
  const index = workouts.findIndex((workout) => workout.id === cursor.id);
  return page(index >= 0 ? workouts.slice(index + 1) : workouts.filter((workout) => workout.completedAt < cursor.completedAt));
}

function draftState(state: BrowserLog): WorkoutDraft {
  return { exercises: state.draft, elapsedBeforeMs: 0, runningSinceMs: state.draft.length ? state.startedAt ?? null : null };
}

function appendSet(exerciseId: string, set: WorkoutSet, captureTime: boolean, guard?: WorkoutLogGuard) {
  checkWorkoutSet(set);
  if (!exerciseCatalog().some((exercise) => exercise.id === exerciseId)) throw new Error('Exercise not found.');
  const state = readLog();
  if (guard) checkWorkoutLogGuard(guard, state.activeRoutine?.startedAt, state.draft);
  const now = Date.now();
  const bodyweightKg = set.bodyweightKg ?? (state.activeRoutine ? state.activeRoutine.bodyweightKg : state.profile?.bodyweightKg);
  const record = { ...set, ...(bodyweightKg ? { bodyweightKg } : {}), ...(captureTime ? { loggedAtMs: now } : {}) };
  const existing = state.draft.find((item) => item.exerciseId === exerciseId);
  if (set.routineSlot !== undefined) {
    checkOpenRoutineSlot(state.activeRoutine ?? null, exerciseId, state.draft, set.routineSlot);
  }
  if (existing) existing.sets.push(record);
  else state.draft.push({ exerciseId, sets: [record] });
  state.startedAt ??= state.activeRoutine?.startedAt ?? now;
  if (guard && state.workoutResume?.session === guard.session) {
    delete state.workoutResume.values[`${exerciseId}:${set.routineSlot}`];
  }
  writeLog(state);
  return draftState(state);
}

export async function addWorkoutSet(exerciseId: string, set: WorkoutSet) {
  return appendSet(exerciseId, set, false).exercises;
}

export async function logTimedSet(exerciseId: string, set: WorkoutSet, guard?: WorkoutLogGuard) {
  return appendSet(exerciseId, set, true, guard);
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

export async function removeDraftSlot(exerciseId: string, slot: number) {
  const state = readLog();
  if (!state.activeRoutine) throw new Error('No active workout.');
  state.activeRoutine = removeRoutineSlot(state.activeRoutine, state.draft, exerciseId, slot);
  if (!state.draft.length) delete state.startedAt;
  writeLog(state);
  return { active: state.activeRoutine, draft: draftState(state) };
}

export async function restoreDraftSet(exerciseId: string, index: number, set: WorkoutSet) {
  const state = readLog();
  const active = state.activeRoutine;
  if (!active) throw new Error('No active workout.');
  restoreRoutineSet(active, state.draft, exerciseId, index, set);
  state.startedAt ??= active.startedAt;
  writeLog(state);
  return draftState(state);
}

function createFinishedWorkout({ draft, startedAt, focus, activeRoutine }: BrowserLog, now: Date, options: WorkoutFinishOptions = {}): LegacyWorkout {
  const { note } = options;
  if (!draft.length) throw new Error('There is no workout to finish.');
  return {
    id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join(''),
    completedAt: now.toISOString(),
    localTrainingDay: trainingDay(now),
    durationSeconds: startedAt === undefined ? 0 : Math.floor(Math.max(0, now.getTime() - startedAt) / 1000),
    programId: 0,
    trainingDayId: 0,
    exercises: activeRoutine ? completedRoutineExercises(activeRoutine, draft) : draft,
    ...(activeRoutine && !activeRoutine.unplanned ? { routineName: activeRoutine.routine.name, routineId: activeRoutine.routine.id } : {}),
    ...workoutCheckIn(options),
    ...(activeRoutine?.lightDay ? { lightDay: true } : {}),
    ...(note?.trim() ? { note: note.trim().slice(0, 1000) } : {}),
    ...(focus?.split ? { split: focus.split } : {}),
  };

}

export async function finishDraft() {
  const state = readLog();
  const workout = createFinishedWorkout(state, new Date());
  writeLog({ weeklyRoutine: state.weeklyRoutine, weeklyWorkoutGoals: state.weeklyWorkoutGoals, profile: state.profile, goals: state.goals, routines: state.routines, draft: [], workouts: [workout, ...state.workouts] });
  return workout;
}

function savedRankWorkouts(state: BrowserLog, now: Date) {
  const through = now.toISOString();
  return state.workouts.filter((workout) => workout.completedAt <= through).map(normalizeWorkout);
}

function workoutDay(workout: Pick<Workout, 'completedAt' | 'localTrainingDay'>) {
  return workout.localTrainingDay ?? trainingDay(new Date(workout.completedAt));
}

function weeklyCoverageRows(workouts: Workout[], now: Date): CoverageRow[] {
  const start = trainingDay(new Date(weekBoundaries(now).start));
  const today = trainingDay(now);
  const catalog = new Map(exerciseCatalog().map(({ id, muscleGroup, subTarget }) => [id, { id, muscleGroup, subTarget }]));
  return workouts.flatMap((workout) => {
    const day = workoutDay(workout);
    if (day < start || day > today) return [];
    return workout.exercises.flatMap(({ exerciseId, sets }) => {
      const exercise = catalog.get(exerciseId);
      return exercise && sets.some((set) => !set.isWarmup) ? [{ day, ...exercise }] : [];
    });
  });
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

export async function finishRankedWorkout(options: WorkoutFinishOptions = {}): Promise<SessionResult> {
  const state = readLog();
  const now = new Date();
  const today = trainingDay(now);
  const workouts = savedRankWorkouts(state, now);
  const days = new Set(workouts.map(workoutDay));
  const newTrainingDay = !days.has(today);
  days.add(today);
  const saved = createFinishedWorkout(state, now, options);
  const workout = normalizeWorkout(saved);
  const context = state.activeRoutine ? state.activeRoutine.strengthContext : profileContext(state.profile ?? defaultProfile);
  const assessment = assessWorkout(workout, workouts, sessionPlan(state.activeRoutine, workout.exercises, readAppPreferences().pinLevelExerciseIds), context, days.size, newTrainingDay);
  const gains = muscleGoalGains(weeklyCoverageRows(workouts, now), weeklyCoverageRows([workout], now), normalizeMuscleGoals(state.goals ?? {}));
  const routines = options.updateRoutine && state.activeRoutine && !state.activeRoutine.unplanned && !state.activeRoutine.hasDeletedSet && !state.activeRoutine.lightDay
    ? upsertRoutine(state.routines ?? [], state.activeRoutine.routine) : state.routines;
  writeLog({ weeklyRoutine: state.weeklyRoutine, weeklyWorkoutGoals: state.weeklyWorkoutGoals, profile: state.profile, goals: state.goals, routines,
    draft: [], workouts: [{ ...saved, assessment: { ...assessment, muscleGoalGains: gains } }, ...state.workouts] });
  return { ...assessment, workout, muscleGoalGains: gains };
}

function refreshAssessments(state: BrowserLog, changed: LegacyWorkout) {
  const past: AssessmentWorkout[] = [];
  const days = new Set<string>();
  for (const row of [...state.workouts].sort(compareWorkoutOrder)) {
    const affected = compareWorkoutOrder(row, changed) >= 0;
    const workout = normalizeWorkout(row);
    const day = workoutDay(workout);
    const newDay = !days.has(day);
    days.add(day);
    if (row.assessment && affected) {
      row.assessment = assessWorkout(workout, past, row.assessment.plan, row.assessment.context, days.size, newDay, row.assessment.benchmarkVersion);
    }
    past.push({ ...workout, assessment: row.assessment });
  }
}

export async function updateHistoryWorkout(id: string, replacement: WorkoutExercise[], expected: WorkoutExercise[]) {
  const state = readLog();
  const current = state.workouts.find((workout) => workout.id === id);
  if (!current) throw new Error('This workout is no longer available.');
  if (!sameWorkoutExercises(current.exercises, expected)) {
    throw new Error('This workout changed. Close the editor and reopen it.');
  }
  checkWorkoutExercises(replacement, routineExerciseIds());
  if (sameWorkoutExercises(current.exercises, replacement)) return;
  current.exercises = replacement;
  refreshAssessments(state, current);
  writeLog(state);
}

export async function deleteHistoryWorkout(id: string) {
  const state = readLog();
  const current = state.workouts.find((workout) => workout.id === id);
  if (!current) return { changes: 0 };
  state.workouts = state.workouts.filter((workout) => workout.id !== id);
  refreshAssessments(state, current);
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
          if (previous > 0 && workout.completedAt >= start) records.unshift({ ...set, exerciseId, completedAt: workout.completedAt, day: workoutDay(workout), kind });
        }
      }
    }
  }
  return weeklyProgress([...changes.values()], records);
}

export async function saveWorkoutResume(resume: WorkoutResume) {
  const state = readLog();
  if (state.activeRoutine?.startedAt !== resume.session) return;
  state.workoutResume = resume;
  writeLog(state);
}

export async function savePendingWorkoutSet(exerciseId: string, slot: number, input: PendingSetInput, guard: WorkoutLogGuard) {
  const state = readLog();
  checkWorkoutLogGuard(guard, state.activeRoutine?.startedAt, state.draft);
  checkOpenRoutineSlot(state.activeRoutine ?? null, exerciseId, state.draft, slot);
  state.workoutResume = withPendingSetInput(state.workoutResume, guard.session, `${exerciseId}:${slot}`, input);
  writeLog(state);
}

export async function loadWorkoutContext() {
  const state = readLog();
  return { draft: state.draft, draftState: draftState(state), catalog: exerciseCatalog(), routines: state.routines ?? [], activeRoutine: state.activeRoutine ?? null,
    weeklyRoutine: weekSchedule(state.weeklyRoutine, state.routines ?? []),
    workoutResume: state.workoutResume?.session === state.activeRoutine?.startedAt ? state.workoutResume ?? null : null };
}

export async function loadHistoryMonth(month: string): Promise<HistoryDay[]> {
  return (await loadHistoryMonthOverview(month)).days;
}

export async function loadHistoryMonthOverview(month: string): Promise<HistoryMonth> {
  const days = new Map<string, HistoryDay>();
  let workouts = 0;
  let durationSeconds = 0;
  let workingSets = 0;
  let volumeKg = 0;
  let estimatedVolume = false;
  for (const workout of readLog().workouts) {
    const day = workoutDay(workout);
    if (!day.startsWith(month + '-')) continue;
    workouts++;
    durationSeconds += workout.durationSeconds ?? 0;
    for (const { exerciseId, sets } of workout.exercises) {
      for (const set of sets) {
        if (set.isWarmup) continue;
        workingSets++;
        estimatedVolume ||= set.pinLevel !== undefined;
        volumeKg += workingSetVolume(exerciseId, set, recapPinKgPerLevel);
      }
    }
    const prior = days.get(day);
    const recordCount = (prior?.recordCount ?? 0) + (workout.assessment?.recordCount ?? workout.rank?.recordCount ?? 0);
    const routineName = prior?.routineName && workout.routineName
      ? (prior.routineName < workout.routineName ? prior.routineName : workout.routineName)
      : prior?.routineName ?? workout.routineName;
    days.set(day, { day, workoutCount: (prior?.workoutCount ?? 0) + 1,
      ...(recordCount ? { recordCount } : {}), ...(routineName ? { routineName } : {}) });
  }
  return { days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)), workouts, durationSeconds, volumeKg, workingSets,
    ...(estimatedVolume ? { estimatedVolume: true as const } : {}) };
}

export async function loadWorkingSetCounts(...range: [start: string, end: string] | []) {
  const counts = new Map<string, number>();
  for (const workout of readLog().workouts) {
    if (range.length) {
      const day = workoutDay(workout);
      if (day < range[0] || day > range[1]) continue;
    }
    for (const { exerciseId, sets } of workout.exercises) {
      const working = sets.filter((set) => !set.isWarmup).length;
      if (working) counts.set(exerciseId, (counts.get(exerciseId) ?? 0) + working);
    }
  }
  return [...counts].map(([exerciseId, workingSets]) => ({ exerciseId, workingSets }));
}

export async function loadHistoryDay(day: string): Promise<HistorySession[]> {
  return readLog().workouts.filter((workout) => workoutDay(workout) === day).map((workout) => ({
    id: workout.id,
    completedAt: workout.completedAt,
    durationSeconds: workout.durationSeconds ?? 0,
    ...(workout.routineName ? { routineName: workout.routineName } : {}),
    lifts: inCompletionOrder(workout.exercises).map(({ exerciseId, sets }) => ({ exerciseId, totalSets: sets.length, workingSets: sets.filter((set) => !set.isWarmup).length, highlight: highlightSet(sets) })),
    ...(workout.assessment ? { rank: { grade: workout.assessment.grade, recordCount: workout.assessment.recordCount } }
      : workout.rank ? { rank: { ...rankedSummary(workout.rank), legacy: true } } : {}),
    ...(workout.split ? { split: workout.split } : {}),
  }));
}

export async function loadCheckInWorkouts(from: Date, through: Date) {
  const start = from.toISOString();
  const end = through.toISOString();
  return readLog().workouts.filter(({ completedAt, lightDay }) => !lightDay && completedAt >= start && completedAt <= end).map(normalizeWorkout);
}

export async function loadRatedWorkouts(fromDay: string, through: Date): Promise<WorkoutCheckInSummary[]> {
  const end = through.toISOString();
  return readLog().workouts.filter((workout) => workout.completedAt <= end && workoutDay(workout) >= fromDay
    && (workout.sleepRating != null || workout.energyRating != null))
    .map(({ id, completedAt, localTrainingDay, routineName, lightDay, sleepRating, energyRating }) => ({
      id, completedAt, localTrainingDay, routineName, lightDay, ...workoutCheckIn({ sleepRating, energyRating }),
    }));
}

export async function loadHistoryWorkout(id: string): Promise<HistoryWorkout | null> {
  const { workouts } = readLog();
  const saved = workouts.find((workout) => workout.id === id);
  if (!saved) return null;
  const workout = normalizeWorkout(saved);
  return { workout, rank: saved.rank ?? null, assessment: saved.assessment, reconstructed: false };
}

export async function loadWeeklyWorkouts() {
  const now = new Date();
  const through = now.toISOString();
  const { workouts, weeklyWorkoutGoals = {} } = readLog();
  const today = trainingDay(now);
  const days = workouts.filter(({ completedAt }) => completedAt <= through).map(workoutDay).filter((day) => day <= today);
  return summarizeWeeklyWorkouts(now, countWorkoutWeeks(days), weeklyWorkoutGoals);
}

export async function saveWeeklyWorkoutGoal(goal: number) {
  const state = readLog();
  const weeklyWorkoutGoals = scheduleWorkoutGoal(new Date(), state.weeklyWorkoutGoals ?? {}, goal);
  writeLog({ ...state, weeklyWorkoutGoals });
}

export async function loadHomeTrainingHistory(): Promise<HomeTrainingHistory> {
  const now = new Date();
  const { start, through } = weekBoundaries(now);
  const weekStart = trainingDay(new Date(start));
  const today = trainingDay(now);
  const workouts = readLog().workouts.filter((workout) => workout.completedAt <= through);
  const dates = new Set<string>();
  let workingSets = 0;
  let volumeKg = 0;
  let durationSeconds = 0;
  let estimatedVolume = false;
  for (const workout of workouts) {
    const day = workoutDay(workout);
    if (day < weekStart || day > today) continue;
    dates.add(day);
    durationSeconds += workout.durationSeconds ?? 0;
    for (const { exerciseId, sets } of workout.exercises) {
      for (const set of sets) {
        if (set.isWarmup) continue;
        workingSets++;
        estimatedVolume ||= set.pinLevel !== undefined;
        volumeKg += workingSetVolume(exerciseId, set, recapPinKgPerLevel);
      }
    }
  }
  const last = workouts[0];
  return {
    weekStart, ...(durationSeconds && { durationSeconds }), ...(estimatedVolume && { estimatedVolume: true as const }),
    trainingDays: [...dates].sort(),
    workingSets,
    volumeKg,
    latest: last ? {
      day: workoutDay(last),
      totalSets: last.exercises.reduce((total, { sets }) => total + sets.length, 0),
      exerciseId: last.exercises[0]?.exerciseId ?? null,
      ...(last.routineName ? { routineName: last.routineName } : {}),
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
      ...best, id: workout.id, completedAt: workout.completedAt, day: workoutDay(workout),
    });
    if (points.length === liftTrendLimit) break;
  }
  return points.reverse();
}

function liftWorkouts(exerciseId: string, now: Date, start: string | null = null, includeUnweighted = false) {
  const through = now.toISOString();
  return readLog().workouts.filter(({ completedAt }) => completedAt <= through && (!start || completedAt >= start))
    .map((workout) => ({
      workout,
      sets: workout.exercises.find((exercise) => exercise.exerciseId === exerciseId)?.sets
        .filter(({ isWarmup, weightKg }) => !isWarmup && (includeUnweighted || weightKg > 0)) ?? [],
    }));
}

export async function loadLiftPerformance(exerciseId: string, metric: LiftMetric, range: LiftRange, focusId?: string): Promise<LiftPerformance> {
  const now = new Date();
  const points: LiftPerformancePoint[] = [];
  for (const { workout, sets } of liftWorkouts(exerciseId, now, liftRangeStart(now, range), (metric === 'reps' || metric === 'pin')).reverse()) {
    let best: LiftPerformancePoint | undefined;
    for (const set of sets) {
      if (metric === 'pin' ? set.pinLevel === undefined : set.pinLevel !== undefined) continue;
      const value = metric === 'pin' ? pinPerformanceScore(set.pinLevel!, set.reps)
        : metric === 'strength' ? estimateStrength(set) : metric === 'reps' ? set.reps : set.weightKg;
      if (value !== null && (!best || value > best.value || (metric === 'pin' && value === best.value && set.reps > best.reps))) {
        best = {
          id: workout.id, completedAt: workout.completedAt, day: workoutDay(workout),
          weightKg: set.weightKg, reps: set.reps, value, ...(set.pinLevel !== undefined ? { pinLevel: set.pinLevel } : {}),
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

export async function loadExerciseRecords(id: string) {
  return exerciseRecords(id, savedRankWorkouts(readLog(), new Date()));
}

export async function loadLiftRecords(exerciseId: string): Promise<LiftRecords> {
  const records: LiftRecords = { bestEstimate: null, heaviestWeight: null };
  for (const { sets } of liftWorkouts(exerciseId, new Date(), null, true)) {
    for (const set of sets) {
      if (set.pinLevel !== undefined) {
        const best = records.bestRepsByPin ??= {};
        best[set.pinLevel] = Math.max(best[set.pinLevel] ?? 0, set.reps);
        continue;
      }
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
  const bySplit: PlanContext['bySplit'] = {};
  const recent = new Set<string>();
  for (const [index, workout] of workouts.entries()) {
    if (index >= 24 && (!workout.split || bySplit[workout.split])) continue;
    const workingIds = workout.exercises.filter(({ sets }) => sets.some((set) => !set.isWarmup)).map(({ exerciseId }) => exerciseId);
    if (workout.split && !bySplit[workout.split]) bySplit[workout.split] = workingIds;
    if (index < 24) for (const exerciseId of workingIds) recent.add(exerciseId);
  }
  const goals = normalizeMuscleGoals(state.goals ?? {});
  const trained = weeklyCoverageRows(workouts, now);
  return { focus: state.focus ?? defaultFocus, goals, ...weeklyMuscleProgress(trained, goals, trainingDay(now)),
    recent: [...recent], bySplit };
}

export async function saveTrainingFocus(focus: TrainingFocus) {
  if (focus.split !== null && !isSplit(focus.split)) throw new Error('Unknown workout split.');
  writeLog({ ...readLog(), focus });
}

export async function saveMuscleGoal(muscle: Muscle, target: number) {
  checkFrequency(muscle, target);
  const state = readLog();
  writeLog({ ...state, goals: { ...normalizeMuscleGoals(state.goals ?? {}), [muscle]: target } });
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

const preferencesKey = 'gym-tracker:app-preferences';

function readAppPreferences() {
  return normalizePreferences(JSON.parse(localStorage.getItem(preferencesKey) ?? 'null'));
}

export async function loadAppPreferences() {
  return readAppPreferences();
}

export async function saveAppPreferences(preferences: AppPreferences) {
  localStorage.setItem(preferencesKey, JSON.stringify(preferences));
}

export async function loadProfile() {
  return readLog().profile ?? defaultProfile;
}

export async function changeProfile(action: ProfileAction) {
  const state = readLog();
  const profile = updateProfile(state.profile ?? defaultProfile, action, new Date());
  writeLog({ ...state, profile });
  return profile;
}

export async function loadTrainingProfile() {
  const history = savedRankWorkouts(readLog(), new Date());
  return {
    training: trainingLevel(new Set(history.map(workoutDay)).size),
    badges: badgesFromHistory(history),
    legacyBadges: badgesFromHistory(history, legacyBenchmarkVersion),
    summary: summarizeProfileWorkouts(history),
    lifts: profileLiftHistory(history),
  };
}

export async function loadStrengthProgress() {
  return muscleStrengthProgress(workoutStrengthHistory(savedRankWorkouts(readLog(), new Date())));
}

export async function loadMuscleCareer() {
  const workouts = savedRankWorkouts(readLog(), new Date());
  const { pp, rank } = muscleStrengthProgress(workoutStrengthHistory(workouts));
  return { pp, rank, training: trainingLevel(new Set(workouts.map(workoutDay)).size) };
}

const routineExerciseIds = () => new Set(exerciseCatalog().map(({ id }) => id));

function routinePrevious(state: BrowserLog, routine: Routine, ids: string[]) {
  const through = new Date().toISOString();
  const workouts = state.workouts
    .filter(({ completedAt, lightDay }) => !lightDay && completedAt <= through)
    .sort((a, b) => Number(b.routineId === routine.id) - Number(a.routineId === routine.id)
      || compareWorkoutOrder(normalizeWorkout(b), normalizeWorkout(a)));
  const previous: RoutineSession['previous'] = {};
  for (const id of ids) {
    previous[id] = [false, true].flatMap((pinMode) => workouts.map((workout) =>
      workout.exercises.find(({ exerciseId }) => exerciseId === id)?.sets.filter((set) =>
        !set.isWarmup && (set.pinLevel !== undefined) === pinMode)).find((sets) => sets?.length) ?? []);
  }
  return previous;
}

export async function saveWeeklyRoutine(week: WeeklyRoutine) {
  const state = readLog();
  const weeklyRoutine = validateWeek(week, state.routines ?? []);
  writeLog({ ...state, weeklyRoutine });
  return weeklyRoutine;
}

export async function saveRoutine(routine: Routine) {
  checkRoutine(routine, routineExerciseIds());
  const state = readLog();
  state.routines = upsertRoutine(state.routines ?? [], routine);
  writeLog(state);
  return state.routines;
}

export async function deleteRoutine(id: string) {
  const state = readLog();
  state.routines = (state.routines ?? []).filter((routine) => routine.id !== id);
  if (state.weeklyRoutine) state.weeklyRoutine = weekSchedule(state.weeklyRoutine, state.routines);
  writeLog(state);
  return state.routines;
}

export async function startRoutine(template: Routine, lightDay = false) {
  checkRoutine(template, routineExerciseIds());
  const routine = lightDay ? lightenRoutine(template) : template;
  const state = readLog();
  if (state.draft.length || state.activeRoutine) throw new Error('Resume the current workout first.');
  const previous = routinePrevious(state, routine, routine.lifts.map(({ exerciseId }) => exerciseId));
  delete state.focus;
  const now = new Date();
  const history = savedRankWorkouts(state, now);
  const pinLevelExerciseIds = readAppPreferences().pinLevelExerciseIds ?? [];
  state.activeRoutine = { routine, ...(lightDay ? { lightDay } : {}), startedAt: now.getTime(), previous, pinLevelExerciseIds,
    recentSets: recentWorkingSets(routine.lifts.map(({ exerciseId }) => exerciseId), history),
    plan: resolveRoutinePlan(routine, comparableRoutineHistory(template, history, pinLevelExerciseIds), pinLevelExerciseIds), ...routineProfile(state.profile ?? defaultProfile) };
  writeLog(state);
  return state.activeRoutine;
}

export async function startUnplannedWorkout() {
  const state = readLog();
  if (state.activeRoutine) {
    if (!state.activeRoutine.unplanned) throw new Error('Resume the current routine first.');
    return { active: state.activeRoutine, draft: draftState(state) };
  }
  const { active, draft } = createUnplannedWorkout(draftState(state), Date.now());
  if (!draft.exercises.length) Object.assign(active, routineProfile(state.profile ?? defaultProfile));
  const ids = active.routine.lifts.map(({ exerciseId }) => exerciseId);
  active.previous = routinePrevious(state, active.routine, ids);
  active.recentSets = recentWorkingSets(ids, savedRankWorkouts(state, new Date()));
  state.draft = draft.exercises;
  state.activeRoutine = active;
  writeLog(state);
  return { active, draft };
}

export async function updateActiveRoutine(routine: Routine) {
  const state = readLog();
  const active = state.activeRoutine;
  if (!active || active.routine.id !== routine.id) throw new Error('The routine changed.');
  checkRoutine(routine, routineExerciseIds(), active.unplanned, active.hasDeletedSet);
  const added = routine.lifts.map(({ exerciseId }) => exerciseId).filter((id) => !Object.hasOwn(active.previous, id));
  state.activeRoutine = { ...active, routine, previous: { ...active.previous, ...routinePrevious(state, routine, added) },
    recentSets: { ...active.recentSets, ...(added.length ? recentWorkingSets(added, savedRankWorkouts(state, new Date())) : {}) } };
  writeLog(state);
  return state.activeRoutine;
}

export async function swapActiveRoutineExercise(from: string, to: string) {
  const state = readLog();
  const next = swapRoutineExercise(state.activeRoutine ?? null, state.draft, from, to);
  checkRoutine(next.routine, routineExerciseIds(), next.unplanned, next.hasDeletedSet);
  if (!Object.hasOwn(next.previous, to)) {
    next.previous = { ...next.previous, ...routinePrevious(state, next.routine, [to]) };
    next.recentSets = { ...next.recentSets, ...recentWorkingSets([to], savedRankWorkouts(state, new Date())) };
  }
  state.activeRoutine = next;
  writeLog(state);
  return next;
}

export async function discardRoutine() {
  const state = readLog();
  state.draft = [];
  delete state.activeRoutine;
  delete state.workoutResume;
  delete state.focus;
  delete state.startedAt;
  writeLog(state);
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
