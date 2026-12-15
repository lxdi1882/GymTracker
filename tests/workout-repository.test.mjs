import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { elapsedWorkoutMs, formatElapsed, formatSessionMinutes, lastTimedSet, loggedSetGaps, workingVolume } from '../src/workout.ts';
import { createWorkoutRepository } from '../src/storage/workout-repository.ts';
import { nextWorkoutSetSlot, normalizeSetFieldEntry, parseWorkoutSetInput, startingInput, stepSetField } from '../src/workout-set-input.ts';
import { assessWorkout, benchmarkVersion, legacyBenchmarkVersion } from '../src/ranking/workout-results.ts';

const squat = 'barbell-squat';
const deadlift = 'deadlift';
const set = (weightKg, reps = 5) => ({ weightKg, reps });
const at = (day, hour = 12) => new Date(2026, 10, day, hour);

function adapter(db) {
  const reads = [];
  const writes = [];
  return {
    reads,
    writes,
    exec: async (sql) => db.exec(sql),
    run: async (sql, ...params) => {
      writes.push(sql);
      return db.prepare(sql).run(...params);
    },
    first: async (sql, ...params) => {
      reads.push({ sql, params });
      return db.prepare(sql).get(...params) ?? null;
    },
    all: async (sql, ...params) => {
      reads.push({ sql, params });
      return db.prepare(sql).all(...params);
    },
  };
}

async function sandbox(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let now = at(22);
  const sql = adapter(db);
  const store = await createWorkoutRepository(sql, () => now);
  return { db, sql, store, setNow: (time) => { now = time; } };
}

test('app preferences persist separately from the existing profile and workout draft', async (t) => {
  const { sql, store } = await sandbox(t);
  assert.deepEqual(await store.getAppPreferences(), {
    theme: 'system', weightUnit: 'kg', reduceMotion: false, workoutHeatmapFullColorSets: 3, restTimerSeconds: 0,
  });

  const preferences = {
    theme: 'catppuccin-mocha', weightUnit: 'lb', reduceMotion: true,
    workoutHeatmapFullColorSets: 2, restTimerSeconds: 90,
    workoutNotification: true, restTimerSound: true, muteSounds: true,
    restTimerByExercise: { [squat]: 275, 'barbell-bench-press': 0 }, pinnedGraphExerciseIds: [squat],
  };
  await store.changeProfile({ type: 'haptics', enabled: false });
  await store.addSet(squat, set(25));
  await store.saveAppPreferences(preferences);

  const reopened = await createWorkoutRepository(sql);
  assert.deepEqual(await reopened.getAppPreferences(), preferences);
  assert.equal((await reopened.getProfile()).haptics, false);
  assert.deepEqual((await reopened.loadWorkoutLog()).draft, [{ exerciseId: squat, sets: [set(25)] }]);
});

test('notification logging advances through open sets and rejects a repeated action', async (t) => {
  const { store } = await sandbox(t);
  const routine = { id: 'notification-order', name: 'Notification workout', lifts: [
    { exerciseId: squat, setCount: 2, targets: [{ weightKg: 60, minReps: 8 }, { weightKg: 60, minReps: 8 }] },
    { exerciseId: deadlift, setCount: 1 },
  ] };
  const active = await store.startRoutine(routine);
  const initial = nextWorkoutSetSlot(active, [], []);
  assert.equal(initial.exerciseId, squat);
  const guard = { session: active.startedAt, lastSetAt: null, setCount: 0 };
  const suggested = startingInput(initial, 'kg');
  const edited = { ...suggested, weight: stepSetField(suggested.weight, 'weight', 'kg', false, 1),
    reps: stepSetField(suggested.reps, 'reps', 'kg', false, -1) };
  assert.equal(stepSetField('135', 'weight', 'lb', false, 1), '140');
  assert.equal(stepSetField('3', 'weight', 'kg', true, 1), '4');
  assert.equal(stepSetField('1', 'reps', 'kg', false, -1), '1');
  assert.equal(normalizeSetFieldEntry('62,5', 'weight', false), '62.5');
  assert.equal(normalizeSetFieldEntry('0', 'weight', false), '0');
  assert.equal(normalizeSetFieldEntry('8.5', 'reps', false), undefined);
  assert.equal(normalizeSetFieldEntry('0', 'weight', true), undefined);
  await store.saveWorkoutResume({ session: active.startedAt, offset: 120, exerciseId: deadlift, values: {} });
  await store.savePendingWorkoutSet(squat, 0, edited, guard);
  assert.deepEqual((await store.loadWorkoutContext()).workoutResume, {
    session: active.startedAt, offset: 120, exerciseId: deadlift, values: { [squat + ':0']: JSON.parse(JSON.stringify(edited)) },
  });
  const set = { ...parseWorkoutSetInput(initial, edited), routineSlot: 0 };
  const draft = await store.addSet(squat, set, true, guard);
  assert.equal(draft.exercises[0].sets[0].reps, 7);
  assert.equal(draft.exercises[0].sets[0].weightKg, 62.5);
  assert.deepEqual((await store.loadWorkoutContext()).workoutResume.values, {});
  await assert.rejects(store.savePendingWorkoutSet(squat, 0, edited, guard), /workout changed/i);
  await assert.rejects(store.addSet(squat, set, true, guard), /workout changed/i);
  assert.equal(nextWorkoutSetSlot(active, draft.exercises, [], squat).slot, 1);
  const finishedSquat = await store.addSet(squat, { ...set, routineSlot: 1 }, true);
  const next = nextWorkoutSetSlot(active, finishedSquat.exercises, [], squat);
  assert.equal(next.exerciseId, deadlift);
  assert.throws(() => parseWorkoutSetInput(next, { ...startingInput(next, 'kg'), reps: '8' }), /weight/);
});

test('migrates existing phone history and drafts once across SQLite restarts', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gym-workout-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, 'gym-tracker.db');
  const lift = { exerciseId: squat, sets: [set(60), set(65)] };

  {
    const legacy = new DatabaseSync(path);
    try {
      legacy.exec(`CREATE TABLE workouts (
        id TEXT PRIMARY KEY, completedAt TEXT, draftSlot INTEGER UNIQUE, exercises TEXT NOT NULL
      )`);
      const insert = legacy.prepare('INSERT INTO workouts VALUES (?, ?, ?, ?)');
      insert.run('old-session', at(17).toISOString(), null, JSON.stringify([lift]));
      insert.run('old-draft', null, 1, JSON.stringify([{ ...lift, sets: [set(70)] }]));
      const upgraded = await createWorkoutRepository(adapter(legacy), () => at(22));
      const log = await upgraded.loadWorkoutLog();
      assert.equal(log.catalog.find(({ id }) => id === squat).muscleGroup, 'Legs');
      assert.equal(log.workouts[0].id, 'old-session');
      assert.deepEqual(log.workouts[0].exercises, [lift]);
      assert.deepEqual(log.draft[0].sets, [set(70)]);
      assert.equal((await upgraded.finishDraft()).id, 'old-draft');
    } finally {
      legacy.close();
    }
  }

  const reopened = new DatabaseSync(path);
  try {
    const store = await createWorkoutRepository(adapter(reopened));
    const { workouts, draft } = await store.loadWorkoutLog();
    assert.deepEqual(workouts.map(({ id }) => id), ['old-draft', 'old-session']);
    assert.deepEqual(draft, []);
    assert.equal(reopened.prepare('SELECT COUNT(*) AS n FROM workouts').get().n, 2);
    assert.equal(reopened.prepare('PRAGMA user_version').get().user_version, 14);
  } finally {
    reopened.close();
  }
});

test('serializes set edits, persists pause/resume time, and resets after removing or discarding a draft', async (t) => {
  const { store, setNow, db } = await sandbox(t);
  await Promise.all([store.addSet(squat, set(60)), store.addSet(squat, set(65)), store.addSet(deadlift, set(0, 8))]);
  await assert.rejects(store.addSet(squat, set(Infinity)), RangeError);
  await assert.rejects(store.addSet(squat, set(60, 0)), RangeError);
  await assert.rejects(store.addSet('unknown', set(60)), /not found/);
  assert.deepEqual((await store.getDraft()).exercises[0].sets, [set(60), set(65)]);

  setNow(new Date(at(22).getTime() + 30_000));
  assert.equal((await store.pauseTimer()).elapsedBeforeMs, 30_000);
  const reopened = await createWorkoutRepository(adapter(db), () => new Date(at(22).getTime() + 90_000));
  assert.equal((await reopened.getDraft()).runningSinceMs, null);
  assert.equal((await reopened.resumeTimer()).runningSinceMs, at(22).getTime() + 90_000);

  setNow(new Date(at(22).getTime() + 105_000));
  await store.removeSet(squat, -1);
  await store.removeSet(squat, 0);
  const workout = await store.finishDraft({ programId: 4, trainingDayId: 2 });
  assert.equal(workout.durationSeconds, 45);
  assert.equal(workout.programId, 4);
  assert.equal(workout.trainingDayId, 2);
  assert.deepEqual(workout.exercises, [{ exerciseId: squat, sets: [set(65)] }, { exerciseId: deadlift, sets: [set(0, 8)] }]);

  await store.addSet(squat, set(60));
  await store.removeSet(squat, 0);
  assert.deepEqual(await store.getDraft(), { exercises: [], elapsedBeforeMs: 0, runningSinceMs: null });
  await store.addSet(squat, set(60));
  await store.discardDraft();
  assert.deepEqual((await store.loadWorkoutLog()).draft, []);
});

