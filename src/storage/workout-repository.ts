import { exerciseRecords } from '../exercise-records.ts';
import { validateWeek, weekSchedule, type WeeklyRoutine } from '../weekly-routine.ts';
import { withPendingSetInput, type PendingSetInput, type WorkoutResume } from '../workout-resume.ts';
import { normalizePreferences, type AppPreferences } from '../app-preferences.ts';
import { lightenRoutine, checkOpenRoutineSlot, checkRoutine, comparableRoutineHistory, recentWorkingSets, removeRoutineSlot, restoreRoutineSet, resolveRoutinePlan, sessionPlan, routineProfile, completedRoutineExercises, createUnplannedWorkout, swapRoutineExercise, upsertRoutine, type Routine, type RoutineSession, type WorkoutFinishOptions } from '../routines.ts';
import { namedMachine, type Exercise, type ExerciseInput } from '../exercises.ts';
import { shiftMonth, trainingDay as localDay, type HistoryDay, type HistoryLift, type HistoryMonth, type HistorySession, type HistoryWorkout, type HomeTrainingHistory } from '../history.ts';
import { defaultWeeklyWorkoutGoal, isWeeklyWorkoutGoal, scheduleWorkoutGoal, summarizeWeeklyWorkouts, type WeeklyWorkoutGoals } from '../weekly-workouts.ts';
import {
  liftPlotSlots, liftRangeStart, liftTrendLimit, pinScoreRepScale, weekBoundaries, weeklyProgress,
  type ExerciseBaseline, type LiftMetric, type LiftPerformance, type LiftPerformancePoint,
  type LiftRange, type LiftRecords, type LiftTrendPoint, type StrengthChange, type StrengthRecord,
} from '../progression.ts';
import {
  checkWorkoutExercises,
  checkWorkoutLogGuard,
  checkWorkoutSet,
  elapsedWorkoutMs,
  emptyWorkoutDraft,
  recapPinKgPerLevel,
  sameWorkoutExercises,
  workingSetVolume,
  workoutCheckIn,
  type Workout,
  type WorkoutCheckInSummary,
  type WorkoutLogGuard,
  type WorkoutCursor,
  type WorkoutDraft,
  type WorkoutExercise,
  type WorkoutPage,
  type WorkoutSet,
} from '../workout.ts';
import { initialize, insertExerciseLogs, insertSetEntries } from './schema.ts';
import { checkFrequency, focusFromSettings, isSplit, muscleGoalGains, normalizeMuscleGoals, weeklyMuscleProgress, type CoverageRow, type Muscle, type PlanContext, type Split, type TrainingFocus } from '../training-plan.ts';
import { readExerciseDayStrength, readRankHistory, readTrainingDays } from './rank-queries.ts';
import { muscleStrengthProgress, workoutMuscleProgress, workoutStrengthRows } from '../ranking/strength-rank.ts';
import { careerRank, compareWorkoutOrder, rankLift, trainingLevel, type RankedDetail } from '../ranking/ranking.ts';
import { assessWorkout, badgesFromHistory, legacyBenchmarkVersion, profileLiftHistory, type AssessmentWorkout, type SessionAssessment, type SessionResult } from '../ranking/workout-results.ts';
import { defaultProfile, profileContext, summarizeProfileWorkouts, updateProfile, type Profile, type ProfileAction } from '../training-profile.ts';
import { inTransaction, type BindValue, type Sqlite } from './sqlite.ts';

type Session = Omit<Workout, 'exercises'>;
type ExerciseRow = Omit<Exercise, 'isDefault'> & { isDefault: number };
type DraftRow = Omit<WorkoutDraft, 'exercises'> & { id: string; exercises: string };
type HistoryRow = Omit<Session, 'sleepRating' | 'energyRating' | 'lightDay'> & { sleepRating: number | null; energyRating: number | null; lightDay: number } & { split: Split | null; exerciseId: string | null; reps: number | null; weightKg: number | null; isWarmup: number | null; loggedAtMs: number | null; bodyweightKg: number | null; routineSlot: number | null; pinLevel: number | null };
type PageOptions = { from?: Date; until?: Date; cursor?: WorkoutCursor | null; limit?: number };

const exerciseColumns = 'id, name, muscle_group AS muscleGroup, sub_target AS subTarget, is_default AS isDefault';
const sessionColumns = `s.id, s.completed_at AS completedAt, s.duration_seconds AS durationSeconds,
  s.program_id AS programId, s.training_day_id AS trainingDayId,
  s.sleep_rating AS sleepRating, s.energy_rating AS energyRating, s.light_day AS lightDay,
  (SELECT split FROM workout_split_labels WHERE session_id = s.id) AS split`;

function dateAtOffset(date: Date, offset: number) {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + offset);
  return shifted;
}

function exerciseModel(row: ExerciseRow | null): Exercise | null {
  return row ? { ...row, isDefault: row.isDefault === 1 } : null;
}

function cleanExercise(input: ExerciseInput) {
  const name = input.name.trim();
  if (!name) throw new RangeError('An exercise needs a name.');
  return [name, input.muscleGroup.trim(), input.subTarget.trim()] as const;
}

function historyPage({ from, until, cursor, limit = 30 }: PageOptions) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('Use a page size from 1 to 100.');
  const filters: string[] = [];
  const params: BindValue[] = [];
  if (from) {
    filters.push('s.completed_at >= ?');
    params.push(from.toISOString());
  }
  if (until) {
    filters.push('s.completed_at < ?');
    params.push(until.toISOString());
  }
  if (cursor) {
    filters.push('(s.completed_at, s.id) < (?, ?)');
    params.push(cursor.completedAt, cursor.id);
  }
  return {
    sql: `SELECT ${sessionColumns} FROM workout_sessions AS s
      ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
      ORDER BY s.completed_at DESC, s.id DESC LIMIT ?`,
    params: [...params, limit + 1],
    limit,
  };
}

const workoutDetails = (selectedSessions: string, exerciseFilter = false) => `
  WITH page AS (${selectedSessions})
  SELECT page.*, COALESCE(rd.routine_name, '') AS routineName, COALESCE(rd.note, '') AS note, logs.exercise_id AS exerciseId, sets.reps, sets.weight_kg AS weightKg, sets.is_warmup AS isWarmup, sets.logged_at_ms AS loggedAtMs, sets.bodyweight_kg AS bodyweightKg, sets.routine_slot AS routineSlot, sets.pin_level AS pinLevel
  FROM page
  LEFT JOIN workout_routine_details rd ON rd.session_id = page.id
  LEFT JOIN exercise_logs AS logs ON logs.session_id = page.id
  LEFT JOIN set_entries AS sets ON sets.session_id = logs.session_id AND sets.exercise_id = logs.exercise_id
  ${exerciseFilter ? 'WHERE logs.exercise_id IN (SELECT value FROM json_each(?))' : ''}
  ORDER BY page.completedAt DESC, page.id DESC, logs.position, sets.position
`;

function assembleWorkouts(rows: HistoryRow[]): Workout[] {
  const workouts = new Map<string, { workout: Workout; exercises: Map<string, WorkoutExercise> }>();
  for (const { exerciseId, reps, weightKg, isWarmup, loggedAtMs, bodyweightKg, routineSlot, pinLevel, split, routineName, note, sleepRating, energyRating, lightDay, ...session } of rows) {
    let entry = workouts.get(session.id);
    if (!entry) {
      entry = { workout: { ...session, ...workoutCheckIn({ sleepRating, energyRating }), ...(lightDay ? { lightDay: true } : {}), exercises: [], ...(routineName ? { routineName } : {}), ...(note ? { note } : {}), ...(split ? { split } : {}) }, exercises: new Map() };
      workouts.set(session.id, entry);
    }
    if (exerciseId === null) continue;

    let exercise = entry.exercises.get(exerciseId);
    if (!exercise) {
      exercise = { exerciseId, sets: [] };
      entry.exercises.set(exerciseId, exercise);
      entry.workout.exercises.push(exercise);
    }
    if (reps !== null && weightKg !== null) exercise.sets.push({
      reps, weightKg, ...(isWarmup === 1 ? { isWarmup: true } : {}), ...(loggedAtMs !== null ? { loggedAtMs } : {}),
      ...(bodyweightKg !== null ? { bodyweightKg } : {}),
      ...(routineSlot !== null ? { routineSlot } : {}),
      ...(pinLevel != null ? { pinLevel } : {}),
    });
  }

  return Array.from(workouts.values(), ({ workout }) => workout);
}

function takePage<T extends WorkoutCursor>(items: T[], limit: number) {
  const shown = items.slice(0, limit);
  const last = shown.at(-1);
  return {
    shown,
    nextCursor: items.length > limit && last ? { id: last.id, completedAt: last.completedAt } : null,
  };
}