test('rolls back a failed finish and rejects duplicate finishes without losing workouts', async (t) => {
  const { db, sql, store } = await sandbox(t);
  for (const weight of [60, 65, 70]) await store.addSet(squat, set(weight));

  db.exec(`CREATE TRIGGER fail_set BEFORE INSERT ON set_entries
    WHEN NEW.weight_kg = 65 BEGIN SELECT RAISE(ABORT, 'simulated write failure'); END;`);
  await assert.rejects(store.finishDraft(), /simulated write failure/);
  assert.equal((await store.listWorkouts()).workouts.length, 0);
  assert.equal((await store.getDraft()).exercises[0].sets.length, 3);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM exercise_logs').get().n, 0);
  db.exec('DROP TRIGGER fail_set');

  sql.writes.length = 0;
  const results = await Promise.allSettled([store.finishDraft(), store.finishDraft()]);
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.equal((await store.listWorkouts()).workouts.length, 1);
  assert.equal(sql.writes.length, 4, 'finish uses four SQL writes regardless of set count');
});

test('supports exercise CRUD and protects draft/history references until a workout is deleted', async (t) => {
  const { db, store } = await sandbox(t);
  const input = { name: '  Pause Front Squat  ', muscleGroup: 'Legs', subTarget: 'Quads' };
  const exercise = await store.addExercise(input);
  assert.equal(exercise.name, 'Pause Front Squat');
  assert.equal(exercise.isDefault, false);
  assert.equal((await store.getExerciseByName('pause front squat')).id, exercise.id);
  await assert.rejects(store.addExercise(input), /UNIQUE/i);
  const changed = await store.updateExercise(exercise.id, { ...input, name: 'Paused Front Squat' });
  assert.equal(changed.name, 'Paused Front Squat');
  assert.equal((await store.getExercise(exercise.id)).subTarget, 'Quads');

  await store.addSet(exercise.id, set(50));
  await assert.rejects(store.deleteExercise(exercise.id), /current draft/);
  const workout = await store.finishDraft();
  assert.equal(await store.countExerciseUses(exercise.id), 1);
  await assert.rejects(store.deleteExercise(exercise.id), /FOREIGN KEY/i);
  assert.equal((await store.deleteWorkout(workout.id)).changes, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM set_entries').get().n, 0);
  assert.equal(await store.countExerciseUses(exercise.id), 0);
  assert.equal((await store.deleteExercise(exercise.id)).changes, 1);
  assert.equal(await store.getExercise(exercise.id), null);
});

test('history detail, date ranges, counts and keyset pagination return stable ordered data', async (t) => {
  const { store, setNow } = await sandbox(t);
  const early = at(19);
  const late = at(20);
  const saved = [];
  for (const time of [early, late, late]) {
    setNow(time);
    await store.addSet(deadlift, set(75, 3));
    await store.addSet(squat, set(65, 5));
    await store.addSet(squat, set(70, 3));
    saved.push(await store.finishDraft());
  }
  const first = await store.listWorkouts({ limit: 1, from: early, until: at(21) });
  const rest = await store.listWorkouts({ limit: 2, cursor: first.nextCursor });
  const ids = [...first.workouts, ...rest.workouts].map(({ id }) => id);
  assert.equal(new Set(ids).size, 3);
  assert.equal(ids[2], saved[0].id);
  assert.equal(rest.nextCursor, null);
  assert.deepEqual((await store.listWorkouts({ from: early, until: late })).workouts, [saved[0]]);
  assert.deepEqual(await store.getLatestWorkout(), first.workouts[0]);
  assert.deepEqual(await store.getWorkout(saved[0].id), saved[0]);
  const summary = (await store.getWorkoutSummaries({ limit: 1 })).summaries[0];
  assert.equal(summary.totalSets, 3);
  assert.deepEqual(summary.exerciseNames, ['Deadlift', 'Barbell Squat']);
});

test('weekly goals start next Monday and streaks use the goal for each week', async (t) => {
  const { sql, store, setNow } = await sandbox(t);
  setNow(at(2));
  assert.equal(await store.getWeeklyGoal(), 3);
  await assert.rejects(store.setWeeklyGoal(0), RangeError);
  await assert.rejects(store.setWeeklyGoal(8), RangeError);
  await store.setWeeklyGoal(2);
  assert.deepEqual(await store.getWeeklyWorkouts(), { goal: 3, nextGoal: 2, thisWeek: 0, streak: 0, firstWeek: undefined });
  for (const day of [2, 4, 8, 9, 10, 16, 16]) {
    setNow(at(day));
    await store.addSet(squat, set(60));
    await store.finishDraft();
  }
  setNow(at(18));
  assert.deepEqual(await store.getWeeklyStreak(), { goal: 2, thisWeek: 1, streak: 2 });
  setNow(at(19));
  await store.addSet(squat, set(60));
  await store.finishDraft();
  assert.deepEqual(await store.getWeeklyStreak(), { goal: 2, thisWeek: 2, streak: 3 });
  await store.setWeeklyGoal(4);
  setNow(at(23));
  assert.deepEqual(await store.getWeeklyStreak(), { goal: 4, thisWeek: 0, streak: 3 });
  const reopened = await createWorkoutRepository(sql, () => at(30));
  assert.deepEqual(await reopened.getWeeklyWorkouts(), { goal: 4, nextGoal: 4, thisWeek: 0, streak: 0, firstWeek: '2026-11-02' });
});

test('recent PRs compare against older sessions, ignore ties, and follow set order', async (t) => {
  const { store, sql, setNow } = await sandbox(t);
  setNow(at(3));
  await store.addSet(squat, set(100));
  await store.finishDraft();

  setNow(at(19));
  for (const weight of [90, 105, 105, 110, 107]) await store.addSet(squat, set(weight));
  await store.addSet(deadlift, set(0));
  await store.addSet(deadlift, set(80));
  await store.finishDraft();

  setNow(at(20));
  for (const weight of [109, 115]) await store.addSet(squat, set(weight));
  await store.finishDraft();

  setNow(at(22));
  sql.reads.length = 0;
  const records = await store.getRecentPersonalRecords();
  assert.equal(sql.reads.length, 1);
  assert.deepEqual(records.filter(({ exerciseId }) => exerciseId === squat).map(({ weightKg }) => weightKg), [115, 105, 110]);
  assert.deepEqual(records.filter(({ exerciseId }) => exerciseId === deadlift).map(({ weightKg }) => weightKg), [80]);
});

test('history and streak lookups use indexes and a bounded number of reads with a large log', async (t) => {
  const { db, store, sql, setNow } = await sandbox(t);
  db.exec(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 6000)
    INSERT INTO workout_sessions (id, completed_at, training_day, duration_seconds)
    SELECT printf('bulk-%05d', i), strftime('%Y-%m-%dT%H:%M:%fZ', '2010-01-01', '+' || i || ' days'),
      date('2010-01-01', '+' || i || ' days'), 100 FROM n;
    INSERT INTO exercise_logs SELECT id, 'barbell-squat', 0 FROM workout_sessions;
    INSERT INTO set_entries (session_id, exercise_id, position, reps, weight_kg) SELECT session_id, exercise_id, 0, 5, 60 FROM exercise_logs;
    INSERT INTO set_entries (session_id, exercise_id, position, reps, weight_kg) SELECT session_id, exercise_id, 1, 5, 65 FROM exercise_logs;
  `);
  const plans = (entry) => db.prepare('EXPLAIN QUERY PLAN ' + entry.sql).all(...entry.params).map(({ detail }) => detail);
  const page = await store.listWorkouts({ limit: 30 });
  assert.equal(page.workouts.length, 30);
  assert.ok(page.nextCursor);
  sql.reads.length = 0;
  const nextPage = await store.listWorkouts({ cursor: page.nextCursor });
  assert.equal(nextPage.workouts.length, 30);
  assert.equal(sql.reads.length, 1);
  assert.ok(plans(sql.reads[0]).some((detail) => detail.includes('SEARCH') && detail.includes('workout_history_idx')));

  sql.reads.length = 0;
  setNow(at(22));
  await store.getWeeklyStreak();
  assert.equal(sql.reads.length, 2);
  assert.ok(plans(sql.reads[1]).some((detail) => detail.includes('SEARCH') && detail.includes('workout_training_day_idx')));
});

test('the warm-up migration retains v1 workouts and persists warm-up labels without affecting comparison or PRs', async (t) => {
  const { db, store, setNow } = await sandbox(t);
  setNow(at(11));
  await store.addSet(squat, set(60));
  const old = await store.finishDraft();
  db.exec('ALTER TABLE set_entries DROP COLUMN is_warmup; PRAGMA user_version = 1;');

  let now = at(18);
  const upgraded = await createWorkoutRepository(adapter(db), () => now);
  assert.deepEqual(await upgraded.getWorkout(old.id), old);
  assert.deepEqual((await upgraded.getExerciseBaseline(squat)).sets, [set(60)]);

  await upgraded.addSet(squat, { ...set(200), isWarmup: true });
  await upgraded.addSet(deadlift, set(100));
  await upgraded.finishDraft();
  assert.deepEqual((await upgraded.getExerciseBaseline(squat)).sets, [set(60)]);
  assert.deepEqual((await upgraded.getLatestWorkout()).exercises[0].sets, [{ ...set(200), isWarmup: true }]);
  assert.ok((await upgraded.getRecentPersonalRecords(30)).every((entry) => entry.weightKg !== 200));

  now = at(20);
  await upgraded.addSet(squat, set(60, 7));
  await upgraded.addSet(squat, set(65));
  await upgraded.finishDraft();
  const progress = await upgraded.getWeeklyProgress();
  assert.equal(progress.comparedCount, 1);
  assert.deepEqual(progress.improvements.map(({ exerciseId, gain }) => ({ exerciseId, gain })), [{ exerciseId: squat, gain: 5.8 }]);
  assert.deepEqual(progress.records.map(({ exerciseId, weightKg, kind }) => ({ exerciseId, weightKg, kind })), [
    { exerciseId: squat, weightKg: 65, kind: 'strength' },
    { exerciseId: squat, weightKg: 65, kind: 'weight' },
  ]);
});

const trainingRoutine = (exerciseId, weightKg, minReps, setCount = 1) => ({
  id: 'training-routine', name: 'Training routine',
  lifts: [{ exerciseId, setCount, targets: Array.from({ length: setCount }, () => ({ weightKg, minReps })) }],
});

test('loads the profile and saves a workout without Array.prototype.toSorted', async (t) => {
  const { store } = await sandbox(t);
  const toSorted = Object.getOwnPropertyDescriptor(Array.prototype, 'toSorted');
  delete Array.prototype.toSorted;

  try {
    assert.equal((await store.getTrainingProfile()).training.days, 0);
    await store.addSet(squat, set(60));
    const { workout } = await store.finishRankedWorkout();
    assert.deepEqual((await store.getWorkout(workout.id))?.exercises, [{ exerciseId: squat, sets: [set(60)] }]);
    assert.equal((await store.getTrainingProfile()).training.days, 1);
  } finally {
    if (toSorted) Object.defineProperty(Array.prototype, 'toSorted', toSorted);
  }
});

test('the fifth distinct day rolls over, repeated finishes save once, and both same-day sessions reveal volume', async (t) => {
  const { store, setNow } = await sandbox(t);
  for (const day of [17, 18, 19, 20]) {
    setNow(at(day));
    await store.addSet(squat, set(70, 1));
    await store.finishDraft();
  }
  assert.deepEqual((await store.getTrainingProfile()).training, { level: 1, days: 4, daysToNext: 1 });
  setNow(at(22));
  for (let session = 0; session < 2; session += 1) {
    await store.startRoutine(trainingRoutine(squat, 60, 1));
    await store.addSet(squat, { ...set(60, 1), routineSlot: 0 });
    const finishes = await Promise.allSettled([store.finishRankedWorkout(), store.finishRankedWorkout()]);
    assert.equal(finishes[0].status, 'fulfilled');
    assert.equal(finishes[1].status, 'rejected');
    const saved = finishes[0].value;
    assert.equal(saved.grade, 'A');
    assert.equal(saved.newTrainingDay, session === 0);
    assert.deepEqual(saved.training, { level: 2, days: 0, daysToNext: 5 });
    assert.equal(workingVolume(saved.workout.exercises), 60);
    for (let opens = 0; opens < 2; opens += 1) {
      const historic = await store.getHistoryWorkout(saved.workout.id);
      assert.equal(historic.assessment.grade, 'A');
      assert.equal(workingVolume(historic.workout.exercises), 60);
    }
  }
  assert.deepEqual((await store.getTrainingProfile()).training, { level: 2, days: 0, daysToNext: 5 });
});

test('freestyle records stay available with no grade or bodyweight; warm-ups do not contribute volume', async (t) => {
  const { store, setNow } = await sandbox(t);
  await store.addSet(squat, set(40, 5));
  const first = await store.finishRankedWorkout();
  assert.equal(first.grade, null);
  assert.equal(first.context, undefined);
  assert.deepEqual(first.highlights, []);

  setNow(at(23));
  await store.addSet(squat, set(50, 12));
  await store.addSet(deadlift, set(0, 8));
  const heavier = await store.finishRankedWorkout();
  assert.equal(heavier.grade, null);
  assert.deepEqual(heavier.highlights, [{ exerciseId: squat, kind: 'weight', before: 40, after: 50 }]);
  assert.equal(workingVolume(heavier.workout.exercises), 600);

  setNow(at(24));
  await store.addSet(deadlift, { ...set(100, 1), isWarmup: true });
  const warmup = await store.finishRankedWorkout();
  assert.equal(warmup.grade, null);
  assert.equal(warmup.workingSets, 0);
  assert.equal(workingVolume(warmup.workout.exercises), 0);
  assert.equal(warmup.training.days, 3);
});

test('migration keeps saved legacy grades, workouts and routines and leaves future freestyle ungraded', async (t) => {
  const { store, db, sql } = await sandbox(t);
  await store.addSet(squat, set(60, 1));
  const workout = await store.finishDraft();
  const training = { level: 1, days: 1, daysToNext: 4 };
  const legacy = { lifts: [], workingSets: 1, grade: 'A+', ppGain: 60, training, newTrainingDay: true, recordCount: 0 };
  db.prepare('INSERT INTO workout_rank_results VALUES (?, ?, ?, ?, ?)').run(workout.id, legacy.grade, legacy.ppGain, legacy.recordCount, JSON.stringify(legacy));
  const template = { id: 'old', name: 'Old routine', lifts: [{ exerciseId: squat, setCount: 1 }] };
  await store.saveRoutine(template);
  db.exec('DROP TABLE workout_assessments; ALTER TABLE set_entries DROP COLUMN routine_slot; PRAGMA user_version = 9;');
  const reopened = await createWorkoutRepository(sql, () => at(23));
  const historical = await reopened.getHistoryWorkout(workout.id);
  assert.deepEqual(historical.workout, workout);
  assert.deepEqual(historical.rank, legacy);
  assert.equal(historical.assessment, undefined);
  assert.deepEqual((await reopened.loadWorkoutContext()).routines, [template]);
  await reopened.addSet(squat, { ...set(40, 1), isWarmup: true });
  assert.equal((await reopened.finishRankedWorkout()).grade, null);
});

test('editing saved sets repairs later PRs, keeps metadata and drafts, and rejects stale saves', async (t) => {
  const { store, setNow } = await sandbox(t);
  setNow(at(18));
  await store.addSet(squat, set(80, 1));
  await store.finishRankedWorkout();

  setNow(at(19));
  await store.addSet(squat, set(800, 1));
  const typo = (await store.finishRankedWorkout()).workout;

  setNow(at(20));
  await store.startRoutine(trainingRoutine(squat, 85, 1));
  await store.addSet(squat, { ...set(85, 1), routineSlot: 0 });
  const later = await store.finishRankedWorkout();
  assert.equal(later.grade, 'A');

  setNow(at(21));
  await store.addSet(deadlift, set(100, 5));
  const draft = await store.getDraft();
  const fixed = [
    { exerciseId: squat, sets: [set(75, 1), { ...set(40, 5), isWarmup: true }] },
    { exerciseId: deadlift, sets: [set(60, 1)] },
  ];
  await store.updateWorkout(typo.id, fixed, typo.exercises);

  assert.deepEqual(await store.getWorkout(typo.id), { ...typo, exercises: fixed });
  assert.deepEqual(await store.getDraft(), draft);
  await assert.rejects(store.updateWorkout(typo.id, typo.exercises, typo.exercises), /changed/);
  assert.equal((await store.getLiftRecords(squat)).heaviestWeight, 85);
  assert.equal((await store.getHistoryWorkout(later.workout.id)).assessment.recordCount, 1);
  assert.equal((await store.getHistoryWorkout(later.workout.id)).assessment.grade, 'S');

  await store.deleteWorkout(typo.id);
  assert.equal((await store.getTrainingProfile()).training.days, 2);
  assert.deepEqual(await store.getDraft(), draft);
});

test('replays corrections across long histories and rolls back failures as one unit', async (t) => {
  const { store, db, setNow, sql } = await sandbox(t);
  setNow(at(10));
  await store.addSet(squat, set(800, 1));
  const typo = (await store.finishRankedWorkout()).workout;
  db.exec(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 110)
    INSERT INTO workout_sessions (id, completed_at, training_day, duration_seconds)
    SELECT printf('middle-%03d', i), strftime('%Y-%m-%dT%H:%M:%fZ', '2026-11-11', '+' || i || ' hours'),
      date('2026-11-11', '+' || i || ' hours'), 100 FROM n;
    INSERT INTO exercise_logs SELECT id, 'deadlift', 0 FROM workout_sessions WHERE id GLOB 'middle-*';
    INSERT INTO set_entries (session_id, exercise_id, position, reps, weight_kg)
      SELECT session_id, exercise_id, 0, 1, 60 FROM exercise_logs WHERE session_id GLOB 'middle-*';
  `);
  setNow(at(20));
  await store.startRoutine(trainingRoutine(squat, 85, 1));
  await store.addSet(squat, { ...set(85, 1), routineSlot: 0 });
  const prior = await store.finishRankedWorkout();
  const fixed = [{ exerciseId: squat, sets: [set(80, 1)] }];
  db.exec(`
    CREATE TRIGGER fail_correction BEFORE UPDATE ON workout_assessments
    WHEN json_extract(NEW.detail, '$.grade') = 'S' BEGIN SELECT RAISE(ABORT, 'correction failed'); END
  `);
  await assert.rejects(store.updateWorkout(typo.id, fixed, typo.exercises), /correction failed/);
  assert.deepEqual(await store.getWorkout(typo.id), typo);
  assert.equal((await store.getHistoryWorkout(prior.workout.id)).assessment.grade, 'A');
  db.exec('DROP TRIGGER fail_correction');

  sql.reads.length = 0;
  await store.updateWorkout(typo.id, fixed, typo.exercises);
  assert.ok(sql.reads.length <= 5, 'replay uses a bounded number of queries');
  assert.equal((await store.getHistoryWorkout(prior.workout.id)).assessment.grade, 'S');
});

test('split labels remember lift order while coverage counts direct working sets once per day', async (t) => {
  const { store, setNow, db, sql } = await sandbox(t);
  db.exec('DROP TABLE workout_split_labels; PRAGMA user_version = 4;');
  setNow(at(23));
  let clock = at(23, 8);
  const upgraded = await createWorkoutRepository(sql, () => clock);
  const bench = 'barbell-bench-press';
  const lats = 'lat-pulldown-machine';
  const upperBack = 't-bar-rows-wide-grip';
  const triceps = 'single-arm-cable-extension';
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('muscle_goals', JSON.stringify({ back: 4 }));
  await upgraded.setMuscleGoal('chest', 3);
  await upgraded.setMuscleGoal('lats', 2);
  await upgraded.setTrainingFocus({ split: 'torso', core: true });
  assert.deepEqual((await upgraded.getTrainingPlan()).focus, { split: 'torso', core: true });
  await upgraded.addSet(bench, set(60));
  await upgraded.addSet(lats, set(50));
  await upgraded.addSet(triceps, { ...set(5), isWarmup: true });
  await upgraded.addSet('cable-crunch', set(20));
  await upgraded.addSet(upperBack, set(45));
  const first = await upgraded.finishRankedWorkout();
  assert.equal(first.workout.split, 'torso');
  assert.deepEqual(first.muscleGoalGains, [
    { muscle: 'chest', before: 0, after: 1, target: 3 },
    { muscle: 'lats', before: 0, after: 1, target: 2 },
    { muscle: 'upper-back', before: 0, after: 1, target: 4 },
    { muscle: 'core', before: 0, after: 1, target: 2 },
  ]);
  const plan = await upgraded.getTrainingPlan();
  assert.deepEqual(plan.focus, { split: null, core: false });
  assert.deepEqual([...plan.trainedToday].sort(), ['chest', 'core', 'lats', 'upper-back']);
  assert.deepEqual(plan.bySplit.torso, [bench, lats, 'cable-crunch', upperBack]);
  const coverage = (value, muscle) => value.coverage.find((item) => item.muscle === muscle);
  assert.deepEqual(coverage(plan, 'chest'), { muscle: 'chest', count: 1, target: 3 });
  assert.equal(coverage(plan, 'triceps').count, 0);
  assert.equal(coverage(plan, 'core').count, 1);
  assert.equal(coverage(plan, 'front-delts').count, 0);

  clock = at(23, 18);
  await upgraded.addSet(bench, set(65));
  await upgraded.addSet(deadlift, set(80));
  await upgraded.setMuscleGoal('glutes', 0);
  assert.deepEqual((await upgraded.finishRankedWorkout()).muscleGoalGains, [
    { muscle: 'lower-back', before: 0, after: 1, target: 2 },
    { muscle: 'hamstrings', before: 0, after: 1, target: 2 },
  ]);
  assert.equal(coverage(await upgraded.getTrainingPlan(), 'chest').count, 1);
  clock = at(24);
  await upgraded.addSet(bench, set(65));
  assert.deepEqual((await upgraded.finishRankedWorkout()).muscleGoalGains, [
    { muscle: 'chest', before: 1, after: 2, target: 3 },
  ]);
  clock = at(30);
  await upgraded.addSet(bench, set(65));
  assert.deepEqual((await upgraded.finishRankedWorkout()).muscleGoalGains, [
    { muscle: 'chest', before: 0, after: 1, target: 3 },
  ]);
  await upgraded.setSavedSplit(first.workout.id, 'push');
  assert.equal((await upgraded.getHistoryWorkout(first.workout.id)).workout.split, 'push');
  assert.equal((await upgraded.getHistoryDay('2026-11-23')).find(({ id }) => id === first.workout.id).split, 'push');
  assert.equal((await upgraded.getTrainingPlan()).bySplit.torso, undefined);
  assert.deepEqual((await upgraded.getTrainingPlan()).bySplit.push, [bench, lats, 'cable-crunch', upperBack]);
  assert.ok(await store.getExercise(bench));
});