const strengthScore = `CASE WHEN e.reps = 1 THEN e.weight_kg
  WHEN e.reps BETWEEN 2 AND 10 THEN e.weight_kg * (1.0 + e.reps / 30.0) END`;

const recentRecords = (score: string, requireBaseline = false) => `
  WITH recent AS MATERIALIZED (
    SELECT s.id AS sessionId, s.completed_at AS completedAt, s.training_day AS day, l.exercise_id AS exerciseId,
      e.position, e.reps, e.weight_kg AS weightKg, ${score} AS score
    FROM workout_sessions AS s
    JOIN exercise_logs AS l ON l.session_id = s.id
    JOIN set_entries AS e ON e.session_id = l.session_id AND e.exercise_id = l.exercise_id
    WHERE s.completed_at >= ? AND s.completed_at <= ? AND e.is_warmup = 0
  ), candidates AS (
    SELECT DISTINCT exerciseId FROM recent
  ), past AS (
    SELECT c.exerciseId, MAX(${score}) AS best
    FROM candidates AS c
    JOIN exercise_logs AS l ON l.exercise_id = c.exerciseId
    JOIN workout_sessions AS s ON s.id = l.session_id
    JOIN set_entries AS e ON e.session_id = l.session_id AND e.exercise_id = l.exercise_id
    WHERE s.completed_at < ? AND e.is_warmup = 0
    GROUP BY c.exerciseId
  ), running_best AS (
    SELECT recent.*, MAX(score) OVER (
      PARTITION BY exerciseId ORDER BY completedAt, sessionId, position
      ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
    ) AS previous
    FROM recent
  )
  SELECT m.sessionId, m.completedAt, m.day, m.exerciseId, x.name AS exerciseName, m.reps, m.weightKg
  FROM running_best AS m
  JOIN exercises AS x ON x.id = m.exerciseId
  LEFT JOIN past AS p ON p.exerciseId = m.exerciseId
  WHERE ROUND(m.score, 8) > ROUND(MAX(COALESCE(p.best, 0), COALESCE(m.previous, 0)), 8)
    ${requireBaseline ? 'AND MAX(COALESCE(p.best, 0), COALESCE(m.previous, 0)) > 0' : ''}
  ORDER BY m.completedAt DESC, m.sessionId DESC, m.exerciseId, m.position
`;

async function readHistoryMonthDays(db: Sqlite, start: string, end: string) {
  const rows = await db.all<Omit<HistoryDay, 'routineName'> & { durationSeconds: number; routineName: string | null }>(`
    SELECT training_day AS day, COUNT(*) AS workoutCount, SUM(duration_seconds) AS durationSeconds,
      COALESCE(SUM(COALESCE(json_extract(a.detail, '$.recordCount'), r.record_count)), 0) AS recordCount,
      MIN(rd.routine_name) AS routineName
    FROM workout_sessions LEFT JOIN workout_rank_results r ON r.session_id = workout_sessions.id
    LEFT JOIN workout_assessments a ON a.session_id = workout_sessions.id
    LEFT JOIN workout_routine_details rd ON rd.session_id = workout_sessions.id
    WHERE training_day >= ? AND training_day < ?
    GROUP BY training_day ORDER BY training_day
  `, start, end);
  const days = rows.map(({ day, workoutCount, recordCount, routineName }) => ({
    day, workoutCount, ...(recordCount ? { recordCount } : {}), ...(routineName ? { routineName } : {}),
  }));
  return { days, workouts: days.reduce((total, { workoutCount }) => total + workoutCount, 0),
    durationSeconds: rows.reduce((total, row) => total + row.durationSeconds, 0) };
}

export async function createWorkoutRepository(db: Sqlite, clock: () => Date = () => new Date()) {
  await initialize(db);
  let tail: Promise<unknown> = Promise.resolve();

  // Keep reads and writes out of transactions belonging to other UI operations.
  function queued<T>(operation: () => Promise<T>) {
    const result = tail.then(operation);
    tail = result.catch(() => {});
    return result;
  }

  async function readDraft() {
    const row = await db.first<DraftRow>(`
      SELECT id, exercises, elapsed_before_ms AS elapsedBeforeMs, running_since_ms AS runningSinceMs
      FROM draft_workout WHERE slot = 1
    `);
    if (!row) return null;
    const exercises: WorkoutExercise[] = JSON.parse(row.exercises);
    return { ...row, exercises };
  }

  async function writeDraft(draft: WorkoutDraft) {
    if (!draft.exercises.length) {
      await db.run('DELETE FROM draft_workout WHERE slot = 1');
      return;
    }
    await db.run(`
      INSERT INTO draft_workout (slot, exercises, elapsed_before_ms, running_since_ms) VALUES (1, ?, ?, ?)
      ON CONFLICT (slot) DO UPDATE SET exercises = excluded.exercises,
        elapsed_before_ms = excluded.elapsed_before_ms, running_since_ms = excluded.running_since_ms
    `, JSON.stringify(draft.exercises), draft.elapsedBeforeMs, draft.runningSinceMs);
  }

  function updateDraft(change: (draft: WorkoutDraft) => Promise<void> | void) {
    return queued(() => inTransaction(db, async () => {
      const existing = await readDraft();
      const draft: WorkoutDraft = existing
        ? { exercises: existing.exercises, elapsedBeforeMs: existing.elapsedBeforeMs, runningSinceMs: existing.runningSinceMs }
        : emptyWorkoutDraft();
      await change(draft);
      if (!draft.exercises.length) {
        draft.elapsedBeforeMs = 0;
        draft.runningSinceMs = null;
      }
      await writeDraft(draft);
      return draft;
    }));
  }

  async function readWeeklyWorkoutGoals() {
    const rows = await db.all<{ key: string; value: string }>(`
      SELECT key, value FROM settings WHERE key IN ('weekly_goal', 'weekly_workout_goals')
    `);
    const settings = new Map(rows.map(({ key, value }) => [key, value]));
    const legacy = Number(settings.get('weekly_goal'));
    const initialGoal = isWeeklyWorkoutGoal(legacy) ? legacy : defaultWeeklyWorkoutGoal;
    const goals: WeeklyWorkoutGoals = JSON.parse(settings.get('weekly_workout_goals') ?? '{}');
    return { initialGoal, goals };
  }

  async function readWeeklyWorkouts() {
    const now = clock();
    const { initialGoal, goals } = await readWeeklyWorkoutGoals();
    const weeks = await db.all<{ week: string; trainingDays: number }>(`
      SELECT date(training_day, 'weekday 0', '-6 days') AS week,
        COUNT(DISTINCT training_day) AS trainingDays
      FROM workout_sessions
      WHERE training_day <= ? AND completed_at <= ?
      GROUP BY week
    `, localDay(now), now.toISOString());
    return summarizeWeeklyWorkouts(now, new Map(weeks.map(({ week, trainingDays }) => [week, trainingDays])), goals, initialGoal);
  }

  async function readWorkoutPage(options: PageOptions): Promise<WorkoutPage> {
    const page = historyPage(options);
    const rows = await db.all<HistoryRow>(workoutDetails(page.sql), ...page.params);
    const { shown, nextCursor } = takePage(assembleWorkouts(rows), page.limit);
    return { workouts: shown, nextCursor };
  }

  async function listCatalog() {
    return (await db.all<ExerciseRow>(`SELECT ${exerciseColumns} FROM exercises ORDER BY name COLLATE NOCASE`))
      .map((row) => ({ ...row, isDefault: row.isDefault === 1 }));
  }

  async function readTrainingSetting(key: string) {
    return (await db.first<{ value: string }>('SELECT value FROM settings WHERE key = ?', key))?.value;
  }

  async function readMuscleGoals() {
    return normalizeMuscleGoals(JSON.parse(await readTrainingSetting('muscle_goals') ?? '{}'));
  }

  async function readWeeklyCoverageRows(now: Date, workoutId: string | null = null) {
    return db.all<CoverageRow & { fromWorkout: number }>(`
      SELECT DISTINCT s.training_day AS day, x.id, x.muscle_group AS muscleGroup, x.sub_target AS subTarget,
        CASE WHEN s.id = ? THEN 1 ELSE 0 END AS fromWorkout
      FROM workout_sessions s JOIN exercise_logs l ON l.session_id = s.id
      JOIN exercises x ON x.id = l.exercise_id
      WHERE s.training_day BETWEEN ? AND ? AND s.completed_at <= ?
        AND EXISTS (SELECT 1 FROM set_entries e WHERE e.session_id = l.session_id
          AND e.exercise_id = l.exercise_id AND e.is_warmup = 0)
    `, workoutId, localDay(new Date(weekBoundaries(now).start)), localDay(now), now.toISOString());
  }

  async function writeTrainingSetting(key: string, value: unknown) {
    await db.run(`INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, JSON.stringify(value));
  }

  async function readRoutines(): Promise<Routine[]> {
    return JSON.parse(await readTrainingSetting('routines') ?? '[]');
  }

  async function readActiveRoutine(): Promise<RoutineSession | null> {
    return JSON.parse(await readTrainingSetting('active_routine') ?? 'null');
  }

  async function validateRoutine(routine: Routine, unplanned?: boolean, allowZeroSets?: boolean) {
    checkRoutine(routine, new Set((await listCatalog()).map(({ id }) => id)), unplanned, allowZeroSets);
  }

  async function readProfile(): Promise<Profile> {
    return JSON.parse(await readTrainingSetting('local_profile') ?? JSON.stringify(defaultProfile));
  }

  async function assessmentHistory(now: Date, exerciseIds?: string[]): Promise<AssessmentWorkout[]> {
    const rows = await db.all<HistoryRow & { assessmentJson: string | null }>(workoutDetails(`
      SELECT ${sessionColumns}, s.training_day AS localTrainingDay, a.detail AS assessmentJson
      FROM workout_sessions s LEFT JOIN workout_assessments a ON a.session_id = s.id
      WHERE s.completed_at <= ?
    `, !!exerciseIds), now.toISOString(), ...(exerciseIds ? [JSON.stringify(exerciseIds)] : []));
    const assessments = new Map<string, SessionAssessment>();
    for (const { id, assessmentJson } of rows) {
      if (assessmentJson && !assessments.has(id)) assessments.set(id, JSON.parse(assessmentJson) as SessionAssessment);
    }
    return assembleWorkouts(rows.map(({ assessmentJson: _assessment, ...row }) => row))
      .map((workout) => ({ ...workout, assessment: assessments.get(workout.id) }));
  }

  async function readAppPreferences() {
    return normalizePreferences(JSON.parse(await readTrainingSetting('app_preferences') ?? 'null'));
  }

  async function routinePrevious(routine: Routine, exerciseIds: string[]) {
    const previous: RoutineSession['previous'] = Object.fromEntries(exerciseIds.map((id) => [id, []]));
    if (!exerciseIds.length) return previous;
    const rows = await db.all<Omit<WorkoutSet, 'bodyweightKg' | 'pinLevel'> & { exerciseId: string; bodyweightKg: number | null; pinLevel: number | null }>(`
      WITH latest AS (
        SELECT ids.value AS exerciseId, mode.value AS pinMode, (
          SELECT s.id FROM exercise_logs l JOIN workout_sessions s ON s.id = l.session_id
          LEFT JOIN workout_routine_details rd ON rd.session_id = s.id
          WHERE l.exercise_id = ids.value AND s.completed_at <= ? AND s.light_day = 0
            AND EXISTS (SELECT 1 FROM set_entries e WHERE e.session_id = s.id AND e.exercise_id = ids.value AND e.is_warmup = 0
              AND (e.pin_level IS NOT NULL) = mode.value)
          ORDER BY (rd.routine_id IS ?) DESC, s.completed_at DESC, s.id DESC LIMIT 1
        ) AS sessionId FROM json_each(?) ids CROSS JOIN json_each('[0,1]') mode
      )
      SELECT latest.exerciseId, e.weight_kg AS weightKg, e.reps, e.bodyweight_kg AS bodyweightKg, e.pin_level AS pinLevel
        FROM latest JOIN set_entries e ON e.session_id = latest.sessionId AND e.exercise_id = latest.exerciseId
        WHERE e.is_warmup = 0 AND (e.pin_level IS NOT NULL) = latest.pinMode ORDER BY e.position
    `, clock().toISOString(), routine.id, JSON.stringify(exerciseIds));
    for (const { exerciseId, weightKg, reps, bodyweightKg, pinLevel } of rows) {
      previous[exerciseId].push({ weightKg, reps, ...(bodyweightKg != null ? { bodyweightKg } : {}), ...(pinLevel != null ? { pinLevel } : {}) });
    }
    return previous;
  }

  async function saveSplit(id: string, split: Split | null) {
    if (split === null) {
      await db.run('DELETE FROM workout_split_labels WHERE session_id = ?', id);
    } else {
      if (!isSplit(split)) throw new Error('Unknown workout split.');
      await db.run(`INSERT INTO workout_split_labels (session_id, split) VALUES (?, ?)
        ON CONFLICT(session_id) DO UPDATE SET split = excluded.split`, id, split);
    }
  }

  async function saveDraft(draft: NonNullable<Awaited<ReturnType<typeof readDraft>>>, now: Date, programId: number, trainingDayId: number, options: WorkoutFinishOptions = {}): Promise<Workout> {
    const completedAt = now.toISOString();
    const durationSeconds = Math.floor(elapsedWorkoutMs(draft, now.getTime()) / 1000);
    const active = await readActiveRoutine();
    const template = active?.unplanned ? undefined : active?.routine;
    const exercises = active ? completedRoutineExercises(active, draft.exercises) : draft.exercises;
    const payload = JSON.stringify(exercises);
    const ratings = workoutCheckIn(options);
    const lightDay = active?.lightDay === true;
    const note = options.note?.trim().slice(0, 1000) || undefined;
    const savedFocus = await readTrainingSetting('draft_training_focus');
    const { split } = focusFromSettings(savedFocus);
    await db.run(`
      INSERT INTO workout_sessions (id, completed_at, training_day, duration_seconds, program_id, training_day_id, sleep_rating, energy_rating, light_day)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, draft.id, completedAt, localDay(now), durationSeconds, programId, trainingDayId, ratings.sleepRating ?? null, ratings.energyRating ?? null, Number(lightDay));
    await db.run(insertExerciseLogs, draft.id, payload);
    await db.run(insertSetEntries, draft.id, payload);
    if (split) await saveSplit(draft.id, split);
    if (template || note) {
      await db.run('INSERT INTO workout_routine_details (session_id, routine_id, routine_name, note) VALUES (?, ?, ?, ?)',
        draft.id, template?.id ?? null, template?.name ?? null, note ?? null);
    }
    if (template && options.updateRoutine && !active?.hasDeletedSet && !lightDay) {
      await writeTrainingSetting('routines', upsertRoutine(await readRoutines(), template));
    }
    if (active) await db.run("DELETE FROM settings WHERE key IN ('active_routine', 'workout_resume')");
    await db.run('DELETE FROM draft_workout WHERE slot = 1');
    if (savedFocus) await db.run("DELETE FROM settings WHERE key = 'draft_training_focus'");
    return { id: draft.id, completedAt, durationSeconds, programId, trainingDayId, exercises, ...ratings, ...(lightDay ? { lightDay } : {}), ...(template ? { routineName: template.name } : {}), ...(note ? { note } : {}), ...(split ? { split } : {}) };
  }

  async function findWorkout(id: string) {
    const rows = await db.all<HistoryRow>(
      workoutDetails(`SELECT ${sessionColumns} FROM workout_sessions AS s WHERE s.id = ?`), id,
    );
    return assembleWorkouts(rows)[0] ?? null;
  }

  async function refreshAssessments(changed: WorkoutCursor) {
    const days = new Set<string>();
    const past: AssessmentWorkout[] = [];
    for (const workout of (await assessmentHistory(clock())).reverse()) {
      const day = workout.localTrainingDay ?? localDay(new Date(workout.completedAt));
      const newDay = !days.has(day);
      days.add(day);
      const previous = workout.assessment;
      if (previous && compareWorkoutOrder(workout, changed) >= 0) {
        workout.assessment = assessWorkout(workout, past, previous.plan, previous.context, days.size, newDay, previous.benchmarkVersion);
        await db.run('UPDATE workout_assessments SET detail = ? WHERE session_id = ?', JSON.stringify(workout.assessment), workout.id);
      }
      past.push(workout);
    }
  }

  async function loadDraftState(): Promise<WorkoutDraft> {
    const row = await readDraft();
    return row ? { exercises: row.exercises, elapsedBeforeMs: row.elapsedBeforeMs, runningSinceMs: row.runningSinceMs } : emptyWorkoutDraft();
  }

  return {
    loadWorkoutContext: () => queued(async () => {
      const row = await db.first<Omit<DraftRow, 'id'> & { routines: string; activeRoutine: string; weeklyRoutine: string }>(`
        SELECT COALESCE(d.exercises, '[]') AS exercises,
          COALESCE(d.elapsed_before_ms, 0) AS elapsedBeforeMs, d.running_since_ms AS runningSinceMs,
          COALESCE((SELECT value FROM settings WHERE key = 'weekly_routine'), '[]') AS weeklyRoutine,
          COALESCE((SELECT value FROM settings WHERE key = 'routines'), '[]') AS routines,
          COALESCE((SELECT value FROM settings WHERE key = 'active_routine'), 'null') AS activeRoutine
        FROM (SELECT 1) singleton LEFT JOIN draft_workout d ON d.slot = 1
      `);
      if (!row) throw new Error('Could not read the workout draft.');
      const draftState: WorkoutDraft = { exercises: JSON.parse(row.exercises), elapsedBeforeMs: row.elapsedBeforeMs, runningSinceMs: row.runningSinceMs };
      const routines: Routine[] = JSON.parse(row.routines);
      const activeRoutine: RoutineSession | null = JSON.parse(row.activeRoutine);
      const resume: WorkoutResume | null = activeRoutine ? JSON.parse(await readTrainingSetting('workout_resume') ?? 'null') : null;
      return { draft: draftState.exercises, draftState, catalog: await listCatalog(), routines, activeRoutine,
        weeklyRoutine: weekSchedule(JSON.parse(row.weeklyRoutine), routines),
        workoutResume: resume?.session === activeRoutine?.startedAt ? resume : null };
    }),

    saveWorkoutResume: (resume: WorkoutResume) => queued(async () => {
      if ((await readActiveRoutine())?.startedAt === resume.session) {
        await writeTrainingSetting('workout_resume', resume);
      }
    }),

    savePendingWorkoutSet: (exerciseId: string, slot: number, input: PendingSetInput, guard: WorkoutLogGuard) => queued(() =>
      inTransaction(db, async () => {
        const active = await readActiveRoutine();
        const { exercises } = await loadDraftState();
        checkWorkoutLogGuard(guard, active?.startedAt, exercises);
        checkOpenRoutineSlot(active, exerciseId, exercises, slot);
        const resume: WorkoutResume | null = JSON.parse(await readTrainingSetting('workout_resume') ?? 'null');
        await writeTrainingSetting('workout_resume', withPendingSetInput(resume, guard.session, `${exerciseId}:${slot}`, input));
      })),

    saveWeeklyRoutine: (week: WeeklyRoutine) => queued(() => inTransaction(db, async () => {
      const schedule = validateWeek(week, await readRoutines());
      await writeTrainingSetting('weekly_routine', schedule);
      return schedule;
    })),

    saveRoutine: (routine: Routine) => queued(() => inTransaction(db, async () => {
      await validateRoutine(routine);
      const routines = upsertRoutine(await readRoutines(), routine);
      await writeTrainingSetting('routines', routines);
      return routines;
    })),

    deleteRoutine: (id: string) => queued(() => inTransaction(db, async () => {
      const routines = (await readRoutines()).filter((routine) => routine.id !== id);
      const week = await readTrainingSetting('weekly_routine');
      if (week) await writeTrainingSetting('weekly_routine', weekSchedule(JSON.parse(week), routines));
      await writeTrainingSetting('routines', routines);
      return routines;
    })),

    startRoutine: (template: Routine, lightDay = false) => queued(() => inTransaction(db, async () => {
      await validateRoutine(template);
      const routine = lightDay ? lightenRoutine(template) : template;
      if ((await readDraft())?.exercises.length || await readActiveRoutine()) throw new Error('Resume the current workout first.');
      const ids = routine.lifts.map(({ exerciseId }) => exerciseId);
      const previous = await routinePrevious(routine, ids);
      const now = clock();
      const pinLevelExerciseIds = (await readAppPreferences()).pinLevelExerciseIds ?? [];
      const history = await assessmentHistory(now, ids);
      const comparable = comparableRoutineHistory(template, history, pinLevelExerciseIds);
      const active = { routine, ...(lightDay ? { lightDay } : {}), startedAt: now.getTime(), previous, pinLevelExerciseIds, recentSets: recentWorkingSets(ids, history),
        plan: resolveRoutinePlan(routine, comparable, pinLevelExerciseIds),
        ...routineProfile(await readProfile()) };
      await db.run("DELETE FROM settings WHERE key = 'draft_training_focus'");
      await writeTrainingSetting('active_routine', active);
      return active;
    })),

    startUnplannedWorkout: () => queued(() => inTransaction(db, async () => {
      const existing = await readActiveRoutine();
      const currentDraft = await loadDraftState();
      if (existing) {
        if (!existing.unplanned) throw new Error('Resume the current routine first.');
        return { active: existing, draft: currentDraft };
      }
      const { active, draft } = createUnplannedWorkout(currentDraft, clock().getTime());
      if (!currentDraft.exercises.length) Object.assign(active, routineProfile(await readProfile()));
      const ids = active.routine.lifts.map(({ exerciseId }) => exerciseId);
      active.previous = await routinePrevious(active.routine, ids);
      active.recentSets = ids.length ? recentWorkingSets(ids, await assessmentHistory(clock(), ids)) : {};
      if (draft.exercises.length) await writeDraft(draft);
      await writeTrainingSetting('active_routine', active);
      return { active, draft };
    })),

    updateActiveRoutine: (routine: Routine) => queued(() => inTransaction(db, async () => {
      const active = await readActiveRoutine();
      if (!active || active.routine.id !== routine.id) throw new Error('The routine changed.');
      await validateRoutine(routine, active.unplanned, active.hasDeletedSet);
      const added = routine.lifts.map(({ exerciseId }) => exerciseId).filter((id) => !Object.hasOwn(active.previous, id));
      const next = { ...active, routine, previous: { ...active.previous, ...await routinePrevious(routine, added) },
        recentSets: { ...active.recentSets, ...(added.length ? recentWorkingSets(added, await assessmentHistory(clock(), added)) : {}) } };
      await writeTrainingSetting('active_routine', next);
      return next;
    })),

    swapActiveRoutineExercise: (from: string, to: string) => queued(() => inTransaction(db, async () => {
      const active = await readActiveRoutine();
      const draft = await loadDraftState();
      const next = swapRoutineExercise(active, draft.exercises, from, to);
      await validateRoutine(next.routine, next.unplanned, next.hasDeletedSet);
      if (!Object.hasOwn(next.previous, to)) {
        next.previous = { ...next.previous, ...await routinePrevious(next.routine, [to]) };
        next.recentSets = { ...next.recentSets, ...recentWorkingSets([to], await assessmentHistory(clock(), [to])) };
      }
      await writeTrainingSetting('active_routine', next);
      return next;
    })),

    getTrainingPlan: () => queued(async (): Promise<PlanContext> => {
      const now = clock();
      const goals = await readMuscleGoals();
      const focus = focusFromSettings(await readTrainingSetting('draft_training_focus'));
      const trained = await readWeeklyCoverageRows(now);
      const recent = await db.all<{ exerciseId: string }>(`
        WITH latest AS (SELECT id, completed_at FROM workout_sessions WHERE completed_at <= ?
          ORDER BY completed_at DESC, id DESC LIMIT 24)
        SELECT l.exercise_id AS exerciseId FROM latest s JOIN exercise_logs l ON l.session_id = s.id
        WHERE EXISTS (SELECT 1 FROM set_entries e WHERE e.session_id = l.session_id
          AND e.exercise_id = l.exercise_id AND e.is_warmup = 0)
        ORDER BY s.completed_at DESC, s.id DESC, l.position
      `, now.toISOString());
      const routines = await db.all<{ split: Split; exerciseId: string }>(`
        WITH labeled AS (
          SELECT r.split, s.id, ROW_NUMBER() OVER (PARTITION BY r.split ORDER BY s.completed_at DESC, s.id DESC) AS rank
          FROM workout_split_labels r JOIN workout_sessions s ON s.id = r.session_id
          WHERE s.completed_at <= ?
        )
        SELECT s.split, l.exercise_id AS exerciseId FROM labeled s JOIN exercise_logs l ON l.session_id = s.id
        WHERE s.rank = 1 AND EXISTS (SELECT 1 FROM set_entries e WHERE e.session_id = l.session_id
          AND e.exercise_id = l.exercise_id AND e.is_warmup = 0)
        ORDER BY l.position
      `, now.toISOString());
      const bySplit: PlanContext['bySplit'] = {};
      for (const { split, exerciseId } of routines) (bySplit[split] ??= []).push(exerciseId);
      return { focus, goals, ...weeklyMuscleProgress(trained, goals, localDay(now)),
        recent: [...new Set(recent.map(({ exerciseId }) => exerciseId))], bySplit };
    }),

    setTrainingFocus: (focus: TrainingFocus) => queued(async () => {
      if (focus.split !== null && !isSplit(focus.split)) throw new Error('Unknown workout split.');
      await writeTrainingSetting('draft_training_focus', focus);
    }),

    setMuscleGoal: (muscle: Muscle, target: number) => queued(() => inTransaction(db, async () => {
      checkFrequency(muscle, target);
      const goals = await readMuscleGoals();
      await writeTrainingSetting('muscle_goals', { ...goals, [muscle]: target });
    })),

    setSavedSplit: (id: string, split: Split | null) => queued(() => inTransaction(db, async () => {
      if (!await db.first('SELECT 1 FROM workout_sessions WHERE id = ?', id)) throw new Error('This workout is no longer available.');
      await saveSplit(id, split);
    })),

    getHomeTrainingHistory: () => queued(async (): Promise<HomeTrainingHistory> => {
      const now = clock();
      const weekStart = localDay(new Date(weekBoundaries(now).start));
      const weeklySets = await db.all<{ day: string; sessionId: string; seconds: number } & ({ exerciseId: null } | {
        exerciseId: string; reps: number; weightKg: number; bodyweightKg: number | null; pinLevel: number | null;
      })>(`
        SELECT s.id AS sessionId, s.duration_seconds AS seconds, s.training_day AS day, e.exercise_id AS exerciseId, e.reps, e.weight_kg AS weightKg,
          e.bodyweight_kg AS bodyweightKg, e.pin_level AS pinLevel
        FROM workout_sessions s
        LEFT JOIN set_entries e ON e.session_id = s.id AND e.is_warmup = 0
        WHERE s.training_day BETWEEN ? AND ? AND s.completed_at <= ? ORDER BY s.training_day
      `, weekStart, localDay(now), now.toISOString());
      const latest = await db.first<Omit<NonNullable<HomeTrainingHistory['latest']>, 'routineName'> & { routineName: string | null }>(`
        SELECT s.training_day AS day, rd.routine_name AS routineName,
          (SELECT COUNT(*) FROM set_entries e WHERE e.session_id = s.id) AS totalSets,
          (SELECT l.exercise_id FROM exercise_logs l
           WHERE l.session_id = s.id ORDER BY l.position LIMIT 1) AS exerciseId
        FROM workout_sessions s
        LEFT JOIN workout_routine_details rd ON rd.session_id = s.id
        WHERE s.completed_at <= ?
        ORDER BY s.completed_at DESC, s.id DESC LIMIT 1
      `, now.toISOString());
      const trainingDays = [...new Set(weeklySets.map(({ day }) => day))];
      let workingSets = 0;
      let volumeKg = 0;
      for (const entry of weeklySets) {
        if (entry.exerciseId === null) continue;
        const { exerciseId, reps, weightKg, bodyweightKg, pinLevel } = entry;
        workingSets++;
        volumeKg += workingSetVolume(exerciseId, { reps, weightKg, bodyweightKg: bodyweightKg ?? undefined,
          pinLevel: pinLevel ?? undefined }, recapPinKgPerLevel);
      }
      const durations = new Map(weeklySets.map(row => [row.sessionId, row.seconds]));
      const durationSeconds = [...durations.values()].reduce((sum, seconds) => sum + seconds, 0);
      const totals = { weekStart, trainingDays, workingSets, volumeKg, ...(durationSeconds && { durationSeconds }),
        ...(weeklySets.some(row => row.exerciseId && row.pinLevel != null) && { estimatedVolume: true as const }) };
      if (!latest) return { ...totals, latest };
      const { routineName, ...workout } = latest;
      return { ...totals, latest: { ...workout, ...(routineName ? { routineName } : {}) } };
    }),

    getHistoryMonth: (month: string) => queued(async () => {
      const result = await readHistoryMonthDays(db, `${month}-01`, `${shiftMonth(month, 1)}-01`);
      return result.days;
    }),

    getHistoryMonthOverview: (month: string) => queued(async (): Promise<HistoryMonth> => {
      const start = `${month}-01`;
      const end = `${shiftMonth(month, 1)}-01`;
      const result = await readHistoryMonthDays(db, start, end);
      if (!result.workouts) return { ...result, workingSets: 0, volumeKg: 0 };
      const sets = await db.all<{
        exerciseId: string; reps: number; weightKg: number; bodyweightKg: number | null; pinLevel: number | null;
      }>(`
        SELECT e.exercise_id AS exerciseId, e.reps, e.weight_kg AS weightKg,
          e.bodyweight_kg AS bodyweightKg, e.pin_level AS pinLevel
        FROM workout_sessions s JOIN set_entries e ON e.session_id = s.id
        WHERE s.training_day >= ? AND s.training_day < ? AND e.is_warmup = 0
      `, start, end);
      const volumeKg = sets.reduce((total, { exerciseId, reps, weightKg, bodyweightKg, pinLevel }) =>
        total + workingSetVolume(exerciseId, { reps, weightKg, bodyweightKg: bodyweightKg ?? undefined,
          pinLevel: pinLevel ?? undefined }, recapPinKgPerLevel), 0);
      return { ...result, workingSets: sets.length, volumeKg,
        ...(sets.some(({ pinLevel }) => pinLevel !== null) ? { estimatedVolume: true as const } : {}) };
    }),

    getWorkingSetCounts: (...range: [start: string, end: string] | []) => queued(() =>
      db.all<Pick<HistoryLift, 'exerciseId' | 'workingSets'>>(`
        SELECT e.exercise_id AS exerciseId, COUNT(*) AS workingSets
        FROM set_entries e
        ${range.length ? 'JOIN workout_sessions s ON s.id = e.session_id WHERE s.training_day BETWEEN ? AND ? AND' : 'WHERE'}
        e.is_warmup = 0
        GROUP BY e.exercise_id
      `, ...range)),

    getHistoryDay: (day: string) => queued(async (): Promise<HistorySession[]> => {
      const rows = await db.all<Omit<HistorySession, 'lifts' | 'rank'> & {
        split: Split | null; grade: NonNullable<HistorySession['rank']>['grade']; legacy: number; recordCount: number | null;
        exerciseId: string | null; totalSets: number | null; workingSets: number | null; weightKg: number | null; reps: number | null; pinLevel: number | null;
      }>(`
        WITH selected AS MATERIALIZED (
          SELECT id, completed_at, duration_seconds FROM workout_sessions WHERE training_day = ?
        ), ranked AS (
          SELECT e.session_id, e.exercise_id, e.reps, e.weight_kg AS weightKg, e.pin_level AS pinLevel, e.is_warmup,
            MAX(e.logged_at_ms) OVER (PARTITION BY e.session_id, e.exercise_id) AS finishedAt,
            COUNT(*) OVER (PARTITION BY e.session_id, e.exercise_id) AS totalSets,
            SUM(e.is_warmup = 0) OVER (PARTITION BY e.session_id, e.exercise_id) AS workingSets,
            ROW_NUMBER() OVER (PARTITION BY e.session_id, e.exercise_id
              ORDER BY e.is_warmup, CASE WHEN e.weight_kg > 0 THEN ${strengthScore} END DESC,
                e.weight_kg DESC, e.pin_level DESC, e.reps DESC, e.position) AS rank
          FROM selected s JOIN set_entries e ON e.session_id = s.id
        )
        SELECT s.id, s.completed_at AS completedAt, s.duration_seconds AS durationSeconds,
          CASE WHEN a.detail IS NOT NULL THEN json_extract(a.detail, '$.grade') ELSE r.grade END AS grade,
          COALESCE(json_extract(a.detail, '$.recordCount'), r.record_count) AS recordCount,
          (a.detail IS NULL AND r.grade IS NOT NULL) AS legacy, sl.split, rd.routine_name AS routineName,
          l.exercise_id AS exerciseId, selectedSet.totalSets, selectedSet.workingSets,
          CASE WHEN selectedSet.is_warmup = 0 THEN selectedSet.weightKg END AS weightKg,
          CASE WHEN selectedSet.is_warmup = 0 THEN selectedSet.reps END AS reps,
          CASE WHEN selectedSet.is_warmup = 0 THEN selectedSet.pinLevel END AS pinLevel
        FROM selected s LEFT JOIN workout_rank_results r ON r.session_id = s.id
        LEFT JOIN workout_assessments a ON a.session_id = s.id
        LEFT JOIN workout_split_labels sl ON sl.session_id = s.id
        LEFT JOIN workout_routine_details rd ON rd.session_id = s.id
        LEFT JOIN exercise_logs l ON l.session_id = s.id
        LEFT JOIN ranked selectedSet ON selectedSet.session_id = l.session_id
          AND selectedSet.exercise_id = l.exercise_id AND selectedSet.rank = 1
        ORDER BY s.completed_at DESC, s.id DESC, selectedSet.finishedAt IS NULL, selectedSet.finishedAt, l.position
      `, day);
      const sessions = new Map<string, HistorySession>();
      for (const { exerciseId, totalSets, workingSets, reps, weightKg, pinLevel, grade, legacy, recordCount, split, routineName, ...session } of rows) {
        let entry = sessions.get(session.id);
        if (!entry) {
          entry = { ...session, lifts: [], ...(routineName ? { routineName } : {}), ...(split ? { split } : {}), ...(grade || recordCount ? { rank: { grade, recordCount: recordCount ?? 0, ...(legacy ? { legacy: true } : {}) } } : {}) };
          sessions.set(session.id, entry);
        }
        if (exerciseId !== null) entry.lifts.push({
          exerciseId,
          totalSets: totalSets ?? 0, workingSets: workingSets ?? 0,
          highlight: reps === null || weightKg === null ? null : { reps, weightKg, ...(pinLevel != null ? { pinLevel } : {}) },
        });
      }
      return [...sessions.values()];
    }),

    getHistoryWorkout: (id: string) => queued(async (): Promise<HistoryWorkout | null> => {
      const rows = await db.all<HistoryRow & { detail: string | null; assessmentJson: string | null }>(workoutDetails(`
        SELECT ${sessionColumns},
          (SELECT detail FROM workout_rank_results WHERE session_id = s.id) AS detail,
          (SELECT detail FROM workout_assessments WHERE session_id = s.id) AS assessmentJson
        FROM workout_sessions AS s WHERE s.id = ?
      `), id);
      if (!rows.length) return null;
      const { detail, assessmentJson } = rows[0];
      const [workout] = assembleWorkouts(rows.map(({ detail: _detail, assessmentJson: _assessment, ...row }) => row));
      return { workout, rank: detail !== null ? JSON.parse(detail) as RankedDetail : null,
        assessment: assessmentJson ? JSON.parse(assessmentJson) as SessionAssessment : undefined, reconstructed: false };
    }),

    getHistoryWorkoutPp: (id: string) => queued(async () => {
      const workout = await findWorkout(id);
      if (!workout) return null;
      const timing = await db.first<{ day: string }>('SELECT training_day AS day FROM workout_sessions WHERE id = ?', id);
      if (!timing) return null;
      const current = workoutStrengthRows(timing.day, workout.exercises);
      if (!current.length) return { pp: 0, gains: [] };
      const before = await readExerciseDayStrength(db, { day: timing.day, completedAt: workout.completedAt, id });
      const { gains } = workoutMuscleProgress(before, current);
      return { pp: gains.reduce((total, gain) => total + gain.pp, 0), gains };
    }),

    loadWorkoutLog: () => queued(async () => {
      const draft = await readDraft();
      const history = await readWorkoutPage({});
      return { draft: draft?.exercises ?? [], ...history, catalog: await listCatalog() };
    }),

    getDraft: () => queued(loadDraftState),

    addSet(exerciseId: string, set: WorkoutSet, captureTime = false, guard?: WorkoutLogGuard) {
      return updateDraft(async (draft) => {
        checkWorkoutSet(set);
        const exercise = await db.first('SELECT 1 FROM exercises WHERE id = ?', exerciseId);
        if (!exercise) throw new Error('Exercise not found.');
        const now = clock().getTime();
        const canStart = !draft.exercises.length || (captureTime && draft.runningSinceMs === null && !draft.elapsedBeforeMs
          && !draft.exercises.some((lift) => lift.sets.some((entry) => entry.loggedAtMs !== undefined)));
        const active = await readActiveRoutine();
        if (guard) checkWorkoutLogGuard(guard, active?.startedAt, draft.exercises);
        if (set.routineSlot !== undefined) {
          checkOpenRoutineSlot(active, exerciseId, draft.exercises, set.routineSlot);
        }
        if (canStart) draft.runningSinceMs = active?.startedAt ?? now;
        const bodyweightKg = set.bodyweightKg ?? (active ? active.bodyweightKg : (await readProfile()).bodyweightKg);
        const record = { ...set, ...(bodyweightKg ? { bodyweightKg } : {}), ...(captureTime ? { loggedAtMs: now } : {}) };
        const entry = draft.exercises.find((item) => item.exerciseId === exerciseId);
        if (entry) entry.sets.push(record);
        else draft.exercises.push({ exerciseId, sets: [record] });
        if (guard) {
          const resume: WorkoutResume | null = JSON.parse(await readTrainingSetting('workout_resume') ?? 'null');
          if (resume?.session === guard.session) {
            delete resume.values[`${exerciseId}:${set.routineSlot}`];
            await writeTrainingSetting('workout_resume', resume);
          }
        }
      });
    },

    removeSet(exerciseId: string, index: number) {
      return updateDraft((draft) => {
        const position = draft.exercises.findIndex((item) => item.exerciseId === exerciseId);
        if (position < 0 || !Number.isInteger(index) || index < 0) return;
        const entry = draft.exercises[position];
        if (index >= entry.sets.length) return;
        entry.sets.splice(index, 1);
        if (!entry.sets.length) draft.exercises.splice(position, 1);
      });
    },

    removeSlot: (exerciseId: string, slot: number) => queued(() => inTransaction(db, async () => {
      const active = await readActiveRoutine();
      if (!active) throw new Error('No active workout.');
      const draft = await loadDraftState();
      const next = removeRoutineSlot(active, draft.exercises, exerciseId, slot);
      if (!draft.exercises.length) {
        draft.runningSinceMs = null;
        draft.elapsedBeforeMs = 0;
      }
      await writeDraft(draft);
      await writeTrainingSetting('active_routine', next);
      return { active: next, draft };
    })),

    restoreSet: (exerciseId: string, index: number, set: WorkoutSet) => updateDraft(async (draft) => {
      const active = await readActiveRoutine();
      if (!active) throw new Error('No active workout.');
      restoreRoutineSet(active, draft.exercises, exerciseId, index, set);
      if (draft.runningSinceMs === null && !draft.elapsedBeforeMs) draft.runningSinceMs = active.startedAt;
    }),

    pauseTimer: () => updateDraft((draft) => {
      if (draft.runningSinceMs === null) return;
      draft.elapsedBeforeMs = elapsedWorkoutMs(draft, clock().getTime());
      draft.runningSinceMs = null;
    }),

    resumeTimer: () => updateDraft((draft) => {
      if (draft.exercises.length && draft.runningSinceMs === null) draft.runningSinceMs = clock().getTime();
    }),

    discardDraft: () => queued(() => inTransaction(db, async () => {
      await db.run("DELETE FROM settings WHERE key IN ('draft_training_focus', 'active_routine', 'workout_resume')");
      return db.run('DELETE FROM draft_workout WHERE slot = 1');
    })),

    finishDraft: ({ programId = 0, trainingDayId = 0 } = {}) => queued(() => inTransaction(db, async () => {
      const draft = await readDraft();
      if (!draft?.exercises.length) throw new Error('There is no workout to finish.');
      if (!Number.isSafeInteger(programId) || programId < 0 || !Number.isSafeInteger(trainingDayId) || trainingDayId < 0) {
        throw new RangeError('Program and training day IDs must be non-negative integers.');
      }
      return saveDraft(draft, clock(), programId, trainingDayId);
    })),

    getAppPreferences: () => queued(readAppPreferences),

    saveAppPreferences: (preferences: AppPreferences) => queued(() =>
      writeTrainingSetting('app_preferences', preferences)),

    getProfile: () => queued(readProfile),

    changeProfile: (action: ProfileAction) => queued(() => inTransaction(db, async () => {
      const profile = updateProfile(await readProfile(), action, clock());
      await writeTrainingSetting('local_profile', profile);
      return profile;
    })),

    getTrainingProfile: () => queued(async () => {
      const now = clock();
      const { count } = await readTrainingDays(db, now);
      const history = await assessmentHistory(now);
      return {
        training: trainingLevel(count),
        badges: badgesFromHistory(history),
        legacyBadges: badgesFromHistory(history, legacyBenchmarkVersion),
        summary: summarizeProfileWorkouts(history),
        lifts: profileLiftHistory(history),
      };
    }),

    getStrengthProgress: () => queued(async () => muscleStrengthProgress(await readExerciseDayStrength(db, clock()))),

    getMuscleCareer: () => queued(async () => {
      const now = clock();
      const { pp, rank } = muscleStrengthProgress(await readExerciseDayStrength(db, now));
      const { count } = await readTrainingDays(db, now);
      return { pp, rank, training: trainingLevel(count) };
    }),

    getCareerRank: () => queued(async () => {
      const now = clock();
      const history = await readRankHistory(db, now);
      const { count } = await readTrainingDays(db, now);
      return careerRank(history, count);
    }),

    previewLiftResult: (exerciseId: string) => queued(async () => {
      const draft = await readDraft();
      const exercise = draft?.exercises.find((item) => item.exerciseId === exerciseId);
      if (!exercise) return null;
      const [history] = await readRankHistory(db, clock(), [exerciseId]);
      return rankLift(exercise, history);
    }),

    finishRankedWorkout: (options: WorkoutFinishOptions = {}) => queued(() => inTransaction(db, async (): Promise<SessionResult> => {
      const draft = await readDraft();
      if (!draft?.exercises.length) throw new Error('There is no workout to finish.');
      const now = clock();
      const history = await assessmentHistory(now, draft.exercises.map(({ exerciseId }) => exerciseId));
      const { count, hasToday } = await readTrainingDays(db, now);
      const active = await readActiveRoutine();
      const context = active ? active.strengthContext : profileContext(await readProfile());
      const workout = await saveDraft(draft, now, 0, 0, options);
      const assessment = assessWorkout(workout, history, sessionPlan(active, workout.exercises, (await readAppPreferences()).pinLevelExerciseIds), context, count + Number(!hasToday), !hasToday);
      const goals = await readMuscleGoals();
      const trained = await readWeeklyCoverageRows(now, workout.id);
      const gains = muscleGoalGains(trained.filter((row) => !row.fromWorkout), trained.filter((row) => row.fromWorkout), goals);
      await db.run('INSERT INTO workout_assessments (session_id, detail) VALUES (?, ?)', workout.id, JSON.stringify({ ...assessment, muscleGoalGains: gains }));
      return { ...assessment, workout, muscleGoalGains: gains };
    })),

    listCheckInWorkouts: (from: Date, through: Date) => queued(async () => assembleWorkouts(await db.all<HistoryRow>(
      workoutDetails(`SELECT ${sessionColumns}, s.training_day AS localTrainingDay FROM workout_sessions AS s
        WHERE s.completed_at BETWEEN ? AND ? AND s.light_day = 0`), from.toISOString(), through.toISOString(),
    ))),
    listRatedWorkouts: (fromDay: string, through: Date) => queued(async (): Promise<WorkoutCheckInSummary[]> => {
      const rows = await db.all<Omit<WorkoutCheckInSummary, 'sleepRating' | 'energyRating' | 'lightDay'> & {
        sleepRating: number | null; energyRating: number | null; lightDay: number;
      }>(`
        SELECT s.id, s.completed_at AS completedAt, s.training_day AS localTrainingDay,
          COALESCE(rd.routine_name, '') AS routineName, s.light_day AS lightDay,
          s.sleep_rating AS sleepRating, s.energy_rating AS energyRating
        FROM workout_sessions s LEFT JOIN workout_routine_details rd ON rd.session_id = s.id
        WHERE s.training_day >= ? AND s.completed_at <= ?
          AND (s.sleep_rating IS NOT NULL OR s.energy_rating IS NOT NULL)
        ORDER BY s.completed_at DESC, s.id DESC
      `, fromDay, through.toISOString());
      return rows.map(({ sleepRating, energyRating, lightDay, ...workout }) => ({
        ...workout, ...workoutCheckIn({ sleepRating, energyRating }), ...(lightDay ? { lightDay: true } : {}),
      }));
    }),
    listWorkouts: (options: PageOptions = {}) => queued(() => readWorkoutPage(options)),
    getLatestWorkout: () => queued(async () => (await readWorkoutPage({ limit: 1 })).workouts[0] ?? null),
    getWorkout: (id: string) => queued(() => findWorkout(id)),

    getWorkoutSummaries: (options: PageOptions = {}) => queued(async () => {
      const page = historyPage(options);
      const rows = await db.all<Session & { exerciseNames: string; totalSets: number }>(`
        WITH page AS (${page.sql})
        SELECT page.*, (
          SELECT json_group_array(name)
          FROM (SELECT x.name FROM exercise_logs l JOIN exercises x ON x.id = l.exercise_id
            WHERE l.session_id = page.id ORDER BY l.position)
        ) AS exerciseNames, (
          SELECT COUNT(*) FROM set_entries WHERE session_id = page.id
        ) AS totalSets
        FROM page ORDER BY completedAt DESC, id DESC
      `, ...page.params);
      const { shown, nextCursor } = takePage(rows, page.limit);
      return {
        summaries: shown.map((row) => ({ ...row, exerciseNames: JSON.parse(row.exerciseNames) as string[] })),
        nextCursor,
      };
    }),

    updateWorkout: (id: string, exercises: WorkoutExercise[], expected: WorkoutExercise[]) => queued(() => inTransaction(db, async () => {
      const current = await findWorkout(id);
      if (!current) throw new Error('This workout is no longer available.');
      if (!sameWorkoutExercises(current.exercises, expected)) {
        throw new Error('This workout changed. Close the editor and reopen it.');
      }
      const allowed = new Set((await db.all<{ id: string }>('SELECT id FROM exercises')).map((row) => row.id));
      checkWorkoutExercises(exercises, allowed);
      if (sameWorkoutExercises(current.exercises, exercises)) return;
      const payload = JSON.stringify(exercises);
      await db.run('DELETE FROM exercise_logs WHERE session_id = ?', id);
      await db.run(insertExerciseLogs, id, payload);
      await db.run(insertSetEntries, id, payload);
      await refreshAssessments(current);
    })),

    deleteWorkout: (id: string) => queued(() => inTransaction(db, async () => {
      const current = await findWorkout(id);
      const result = await db.run('DELETE FROM workout_sessions WHERE id = ?', id);
      if (current && result.changes) await refreshAssessments(current);
      return result;
    })),

    listExercises: () => queued(listCatalog),
    getExercise: (id: string) => queued(async () => exerciseModel(await db.first<ExerciseRow>(
      `SELECT ${exerciseColumns} FROM exercises WHERE id = ?`, id,
    ))),
    getExerciseByName: (name: string) => queued(async () => exerciseModel(await db.first<ExerciseRow>(
      `SELECT ${exerciseColumns} FROM exercises WHERE name = ?`, name.trim(),
    ))),

    saveNamedMachine: (baseId: string, designation: string) => queued(async () => {
      const machine = namedMachine(baseId, designation);
      await db.run(`INSERT INTO exercises (id, name, muscle_group, sub_target) VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING`, machine.id, machine.name, machine.muscleGroup, machine.subTarget);
      const stored = exerciseModel(await db.first<ExerciseRow>(`SELECT ${exerciseColumns} FROM exercises WHERE id = ?`, machine.id));
      if (!stored) throw new Error('Could not save the machine.');
      return stored;
    }),

    addExercise: (input: ExerciseInput) => queued(async () => {
      const exercise = exerciseModel(await db.first<ExerciseRow>(`
        INSERT INTO exercises (name, muscle_group, sub_target) VALUES (?, ?, ?) RETURNING ${exerciseColumns}
      `, ...cleanExercise(input)));
      if (!exercise) throw new Error('Could not create the exercise.');
      return exercise;
    }),

    updateExercise: (id: string, input: ExerciseInput) => queued(async () => exerciseModel(await db.first<ExerciseRow>(`
      UPDATE exercises SET name = ?, muscle_group = ?, sub_target = ? WHERE id = ? RETURNING ${exerciseColumns}
    `, ...cleanExercise(input), id))),

    countExerciseUses: (id: string) => queued(async () => {
      const row = await db.first<{ count: number }>('SELECT COUNT(*) AS count FROM exercise_logs WHERE exercise_id = ?', id);
      return row?.count ?? 0;
    }),

    deleteExercise: (id: string) => queued(() => inTransaction(db, async () => {
      const draftUse = await db.first(`
        SELECT 1 FROM draft_workout, json_each(draft_workout.exercises)
        WHERE json_extract(value, '$.exerciseId') = ? LIMIT 1
      `, id);
      if (draftUse) throw new Error('That exercise is in the current draft.');
      return db.run('DELETE FROM exercises WHERE id = ?', id);
    })),

    getWeeklyGoal: () => queued(async () => (await readWeeklyWorkouts()).goal),

    setWeeklyGoal: (goal: number) => queued(() => inTransaction(db, async () => {
      const { initialGoal, goals } = await readWeeklyWorkoutGoals();
      await writeTrainingSetting('weekly_workout_goals', scheduleWorkoutGoal(clock(), goals, goal, initialGoal));
    })),

    getWeeklyWorkouts: () => queued(readWeeklyWorkouts),

    getWeeklyStreak: () => queued(async () => {
      const { goal, streak, thisWeek } = await readWeeklyWorkouts();
      return { goal, streak, thisWeek };
    }),

    getLiftPerformance: (exerciseId: string, metric: LiftMetric, range: LiftRange, focusId?: string) => queued(async (): Promise<LiftPerformance> => {
      const now = clock();
      const start = liftRangeStart(now, range);
      const value = metric === 'pin' ? `e.pin_level * (${pinScoreRepScale}.0 + e.reps) / ${pinScoreRepScale}`
        : metric === 'strength' ? strengthScore : metric === 'reps' ? 'e.reps' : 'e.weight_kg';
      const rows = await db.all<Omit<LiftPerformancePoint, 'pinLevel'> & { sessionCount: number; pinLevel: number | null }>(`
        WITH ranked AS (
          SELECT s.id, s.completed_at AS completedAt, s.training_day AS day,
            e.weight_kg AS weightKg, e.pin_level AS pinLevel, e.reps, ${value} AS value,
            ROW_NUMBER() OVER (PARTITION BY s.id ORDER BY ${value} DESC, ${metric === 'pin' ? 'e.reps DESC,' : ''} e.position) AS best
          FROM exercise_logs l JOIN workout_sessions s ON s.id = l.session_id
          JOIN set_entries e ON e.session_id = l.session_id AND e.exercise_id = l.exercise_id
          WHERE l.exercise_id = ? AND s.completed_at <= ?
            ${start ? 'AND s.completed_at >= ?' : ''}
            AND e.is_warmup = 0
            ${metric === 'pin' ? 'AND e.pin_level IS NOT NULL' : metric === 'reps' ? 'AND e.pin_level IS NULL' : 'AND e.weight_kg > 0'}
            ${metric === 'strength' ? 'AND e.reps <= 10' : ''}
        ), ordered AS (
          SELECT id, completedAt, day, weightKg, pinLevel, reps, value,
            ROW_NUMBER() OVER (ORDER BY completedAt, id) AS position,
            COUNT(*) OVER () AS sessionCount
          FROM ranked WHERE best = 1
        )
        SELECT id, completedAt, day, weightKg, pinLevel, reps, value, sessionCount
        FROM ordered
        WHERE id = ? OR sessionCount <= ${liftPlotSlots + 1} OR position = 1 OR position >= sessionCount - 1
          OR (position - 1) * ${liftPlotSlots - 1} / (sessionCount - 1)
            > (position - 2) * ${liftPlotSlots - 1} / (sessionCount - 1)
        ORDER BY position
      `, exerciseId, now.toISOString(), ...(start ? [start] : []), focusId ?? null);
      return { sessionCount: rows[0]?.sessionCount ?? 0, points: rows.map(({ sessionCount: _, pinLevel, ...point }) => ({ ...point, ...(pinLevel != null ? { pinLevel } : {}) })) };
    }),

    getExerciseRecords: (id: string) => queued(async () => exerciseRecords(id, await assessmentHistory(clock(), [id]))),

    getLiftRecords: (exerciseId: string) => queued(async (): Promise<LiftRecords> => {
      const records = await db.first<LiftRecords>(`
        SELECT MAX(${strengthScore}) AS bestEstimate, MAX(e.weight_kg) AS heaviestWeight
        FROM exercise_logs l JOIN workout_sessions s ON s.id = l.session_id
        JOIN set_entries e ON e.session_id = l.session_id AND e.exercise_id = l.exercise_id
        WHERE l.exercise_id = ? AND s.completed_at <= ? AND e.is_warmup = 0 AND e.weight_kg > 0
      `, exerciseId, clock().toISOString());
      const pins = await db.all<{ pinLevel: number; reps: number }>(`
        SELECT e.pin_level AS pinLevel, MAX(e.reps) AS reps
        FROM set_entries e JOIN workout_sessions s ON s.id = e.session_id
        WHERE e.exercise_id = ? AND s.completed_at <= ? AND e.is_warmup = 0 AND e.pin_level IS NOT NULL
        GROUP BY e.pin_level
      `, exerciseId, clock().toISOString());
      return { ...(records ?? { bestEstimate: null, heaviestWeight: null }),
        ...(pins.length ? { bestRepsByPin: Object.fromEntries(pins.map(({ pinLevel, reps }) => [pinLevel, reps])) } : {}) };
    }),

    getLiftTrend: (exerciseId: string) => queued(() => db.all<LiftTrendPoint>(`
      WITH recent AS MATERIALIZED (
        SELECT s.id, s.completed_at AS completedAt, s.training_day AS day
        FROM exercise_logs l JOIN workout_sessions s ON s.id = l.session_id
        WHERE l.exercise_id = ? AND s.completed_at <= ? AND EXISTS (
          SELECT 1 FROM set_entries e
          WHERE e.session_id = s.id AND e.exercise_id = l.exercise_id
            AND e.is_warmup = 0 AND e.weight_kg > 0 AND e.reps <= 10
        )
        ORDER BY s.completed_at DESC, s.id DESC LIMIT ?
      ), best AS (
        SELECT recent.*, e.weight_kg AS weightKg, e.reps, ${strengthScore} AS estimate,
          ROW_NUMBER() OVER (PARTITION BY recent.id ORDER BY ${strengthScore} DESC, e.position) AS rank
        FROM recent JOIN set_entries e ON e.session_id = recent.id
        WHERE e.exercise_id = ? AND e.is_warmup = 0 AND e.weight_kg > 0 AND e.reps <= 10
      )
      SELECT id, completedAt, day, weightKg, reps, estimate FROM best
      WHERE rank = 1 ORDER BY completedAt, id
    `, exerciseId, clock().toISOString(), liftTrendLimit, exerciseId)),

    getExerciseBaseline: (exerciseId: string) => queued(async (): Promise<ExerciseBaseline | null> => {
      const rows = await db.all<WorkoutSet & { completedAt: string }>(`
        WITH previous AS (
          SELECT s.id, s.completed_at AS completedAt
          FROM exercise_logs l
          JOIN workout_sessions s ON s.id = l.session_id
          WHERE l.exercise_id = ? AND EXISTS (
            SELECT 1 FROM set_entries w WHERE w.session_id = s.id AND w.exercise_id = l.exercise_id AND w.is_warmup = 0
          )
          ORDER BY s.completed_at DESC, s.id DESC LIMIT 1
        )
        SELECT previous.completedAt, e.reps, e.weight_kg AS weightKg
        FROM previous JOIN set_entries e ON e.session_id = previous.id
        WHERE e.exercise_id = ? AND e.is_warmup = 0 ORDER BY e.position
      `, exerciseId, exerciseId);
      return rows.length ? {
        completedAt: rows[0].completedAt,
        sets: rows.map(({ reps, weightKg }) => ({ reps, weightKg })),
      } : null;
    }),

    getWeeklyProgress: () => queued(async () => {
      const { start, prior, through } = weekBoundaries(clock());
      const changes = await db.all<StrengthChange>(`
        SELECT e.exercise_id AS exerciseId,
          MAX(CASE WHEN s.completed_at < ? THEN ${strengthScore} END) AS previous,
          MAX(CASE WHEN s.completed_at >= ? THEN ${strengthScore} END) AS current
        FROM workout_sessions s JOIN set_entries e ON e.session_id = s.id
        WHERE s.completed_at >= ? AND s.completed_at <= ? AND e.is_warmup = 0
            AND e.weight_kg > 0 AND e.reps <= 10
        GROUP BY e.exercise_id
      `, start, start, prior, through);
      const records: StrengthRecord[] = [];
      for (const kind of ['strength', 'weight'] as const) {
        const rows = await db.all<Omit<StrengthRecord, 'kind'>>(
          recentRecords(kind === 'strength' ? strengthScore : 'e.weight_kg', true), start, through, start,
        );
        records.push(...rows.map((row) => ({ ...row, kind })));
      }
      return weeklyProgress(changes, records);
    }),

    getRecentPersonalRecords: (daysBack = 7) => queued(() => {
      if (!Number.isSafeInteger(daysBack) || daysBack < 0) throw new RangeError('Use a non-negative day count.');
      const now = clock();
      const cutoff = dateAtOffset(now, -daysBack).toISOString();
      return db.all<WorkoutSet & { sessionId: string; completedAt: string; exerciseId: string; exerciseName: string }>(
        recentRecords('e.weight_kg'), cutoff, now.toISOString(), cutoff,
      );
    }),
  };
}

export type WorkoutRepository = Awaited<ReturnType<typeof createWorkoutRepository>>;