test('timed sets survive relaunch, track gaps across lifts, and retain timestamps after editing', async (t) => {
  const { store, db, sql } = await sandbox(t);
  db.exec('ALTER TABLE set_entries DROP COLUMN logged_at_ms; PRAGMA user_version = 5;');
  const start = at(23, 8).getTime();
  let now = start;
  const upgraded = await createWorkoutRepository(sql, () => new Date(now));
  await upgraded.addSet(squat, set(80), true);
  now += 75_000;
  await upgraded.addSet(deadlift, { ...set(60), isWarmup: true }, true);
  now += 90_000;
  await upgraded.addSet(squat, set(80, 4), true);

  const reopened = await createWorkoutRepository(sql, () => new Date(now));
  const { draftState } = await reopened.loadWorkoutContext();
  assert.equal(elapsedWorkoutMs(draftState, now), 165_000);
  assert.equal(lastTimedSet(draftState.exercises).set.loggedAtMs, now);
  assert.equal(formatElapsed(elapsedWorkoutMs(draftState, now)), '2:45');
  assert.equal(formatSessionMinutes(elapsedWorkoutMs(draftState, now)), '2 min');
  assert.equal(formatSessionMinutes(3_600_000 + 95_000), '1h 1m');
  const gaps = loggedSetGaps(draftState.exercises);
  assert.equal(gaps.get(draftState.exercises[1].sets[0]), 75_000);
  assert.equal(gaps.get(draftState.exercises[0].sets[1]), 90_000);
  assert.ok(!gaps.has(draftState.exercises[0].sets[0]));

  const undone = await reopened.removeSet(squat, 1);
  assert.equal(lastTimedSet(undone.exercises).set.loggedAtMs, start + 75_000);
  now += 20_000;
  const finished = await reopened.finishRankedWorkout();
  assert.equal(finished.workout.durationSeconds, 185);
  const saved = await reopened.getWorkout(finished.workout.id);
  assert.deepEqual(saved, finished.workout);
  const edited = structuredClone(saved.exercises);
  edited[0].sets[0].weightKg = 82;
  await reopened.updateWorkout(saved.id, edited, saved.exercises);
  const history = (await reopened.getHistoryWorkout(saved.id)).workout;
  assert.equal(history.exercises[0].sets[0].loggedAtMs, start);
  assert.equal(loggedSetGaps(history.exercises).get(history.exercises[1].sets[0]), 75_000);
  assert.equal((await reopened.getDraft()).runningSinceMs, null);
  assert.equal((await store.getWorkout(saved.id)).durationSeconds, 185);
});

test('profile weight, check-ins, and comparison choices stay local and do not re-rank old performances', async (t) => {
  const { store, setNow } = await sandbox(t);
  const comparison = { sex: 'male', ageBand: '18–35' };
  setNow(at(16));
  let profile = await store.changeProfile({ type: 'edit', name: 'Bench lifter', bodyweightKg: 72, comparison });
  assert.deepEqual(profile.weighIns, [{ day: '2026-11-16', kg: 72 }]);
  const bench = 'barbell-bench-press';
  await store.startRoutine(trainingRoutine(bench, 65, 1));
  await store.addSet(bench, { ...set(65, 1), routineSlot: 0 });
  const initial = await store.finishRankedWorkout();
  assert.equal(initial.grade, 'A');
  assert.match(initial.badgeChanges[0].name, /^Gold /);
  assert.equal(initial.badgeChanges[0].previous, undefined);
  assert.equal((await store.getWorkout(initial.workout.id)).exercises[0].sets[0].bodyweightKg, 72);
  const badges = (await store.getTrainingProfile()).badges;

  setNow(at(23));
  profile = await store.changeProfile({ type: 'same' });
  assert.equal(profile.weighIns.length, 2);
  assert.deepEqual(await store.changeProfile({ type: 'same' }), profile);
  setNow(at(30));
  profile = await store.changeProfile({ type: 'skip' });
  assert.equal(profile.weighIns.length, 2);
  assert.equal(profile.checkedWeek, '2026-11-30');
  setNow(at(37));
  profile = await store.changeProfile({ type: 'weigh', kg: 66 });
  assert.equal(profile.weighIns.length, 3);
  assert.equal(profile.bodyweightKg, 66);
  assert.deepEqual((await store.getTrainingProfile()).badges, badges);
  assert.deepEqual((await store.getHistoryWorkout(initial.workout.id)).assessment.context, { ...comparison, bodyweightKg: 72 });
  await store.addSet(bench, set(65, 1));
  const next = await store.finishRankedWorkout();
  assert.equal(next.context.bodyweightKg, 66);
  assert.equal(next.badgeChanges[0].previous, badges[0].name);
  setNow(at(38));
  await store.startRoutine(trainingRoutine(bench, 98, 1));
  await store.changeProfile({ type: 'edit', name: 'Bench lifter', bodyweightKg: 68, comparison });
  await store.addSet(bench, { ...set(98, 1), routineSlot: 0 });
  const inProgress = await store.finishRankedWorkout();
  assert.equal(inProgress.context.bodyweightKg, 66);
  assert.equal(inProgress.workout.exercises[0].sets[0].bodyweightKg, 66);
});

test('editing a legacy badge session keeps its ladder when replaying later gym ranks', async (t) => {
  const { db, store, setNow } = await sandbox(t);
  const bench = 'barbell-bench-press';
  const comparison = { sex: 'male', ageBand: '18–35' };
  await store.changeProfile({ type: 'edit', name: 'Bench lifter', bodyweightKg: 72, comparison });
  await store.addSet(bench, set(98, 1));
  const old = await store.finishRankedWorkout();
  const legacy = assessWorkout(old.workout, [], [], old.context, 1, true, legacyBenchmarkVersion);
  db.prepare('UPDATE workout_assessments SET detail = ? WHERE session_id = ?').run(JSON.stringify(legacy), old.workout.id);

  setNow(at(23));
  await store.addSet(bench, set(50, 8));
  const current = await store.finishRankedWorkout();
  const edited = structuredClone(old.workout.exercises);
  edited[0].sets[0].weightKg = 100;
  await store.updateWorkout(old.workout.id, edited, old.workout.exercises);

  const oldAssessment = (await store.getHistoryWorkout(old.workout.id)).assessment;
  const newAssessment = (await store.getHistoryWorkout(current.workout.id)).assessment;
  assert.equal(oldAssessment.benchmarkVersion, legacyBenchmarkVersion);
  assert.match(oldAssessment.badgeChanges[0].name, /^Gold /);
  assert.equal(newAssessment.benchmarkVersion, benchmarkVersion);
  assert.equal(newAssessment.badgeChanges[0].name, 'Gold IV');
  const profile = await store.getTrainingProfile();
  assert.equal(profile.badges[0].set.weightKg, 50);
  assert.equal(profile.legacyBadges[0].set.weightKg, 100);
});


test('routines preserve planned slots, prefill by routine, and save names and notes separately from sessions', async (t) => {
  const { store, setNow, sql } = await sandbox(t);
  const upper = { id: 'upper-demo', name: 'Upper', lifts: [{ exerciseId: squat, setCount: 2 }, { exerciseId: deadlift, setCount: 1 }] };
  setNow(at(18));
  await store.addSet(squat, set(75, 5));
  await store.finishDraft();
  await store.saveRoutine(upper);
  setNow(at(19));
  const active = await store.startRoutine(upper);
  assert.deepEqual(active.previous[squat], [set(75, 5)]);
  const reopened = await createWorkoutRepository(sql, () => at(19));
  assert.equal((await reopened.loadWorkoutContext()).activeRoutine.routine.name, 'Upper');
  await reopened.addSet(squat, { ...set(72, 5), routineSlot: 1 }, true);
  await reopened.addSet(squat, { ...set(77, 5), routineSlot: 0 }, true);
  await assert.rejects(reopened.addSet(squat, { ...set(77, 5), routineSlot: 0 }, true), /already completed/);
  const expanded = { ...upper, lifts: [...upper.lifts, { exerciseId: 'barbell-bench-press', setCount: 1 }] };
  await reopened.updateActiveRoutine(expanded);

  const result = await reopened.finishRankedWorkout({ note: 'Paused between reps.' });
  assert.equal(result.workout.note, 'Paused between reps.');
  assert.deepEqual((await reopened.getWorkout(result.workout.id)).exercises[0].sets.map(({ weightKg }) => weightKg), [77, 72]);
  assert.equal((await reopened.getHistoryDay('2026-11-19'))[0].routineName, 'Upper');
  assert.equal((await reopened.loadWorkoutContext()).routines[0].lifts.length, 2);
  setNow(at(20));
  await store.addSet(squat, set(85, 5));
  await store.finishDraft();
  setNow(at(21));
  const repeated = await store.startRoutine(upper);
  assert.deepEqual(repeated.previous[squat], [set(77, 5), set(72, 5)]);
});

test('deleting a saved routine persists and preserves its workout history', async (t) => {
  const { store, sql } = await sandbox(t);
  const routine = { id: 'squat-day', name: 'Squat day', lifts: [{ exerciseId: squat, setCount: 1 }] };
  const other = { ...routine, id: 'other-squat-day' };
  await store.saveRoutine(routine);
  await store.saveRoutine(other);
  await store.startRoutine(routine);
  await store.addSet(squat, { ...set(60), routineSlot: 0 });
  const { workout } = await store.finishRankedWorkout({ note: 'Paused reps.' });
  const history = await store.getWorkout(workout.id);

  assert.deepEqual(await store.deleteRoutine(routine.id), [other]);
  const reopened = await createWorkoutRepository(sql);
  assert.deepEqual((await reopened.loadWorkoutContext()).routines, [other]);
  assert.deepEqual(await reopened.getWorkout(workout.id), history);
});

test('a legacy draft resumes in the workout layout without becoming a saved routine', async (t) => {
  const { store, setNow, sql } = await sandbox(t);
  const start = at(19);
  setNow(start);
  for (let index = 0; index < 31; index++) {
    await store.addSet(squat, set(65 + index), true);
  }
  const { active, draft } = await store.startUnplannedWorkout();
  assert.equal(active.unplanned, true);
  assert.equal(draft.runningSinceMs, start.getTime());
  assert.equal(draft.exercises[0].sets[30].routineSlot, 30);
  await store.updateActiveRoutine({ ...active.routine, lifts: [{ exerciseId: squat, setCount: 32 }] });

  const reopened = await createWorkoutRepository(sql, () => new Date(start.getTime() + 60_000));
  assert.equal((await reopened.startUnplannedWorkout()).active.routine.lifts[0].setCount, 32);
  await reopened.addSet(squat, { ...set(96), routineSlot: 31 }, true);
  const { workout } = await reopened.finishRankedWorkout({ note: 'Legacy draft', updateRoutine: true });
  assert.equal(workout.note, 'Legacy draft');
  assert.equal(workout.durationSeconds, 60);
  assert.equal(workout.routineName, undefined);
  assert.deepEqual(workout.exercises[0].sets.map(({ weightKg }) => weightKg), Array.from({ length: 32 }, (_, index) => 65 + index));
  const context = await reopened.loadWorkoutContext();
  assert.equal(context.activeRoutine, null);
  assert.deepEqual(context.routines, []);
});

test('a live swap keeps completed slots and optionally updates the full routine template', async (t) => {
  const { store, sql, setNow } = await sandbox(t);
  const bench = 'barbell-bench-press';
  const incline = 'incline-dumbbell-press';
  const row = 't-bar-rows-wide-grip';
  const upper = { id: 'swap-upper', name: 'Upper', lifts: [{ exerciseId: bench, setCount: 2 }, { exerciseId: row, setCount: 1 }] };
  setNow(at(18));
  await store.addSet(bench, set(60, 8));
  await store.addSet(incline, set(20, 10));
  await store.addSet(row, set(45, 10));
  await store.finishDraft();
  await store.saveRoutine(upper);

  setNow(at(19));
  const active = await store.startRoutine(upper);
  await store.addSet(bench, { ...active.previous[bench][0], routineSlot: 0 }, true);
  await assert.rejects(store.swapActiveRoutineExercise(bench, row), /already in the workout/);
  const swapped = await store.swapActiveRoutineExercise(bench, incline);
  assert.deepEqual(swapped.routine.lifts, [{ exerciseId: incline, setCount: 2 }, upper.lifts[1]]);
  assert.deepEqual(swapped.previous[incline], [set(20, 10)]);

  const reopened = await createWorkoutRepository(sql, () => at(19));
  const resumed = await reopened.loadWorkoutContext();
  assert.deepEqual(resumed.activeRoutine, swapped);
  await assert.rejects(reopened.addSet(incline, { ...set(20, 10), routineSlot: 0 }, true), /already completed/);
  await reopened.addSet(incline, { ...swapped.previous[incline][0], routineSlot: 1 }, true);
  await assert.rejects(reopened.swapActiveRoutineExercise(incline, 'peck-deck-machine'), /no sets left/);
  await reopened.addSet(row, { ...swapped.previous[row][0], routineSlot: 0 }, true);
  const result = await reopened.finishRankedWorkout();
  assert.deepEqual(result.workout.exercises.map(({ exerciseId, sets }) => [exerciseId, sets[0].weightKg]),
    [[bench, 60], [incline, 20], [row, 45]]);
  assert.deepEqual((await reopened.loadWorkoutContext()).routines[0], upper);

  setNow(at(20));
  await store.startRoutine(upper);
  await store.addSet(bench, { ...set(60, 8), routineSlot: 0 }, true);
  await store.swapActiveRoutineExercise(bench, incline);
  await store.finishRankedWorkout({ updateRoutine: true });
  assert.deepEqual((await store.loadWorkoutContext()).routines[0].lifts, swapped.routine.lifts);
});

test('the v8 catalog migration preserves custom names, saved routines, workout history, and the draft', async (t) => {
  const { db, sql, store, setNow } = await sandbox(t);
  const routine = { id: 'existing-upper', name: 'Upper', lifts: [{ exerciseId: squat, setCount: 2 }] };

  db.exec("DELETE FROM exercises WHERE id IN ('dumbbell-bench-press', 'machine-chest-press'); PRAGMA user_version = 8;");
  const custom = await store.addExercise({ name: 'machine chest press', muscleGroup: 'Chest', subTarget: 'Mid' });
  setNow(at(19));
  await store.addSet(custom.id, set(40, 8));
  const workout = await store.finishDraft();
  await store.saveRoutine(routine);
  setNow(at(20));
  await store.startRoutine(routine);
  await store.addSet(squat, { ...set(65), routineSlot: 0 });

  const upgraded = await createWorkoutRepository(sql, () => at(20));
  const { catalog, draft, activeRoutine, routines } = await upgraded.loadWorkoutContext();
  assert.deepEqual(catalog.find(({ id }) => id === custom.id), custom);
  assert.equal(catalog.find(({ id }) => id === 'machine-chest-press'), undefined);
  assert.ok(catalog.some(({ id, isDefault }) => id === 'dumbbell-bench-press' && isDefault));
  assert.deepEqual(draft, [{ exerciseId: squat, sets: [{ ...set(65), routineSlot: 0 }] }]);
  assert.deepEqual(activeRoutine.routine, routine);
  assert.deepEqual(routines, [routine]);
  assert.equal((await upgraded.getWorkout(workout.id)).exercises[0].exerciseId, custom.id);
});

test('an existing v11 catalog gains the new leg and knee raises without clearing its draft', async (t) => {
  const { db, sql, store } = await sandbox(t);
  const ids = ['captains-chair-knee-raise', 'lying-leg-raise'];
  for (const id of ids) db.prepare('DELETE FROM exercises WHERE id = ?').run(id);
  db.exec('PRAGMA user_version = 11');
  await store.addSet(squat, set(40));

  const upgraded = await createWorkoutRepository(sql);
  const { catalog, draft } = await upgraded.loadWorkoutContext();
  assert.deepEqual(catalog.filter(({ id }) => ids.includes(id)).map(({ id, isDefault }) => [id, isDefault]),
    ids.map((id) => [id, true]));
  assert.deepEqual(draft, [{ exerciseId: squat, sets: [set(40)] }]);
  await upgraded.addSet('lying-leg-raise', set(0, 15));
  assert.deepEqual((await upgraded.loadWorkoutContext()).draft[1], {
    exerciseId: 'lying-leg-raise', sets: [set(0, 15)],
  });
});

test('a v12 catalog gives the two seated cable rows separate entries and preserves the existing history', async (t) => {
  const { db, sql, store } = await sandbox(t);
  const wide = 'seated-cable-row';
  const close = 'close-grip-seated-cable-row';
  db.prepare('DELETE FROM exercises WHERE id = ?').run(close);
  db.prepare('UPDATE exercises SET name = ? WHERE id = ?').run('Seated Cable Row', wide);
  const machineId = 'machine-variant/seated-cable-row/cybex';
  db.prepare('INSERT INTO exercises (id, name, muscle_group, sub_target) VALUES (?, ?, ?, ?)')
    .run(machineId, 'Seated Cable Row · Cybex', 'Back', 'Upper Back');
  await store.addSet(wide, set(50));
  const workout = await store.finishDraft();
  db.exec('PRAGMA user_version = 12');

  const upgraded = await createWorkoutRepository(sql);
  const { catalog } = await upgraded.loadWorkoutContext();
  assert.deepEqual([wide, close, machineId].map((id) => {
    const { name, subTarget } = catalog.find((exercise) => exercise.id === id);
    return [name, subTarget];
  }), [
    ['Seated Cable Row (Wide Grip)', 'Upper Back'],
    ['Seated Cable Row (Close Grip)', 'Lats'],
    ['Seated Cable Row (Wide Grip) · Cybex', 'Upper Back'],
  ]);
  assert.deepEqual((await upgraded.getWorkout(workout.id)).exercises, [{ exerciseId: wide, sets: [set(50)] }]);
  await upgraded.addSet(close, set(30));
  assert.deepEqual((await upgraded.getDraft()).exercises, [{ exerciseId: close, sets: [set(30)] }]);
});

test('normal routine restoration uses saved targets after a deload and freezes the workout plan across edits', async (t) => {
  const { store, setNow } = await sandbox(t);
  const bench = 'barbell-bench-press';
  const normal = trainingRoutine(bench, 60, 8, 3);
  const deload = trainingRoutine(bench, 50, 6, 3);
  await store.saveRoutine(normal);
  await store.startRoutine(deload);
  for (const routineSlot of [0, 1, 2]) await store.addSet(bench, { ...set(50, 6), routineSlot });
  const light = await store.finishRankedWorkout();
  assert.equal(light.grade, 'A');
  assert.equal(light.newTrainingDay, true);
  assert.equal(workingVolume(light.workout.exercises), 900);
  assert.deepEqual((await store.loadWorkoutContext()).routines, [normal]);

  setNow(at(23));
  const active = await store.startRoutine(normal);
  assert.equal(active.previous[bench][0].weightKg, 50);
  assert.equal(active.plan[0].target.weightKg, 60);
  assert.equal(active.plan[0].target.minReps, 8);
  await store.addSet(bench, { ...set(20, 10), isWarmup: true });
  await store.addSet(bench, { ...set(60, 8), routineSlot: 0 });
  await store.addSet(bench, { ...set(60, 8), routineSlot: 1 });
  await store.addSet(bench, { ...set(60, 7), routineSlot: 2 });
  const revised = trainingRoutine(bench, 70, 5, 3);
  await store.saveRoutine(revised);
  const finished = await store.finishRankedWorkout();
  assert.equal(finished.grade, 'S');
  assert.equal(finished.recordCount, 1);
  assert.equal(finished.hits, 2);
  assert.equal(finished.completedSets, 3);
  assert.equal(workingVolume(finished.workout.exercises), 1380);
  const historic = await store.getHistoryWorkout(finished.workout.id);
  assert.equal(historic.assessment.grade, 'S');
  assert.equal(historic.assessment.plan[2].target.minReps, 8);
  assert.equal(workingVolume(historic.workout.exercises), 1380);
  assert.equal((await store.loadWorkoutContext()).routines[0].lifts[0].targets[0].weightKg, 70);
});

test('v10 upgrades keep weights and preserve machine-specific pins through restart, grading, and progress', async (t) => {
  const { db, sql, store } = await sandbox(t);
  const machine = 'lat-pulldown-machine';
  await store.addSet(machine, set(40, 12));
  const weighted = await store.finishDraft();
  db.exec('ALTER TABLE set_entries DROP COLUMN pin_level; PRAGMA user_version = 10;');

  let now = at(23);
  const upgraded = await createWorkoutRepository(sql, () => now);
  const named = await upgraded.saveNamedMachine(machine, 'By the window');
  assert.equal((await upgraded.saveNamedMachine(machine, ' BY THE WINDOW ')).id, named.id);
  const settings = await upgraded.getAppPreferences();
  await upgraded.saveAppPreferences({ ...settings, weightUnit: 'lb', pinLevelExerciseIds: [named.id] });
  const routine = { id: 'pulldown', name: 'Pulldown', lifts: [
    { exerciseId: named.id, setCount: 1, targets: [{ weightKg: 35, pinLevel: 5, minReps: 10 }] },
  ] };

  const first = await upgraded.startRoutine(routine);
  assert.equal(first.plan[0].target.pinLevel, 5);
  await assert.rejects(upgraded.addSet(named.id, { weightKg: 0, pinLevel: 2.5, reps: 10, routineSlot: 0 }), /pin level/);
  await upgraded.addSet(named.id, { weightKg: 0, pinLevel: 5, reps: 10, routineSlot: 0 });
  const pinned = await upgraded.finishRankedWorkout();
  assert.equal(pinned.grade, 'A');
  assert.equal(workingVolume(pinned.workout.exercises), 0);

  now = at(24);
  const reopened = await createWorkoutRepository(sql, () => now);
  assert.deepEqual((await reopened.getAppPreferences()).pinLevelExerciseIds, [named.id]);
  assert.deepEqual((await reopened.getWorkout(weighted.id)).exercises, weighted.exercises);
  assert.equal((await reopened.getHistoryDay('2026-11-23'))[0].lifts[0].highlight.pinLevel, 5);
  assert.deepEqual((await reopened.getLiftRecords(named.id)).bestRepsByPin, { 5: 10 });
  assert.equal((await reopened.getLiftPerformance(named.id, 'pin', 'all')).points[0].value, 20 / 3);
  assert.equal((await reopened.getLiftPerformance(named.id, 'weight', 'all')).sessionCount, 0);
  assert.equal((await reopened.getLiftPerformance(machine, 'pin', 'all')).sessionCount, 0);
  assert.equal((await reopened.getLiftPerformance(machine, 'weight', 'all')).points[0].value, 40);

  const next = await reopened.startRoutine(routine);
  assert.equal(next.previous[named.id][0].pinLevel, 5);
  await reopened.addSet(named.id, { weightKg: 0, pinLevel: 5, reps: 12, routineSlot: 0 });
  const record = await reopened.finishRankedWorkout();
  assert.equal(record.grade, 'S');
  assert.deepEqual(record.highlights, [{ exerciseId: named.id, kind: 'reps', pinLevel: 5, before: 10, after: 12 }]);

  now = at(25);
  await reopened.startRoutine(routine);
  await reopened.saveAppPreferences({ ...settings, pinLevelExerciseIds: [] });
  await reopened.addSet(named.id, { weightKg: 35, reps: 10, routineSlot: 0 });
  const switched = await reopened.finishRankedWorkout();
  assert.equal(switched.plan[0].target.weightKg, 35);
  assert.equal(switched.grade, 'A');
  assert.equal(workingVolume(switched.workout.exercises), 350);
  assert.deepEqual((await reopened.getLiftRecords(named.id)).bestRepsByPin, { 5: 12 });

  now = at(26);
  await reopened.addSet(named.id, { weightKg: 0, pinLevel: 15, reps: 7 });
  await reopened.finishRankedWorkout();
  now = at(27);
  await reopened.addSet(named.id, { weightKg: 0, pinLevel: 17, reps: 9, isWarmup: true });
  await reopened.addSet(named.id, { weightKg: 0, pinLevel: 15, reps: 9 });
  await reopened.addSet(named.id, { weightKg: 0, pinLevel: 16, reps: 4 });
  await reopened.finishRankedWorkout();
  const { points } = await reopened.getLiftPerformance(named.id, 'pin', 'all');
  assert.deepEqual(points.slice(-2).map(({ pinLevel, reps, value }) => ({ pinLevel, reps, value })), [
    { pinLevel: 15, reps: 7, value: 18.5 },
    { pinLevel: 15, reps: 9, value: 19.5 },
  ]);
});

test('inline warm-ups leave the working slot free and removing a blank extra preserves later logs', async (t) => {
  const { store, setNow } = await sandbox(t);
  const routine = { id: 'lower', name: 'Lower', lifts: [{ exerciseId: squat, setCount: 2 }] };
  await store.startRoutine(routine);
  await store.addSet(squat, { ...set(25, 10), routineSlot: 0, isWarmup: true }, true);
  setNow(at(22, 13));
  await store.addSet(squat, { ...set(55, 8), routineSlot: 0 }, true);
  await store.updateActiveRoutine({ ...routine, lifts: [{ exerciseId: squat, setCount: 4 }] });
  setNow(at(22, 14));
  await store.addSet(squat, { ...set(55, 7), routineSlot: 3 }, true);
  const { active, draft } = await store.removeSlot(squat, 2);
  assert.equal(active.routine.lifts[0].setCount, 3);
  assert.deepEqual(draft.exercises[0].sets.map((set) => set.routineSlot), [0, 0, 2]);
  const original = draft.exercises[0].sets[2];
  await store.removeSet(squat, 2);
  assert.deepEqual((await store.restoreSet(squat, 2, original)).exercises, draft.exercises);
  const result = await store.finishRankedWorkout();
  assert.deepEqual(result.workout.exercises[0].sets.map((set) => [set.routineSlot, !!set.isWarmup]), [[0, true], [0, false], [2, false]]);
  assert.equal(result.completedSets, 1);
});

test('undoing an extra set log keeps its slot, while removing the extra drops both', async (t) => {
  const { store } = await sandbox(t);
  const routine = { id: 'lower', name: 'Lower', lifts: [{ exerciseId: squat, setCount: 2 }] };
  await store.startRoutine(routine);
  await store.updateActiveRoutine({ ...routine, lifts: [{ exerciseId: squat, setCount: 4 }] });
  const extra = { ...set(50, 8), routineSlot: 2 };
  await store.addSet(squat, extra);
  await store.addSet(squat, { ...set(55, 7), routineSlot: 3 });
  await store.removeSet(squat, 0);
  const { activeRoutine } = await store.loadWorkoutContext();
  assert.equal(activeRoutine.routine.lifts[0].setCount, 4);
  await store.addSet(squat, extra);
  const { active, draft } = await store.removeSlot(squat, 2);
  assert.equal(active.routine.lifts[0].setCount, 3);
  assert.deepEqual(draft.exercises[0].sets, [{ ...set(55, 7), routineSlot: 2 }]);
});

test('deleting a planned set shifts the current session targets and logs', async (t) => {
  const { store } = await sandbox(t);
  const targets = [{ weightKg: 45 }, { weightKg: 55 }, { weightKg: 65 }];
  const routine = { id: 'lower', name: 'Lower', lifts: [{ exerciseId: squat, setCount: 3, targets }] };
  await store.saveRoutine(routine);
  await store.startRoutine(routine);
  await store.addSet(squat, { ...set(45, 10), routineSlot: 0 });
  await store.addSet(squat, { ...set(65, 8), routineSlot: 2 });

  const { active, draft } = await store.removeSlot(squat, 0);
  assert.deepEqual(active.routine.lifts[0].targets, targets.slice(1));
  assert.deepEqual(active.plan.map(({ slot, target }) => [slot, target.weightKg]), [[0, 55], [1, 65]]);
  assert.deepEqual(draft.exercises[0].sets, [{ ...set(65, 8), routineSlot: 1 }]);
  await store.removeSlot(squat, 0);
  const empty = await store.removeSlot(squat, 0);
  assert.equal(empty.active.routine.lifts[0].setCount, 0);
  assert.deepEqual(empty.active.plan, []);
  assert.deepEqual(empty.draft.exercises, []);
  const withNewSet = { ...empty.active.routine, lifts: [{ exerciseId: squat, setCount: 1 }] };
  await store.updateActiveRoutine(withNewSet);
  await store.addSet(squat, { ...set(60, 8), routineSlot: 0 });
  await store.finishRankedWorkout({ updateRoutine: true });
  const { routines } = await store.loadWorkoutContext();
  assert.deepEqual(routines, [routine]);
});

test('automatic rep targets follow the latest five sessions, including partial same-day workouts', async (t) => {
  const { store, setNow } = await sandbox(t);
  const routine = { id: 'lower', name: 'Lower', lifts: [{ exerciseId: squat, setCount: 2 }] };

  await store.startRoutine(routine);
  await store.addSet(squat, { ...set(60, 12), routineSlot: 0 });
  await store.addSet(squat, { ...set(60, 10), routineSlot: 1 });
  await store.finishRankedWorkout();

  for (const [index, reps] of [11, 10, 9, 8, 7, 6].entries()) {
    setNow(at(23, 8 + index));
    await store.startRoutine(routine);
    await store.addSet(squat, { ...set(60, 20), routineSlot: 0, isWarmup: true });
    await store.addSet(squat, { ...set(60, reps), routineSlot: 0 });
    await store.finishRankedWorkout();
  }

  setNow(at(23, 18));
  const active = await store.startRoutine(routine);
  assert.deepEqual(active.plan.map(({ target }) => target.minReps), [8, 10]);
  assert.deepEqual(active.routine, routine);
});

test('workout resume keeps pending edits and scroll across reopening and isolates them by session', async (t) => {
  const { sql, store, setNow } = await sandbox(t);
  const routine = { id: 'resume', name: 'Resume', lifts: [{ exerciseId: squat, setCount: 2 }] };
  const active = await store.startRoutine(routine);
  const resume = {
    session: active.startedAt, offset: 1234, exerciseId: squat,
    values: { [squat + ':1']: { weight: '60', reps: '9', bodyweight: '', weighted: true, warmup: false, unit: 'kg' } },
  };
  await store.saveWorkoutResume(resume);
  const reopened = await createWorkoutRepository(sql, () => at(23));
  assert.deepEqual((await reopened.loadWorkoutContext()).workoutResume, resume);
  await store.discardDraft();
  setNow(at(24));
  await store.startRoutine(routine);
  await store.saveWorkoutResume(resume);
  assert.equal((await store.loadWorkoutContext()).workoutResume, null);
});

test('a Light Day survives SQLite resume, keeps the template and is excluded from Auto history', async (t) => {
  const { sql, store, setNow } = await sandbox(t);
  const routine = { id: 'light-day', name: 'Leg day', lifts: [
    { exerciseId: squat, setCount: 2, targets: [{ weightKg: 50, minReps: 5 }] },
    { exerciseId: deadlift, setCount: 1 },
  ] };
  await store.saveRoutine(routine);
  const light = await store.startRoutine(routine, true);
  assert.deepEqual(light.routine.lifts.map(({ setCount }) => setCount), [1, 1]);
  await store.addSet(squat, { ...set(50), routineSlot: 0 });

  const reopened = await createWorkoutRepository(sql, () => at(22));
  assert.deepEqual((await reopened.loadWorkoutContext()).activeRoutine, JSON.parse(JSON.stringify(light)));
  const result = await reopened.finishRankedWorkout({ sleepRating: 2, updateRoutine: true });
  assert.equal(result.plannedSets, 2);
  assert.equal(result.hits, 1);
  assert.equal(result.workout.lightDay, true);
  const saved = (await reopened.getHistoryWorkout(result.workout.id)).workout;
  assert.equal(saved.sleepRating, 2);
  assert.equal(saved.energyRating, undefined);
  assert.equal(saved.lightDay, true);
  assert.deepEqual(await reopened.listCheckInWorkouts(at(20), at(24)), []);
  const [rated] = await reopened.listRatedWorkouts('2026-11-01', at(24));
  assert.equal(rated.id, saved.id);
  assert.equal(rated.localTrainingDay, '2026-11-22');
  assert.deepEqual([rated.sleepRating, rated.lightDay], [2, true]);

  setNow(at(23));
  const regular = await store.startRoutine(routine);
  assert.deepEqual(regular.routine, routine);
  assert.deepEqual(regular.previous[squat], []);
  assert.deepEqual(regular.recentSets[squat], []);
  assert.equal(regular.plan.find(({ exerciseId, slot }) => exerciseId === squat && slot === 1).target.weightKg, undefined);
  await store.addSet(squat, { ...set(50), routineSlot: 0 });
  const regularResult = await store.finishRankedWorkout({ sleepRating: 4, energyRating: 5 });
  const [recent] = await store.listCheckInWorkouts(at(20), at(24));
  assert.equal(recent.id, regularResult.workout.id);
  assert.deepEqual([recent.sleepRating, recent.energyRating, recent.lightDay], [4, 5, undefined]);
  assert.deepEqual((await store.loadWorkoutContext()).routines, [routine]);
});

test('the weekly program repeats by weekday and references saved routines across restarts', async (t) => {
  const { store, sql } = await sandbox(t);
  const { weekdayIndex } = await import('../src/weekly-routine.ts');
  const upper = { id: 'upper', name: 'Upper', lifts: [{ exerciseId: 'barbell-bench-press', setCount: 1 }] };
  const lower = { id: 'lower', name: 'Lower', lifts: [{ exerciseId: squat, setCount: 1 }] };
  await store.saveRoutine(upper);
  await store.saveRoutine(lower);
  const week = ['upper', 'lower', null, 'upper', 'lower', null, null];
  await store.saveWeeklyRoutine(week);
  await store.saveRoutine({ ...upper, name: 'Push' });
  const reopened = await createWorkoutRepository(sql);
  const context = await reopened.loadWorkoutContext();
  assert.deepEqual(context.weeklyRoutine, week);
  assert.equal(context.routines.find(item => item.id === week[0]).name, 'Push');
  for (const day of [21, 28, 35]) assert.equal(week[weekdayIndex(new Date(2026, 11, day))], 'upper');
  assert.equal(weekdayIndex(new Date(2026, 11, 27)), 6);
  await assert.rejects(reopened.saveWeeklyRoutine(['missing', ...week.slice(1)]));
  await assert.rejects(reopened.saveWeeklyRoutine([]));
  await reopened.startRoutine(lower);
  await reopened.addSet(squat, { ...set(50), routineSlot: 0 });
  await reopened.deleteRoutine('upper');
  const remaining = [null, 'lower', null, null, 'lower', null, null];
  assert.deepEqual((await reopened.loadWorkoutContext()).weeklyRoutine, remaining);
  await reopened.finishRankedWorkout();
  assert.deepEqual((await reopened.loadWorkoutContext()).weeklyRoutine, remaining);
});

test('SQLite exercise records link pin improvements to the correct machine and session', async t => {
  const { store, setNow, sql } = await sandbox(t);
  const base = 'lat-pulldown-machine';
  const machine = await store.saveNamedMachine(base, 'Window');
  await store.addSet(base, set(45));
  await store.addSet(machine.id, { ...set(0, 7), pinLevel: 5 });
  await store.finishRankedWorkout();
  setNow(at(23));
  await store.addSet(machine.id, { ...set(0, 9), pinLevel: 5 });
  await store.addSet(machine.id, { ...set(0, 12), pinLevel: 8, isWarmup: true });
  const result = await store.finishRankedWorkout();
  const before = sql.writes.length;
  const records = await store.getExerciseRecords(machine.id);
  assert.equal(records.bestSets.length, 1);
  assert.equal(records.bestSets[0].set.reps, 9);
  assert.equal(records.estimate, undefined);
  assert.deepEqual(records.improvements, [{ day: '2026-11-23', workoutId: result.workout.id, changes: result.highlights }]);
  assert.equal((await store.getExerciseRecords(base)).bestSets[0].set.weightKg, 45);
  assert.equal(sql.writes.length, before);
});

test('SQLite recap replays saved gains and finish order without any writes', async t => {
  const { replayWorkout } = await import('../src/workout-replay.ts');
  const { store, sql, setNow } = await sandbox(t);
  const bench = 'barbell-bench-press';
  await store.setMuscleGoal('chest', 3);
  await store.addSet(bench, { ...set(50), loggedAtMs: 10 });
  await store.addSet(deadlift, set(70));
  await store.addSet(squat, { ...set(60), loggedAtMs: 20 });
  await store.addSet(bench, { ...set(55), loggedAtMs: 30 });
  setNow(at(22, 13));
  const result = await store.finishRankedWorkout();
  const before = sql.writes.length;
  assert.deepEqual((await store.getHistoryDay('2026-11-22'))[0].lifts.map(lift => lift.exerciseId), [squat, bench, deadlift]);
  assert.equal((await store.getHomeTrainingHistory()).durationSeconds, 3600);
  const { id, exercises } = result.workout;
  const replay = replayWorkout(await store.getHistoryWorkout(id));
  assert.ok(replay.muscleGoalGains.length);
  assert.deepEqual(replay.muscleGoalGains, result.muscleGoalGains);
  assert.equal(sql.writes.length, before);
  await store.updateWorkout(id, exercises.slice(1), exercises);
  assert.deepEqual(replayWorkout(await store.getHistoryWorkout(id)).muscleGoalGains, []);
});
