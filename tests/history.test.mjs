import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';

import { calendarDays, largestMuscleShareChange, muscleRangeStart, previousMusclePeriod, muscleSetBreakdown, shiftMonth, workoutChartTarget } from '../src/history.ts';
import { createWorkoutRepository } from '../src/storage/workout-repository.ts';

function temporaryDatabase(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const queries = [];
  const adapter = {
    exec: async (sql) => db.exec(sql),
    run: async (sql, ...params) => db.prepare(sql).run(...params),
    first: async (sql, ...params) => {
      queries.push({ sql, params });
      return db.prepare(sql).get(...params) ?? null;
    },
    all: async (sql, ...params) => {
      queries.push({ sql, params });
      return db.prepare(sql).all(...params);
    },
  };
  function plan({ sql, params }) {
    return db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...params).map(({ detail }) => detail).join('\n');
  }
  return { db, adapter, queries, plan };
}

test('month grid is Monday-first and handles leap days and year boundaries', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  const leap = calendarDays('2024-02');
  assert.equal(leap[3], '2024-02-01');
  assert.equal(leap.filter(Boolean).at(-1), '2024-02-29');
  assert.equal(calendarDays('2026-11').length, 42);
});

test('history reads the month, day, and one workout independently', async (t) => {
  const { db, adapter, queries } = temporaryDatabase(t);
  let now = new Date(2026, 10, 18, 10);
  const store = await createWorkoutRepository(adapter, () => now);
  await store.addSet('barbell-squat', { weightKg: 100, reps: 5, isWarmup: true });
  await store.addSet('barbell-squat', { weightKg: 60, reps: 7 });
  await store.addSet('barbell-squat', { weightKg: 65, reps: 5 });
  await store.addSet('deadlift', { weightKg: 80, reps: 5, isWarmup: true });
  const first = await store.finishDraft();

  now = new Date(2026, 10, 18, 18);
  await store.addSet('dips', { weightKg: 0, reps: 8 });
  await store.addSet('dips', { weightKg: 0, reps: 10 });
  const second = await store.finishDraft();
  now = new Date(2026, 9, 31, 23);
  await store.addSet('barbell-squat', { weightKg: 70, reps: 5 });
  await store.finishDraft();
  await store.addSet('deadlift', { weightKg: 60, reps: 5 });

  queries.length = 0;
  const context = await store.loadWorkoutContext();
  assert.equal(context.draft.length, 1);
  assert.ok(context.catalog.length);
  assert.equal(queries.length, 2);
  assert.ok(queries.every(({ sql }) => !/workout_sessions|set_entries/.test(sql)));

  assert.deepEqual((await store.getHistoryMonth('2026-11')).map((row) => ({ ...row })), [{ day: '2026-11-18', workoutCount: 2 }]);
  assert.deepEqual((await store.getHistoryMonth('2026-10')).map((row) => ({ ...row })), [{ day: '2026-10-31', workoutCount: 1 }]);
  assert.deepEqual(await store.getHistoryDay('2026-11-19'), []);
  const recap = await store.getHistoryDay('2026-11-18');
  assert.deepEqual(recap.map(({ id }) => id), [second.id, first.id]);
  assert.deepEqual(recap[0].lifts[0], { exerciseId: 'dips', totalSets: 2, workingSets: 2, highlight: { weightKg: 0, reps: 10 } });
  assert.deepEqual(recap[1].lifts, [
    { exerciseId: 'barbell-squat', totalSets: 3, workingSets: 2, highlight: { weightKg: 65, reps: 5 } },
    { exerciseId: 'deadlift', totalSets: 1, workingSets: 0, highlight: null },
  ]);
  assert.deepEqual(await store.getWorkout(first.id), first);

  db.prepare('UPDATE workout_sessions SET duration_seconds = ? WHERE id = ?').run(3_600, first.id);
  db.prepare('UPDATE workout_sessions SET duration_seconds = ? WHERE id = ?').run(900, second.id);
  assert.deepEqual(await store.getHistoryMonthOverview('2026-11'), {
    days: [{ day: '2026-11-18', workoutCount: 2 }], workouts: 2, volumeKg: 745, durationSeconds: 4_500, workingSets: 4,
  });
  assert.deepEqual(await store.getHistoryMonthOverview('2026-09'), {
    days: [], workouts: 0, volumeKg: 0, durationSeconds: 0, workingSets: 0,
  });
});

test('calendar and recap queries use the training-day index with 6,000 workouts', async (t) => {
  const { db, adapter, queries, plan } = temporaryDatabase(t);
  const store = await createWorkoutRepository(adapter);
  db.exec(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 6000)
    INSERT INTO workout_sessions (id, completed_at, training_day, duration_seconds)
    SELECT printf('history-%05d', i), strftime('%Y-%m-%dT%H:%M:%fZ', '2010-01-01', '+' || i || ' days'),
      date('2010-01-01', '+' || i || ' days'), 100 FROM n;
    INSERT INTO exercise_logs SELECT id, 'barbell-squat', 0 FROM workout_sessions;
    INSERT INTO set_entries (session_id, exercise_id, position, reps, weight_kg)
      SELECT session_id, exercise_id, 0, 5, 60 FROM exercise_logs;
  `);
  queries.length = 0;
  assert.equal((await store.getHistoryMonth('2025-02')).length, 28);
  assert.equal((await store.getHistoryDay('2025-02-03')).length, 1);
  assert.equal(queries.length, 2);
  assert.doesNotMatch(queries[0].sql, /exercise_logs|set_entries/);
  assert.match(plan(queries[0]), /SEARCH workout_sessions USING INDEX workout_training_day_idx/);
  assert.match(plan(queries[1]), /SEARCH workout_sessions USING INDEX workout_training_day_idx/);
  queries.length = 0;
  const { days, ...totals } = await store.getHistoryMonthOverview('2025-02');
  assert.equal(days.length, 28);
  assert.deepEqual(totals, { workouts: 28, volumeKg: 8400, durationSeconds: 2800, workingSets: 28 });
  assert.equal(queries.length, 2);
  assert.match(plan(queries[1]), /SEARCH s USING INDEX workout_training_day_idx/);
});

test('Home loads distinct training days and one compact last-workout summary', async (t) => {
  const { adapter, queries, plan } = temporaryDatabase(t);
  let now = new Date(2026, 10, 15, 12);
  const store = await createWorkoutRepository(adapter, () => now);
  assert.deepEqual(await store.getHomeTrainingHistory(), {
    weekStart: '2026-11-09', trainingDays: [], workingSets: 0, volumeKg: 0, latest: null,
  });

  for (const [day, hour] of [[15, 12], [16, 12], [16, 18], [18, 12]]) {
    now = new Date(2026, 10, day, hour);
    await store.addSet('barbell-squat', { weightKg: 60, reps: 5 });
    await store.addSet('deadlift', { weightKg: 80, reps: 4 });
    if (day === 18) {
      await store.addSet('barbell-squat', { weightKg: 20, reps: 5, isWarmup: true });
      await store.addSet('lying-leg-raise', { weightKg: 0, bodyweightKg: 70, reps: 5 });
      await store.addSet('leg-extension', { weightKg: 0, pinLevel: 4, reps: 10 });
    }
    await store.finishDraft();
  }
  queries.length = 0;
  const recap = await store.getHomeTrainingHistory();
  assert.equal(recap.weekStart, '2026-11-16');
  assert.deepEqual(recap.trainingDays, ['2026-11-16', '2026-11-18']);
  assert.equal(recap.workingSets, 8);
  assert.equal(recap.volumeKg, 2410);
  assert.equal(recap.estimatedVolume, true);
  assert.deepEqual({ ...recap.latest }, { day: '2026-11-18', totalSets: 5, exerciseId: 'barbell-squat' });
  assert.equal(queries.length, 2);
  assert.match(plan(queries[0]), /SEARCH s USING INDEX workout_training_day_idx/);
  assert.match(plan(queries[1]), /SEARCH s USING INDEX workout_history_idx/);
});

test('lift trend returns one best eligible set per workout and bounds the series to 12 points', async (t) => {
  const { adapter, queries, plan } = temporaryDatabase(t);
  let now = new Date(2026, 10, 1, 12);
  const store = await createWorkoutRepository(adapter, () => now);
  for (let day = 1; day <= 15; day += 1) {
    now = new Date(2026, 10, day, 12);
    await store.addSet('barbell-squat', { weightKg: 100, reps: 6, isWarmup: true });
    await store.addSet('barbell-squat', { weightKg: 90, reps: 11 });
    await store.addSet('barbell-squat', { weightKg: 60, reps: 7 });
    await store.addSet('barbell-squat', { weightKg: 65, reps: 5 });
    await store.addSet('dips', { weightKg: 0, reps: 8 });
    await store.finishDraft();
  }

  now = new Date(2026, 10, 16, 12);
  await store.addSet('barbell-squat', { weightKg: 100, reps: 2, isWarmup: true });
  await store.finishDraft();

  queries.length = 0;
  const points = await store.getLiftTrend('barbell-squat');
  assert.equal(queries.length, 1);
  assert.match(plan(queries[0]), /exercise_usage_idx/);
  assert.equal(points.length, 12);
  assert.equal(points[0].day, '2026-11-04');
  assert.equal(points.at(-1).day, '2026-11-15');
  assert.equal(new Set(points.map(({ id }) => id)).size, 12);
  assert.ok(points.every(({ weightKg, reps, estimate }) => weightKg === 65 && reps === 5 && Math.abs(estimate - 75.8333333) < 0.0001));
  assert.deepEqual(await store.getLiftTrend('dips'), []);
});

test('Progress filters date ranges and measures while preserving actual sets and all-time records', async (t) => {
  const { adapter, queries, plan } = temporaryDatabase(t);
  let now = new Date(2026, 7, 10, 12);
  const store = await createWorkoutRepository(adapter, () => now);
  await store.addSet('barbell-squat', { weightKg: 72.5, reps: 5 });
  await store.finishDraft();
  now = new Date(2026, 9, 10, 12);
  await store.addSet('barbell-squat', { weightKg: 60, reps: 7 });
  await store.finishDraft();
  now = new Date(2026, 10, 20, 12);
  await store.addSet('barbell-squat', { weightKg: 64, reps: 5 });
  await store.addSet('barbell-squat', { weightKg: 90, reps: 12 });
  await store.addSet('barbell-squat', { weightKg: 120, reps: 3, isWarmup: true });
  await store.finishDraft();
  now = new Date(2026, 10, 23, 12);

  queries.length = 0;
  const month = await store.getLiftPerformance('barbell-squat', 'strength', 'month');
  assert.equal(month.sessionCount, 1);
  assert.equal(month.points[0].weightKg, 64);
  assert.equal(month.points[0].reps, 5);
  assert.equal(queries.length, 1);
  assert.match(plan(queries[0]), /exercise_usage_idx/);

  const quarter = await store.getLiftPerformance('barbell-squat', 'weight', 'quarter');
  assert.deepEqual(quarter.points.map(({ weightKg, reps, value }) => [weightKg, reps, value]), [
    [60, 7, 60], [90, 12, 90],
  ]);
  assert.equal((await store.getLiftPerformance('barbell-squat', 'strength', 'all')).points.length, 3);
  const records = await store.getLiftRecords('barbell-squat');
  assert.equal(records.heaviestWeight, 90);
  assert.ok(Math.abs(records.bestEstimate - (72.5 * (1 + 5 / 30))) < 0.0001);
  assert.deepEqual({ ...(await store.getLiftRecords('deadlift')) }, { bestEstimate: null, heaviestWeight: null });
});

test('a long all-time chart samples display points and keeps the first and two latest sets', async (t) => {
  const { db, adapter } = temporaryDatabase(t);
  const store = await createWorkoutRepository(adapter, () => new Date(2026, 10, 23));
  db.exec(`
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 180)
    INSERT INTO workout_sessions (id, completed_at, training_day, duration_seconds)
    SELECT printf('progress-%03d', i), strftime('%Y-%m-%dT%H:%M:%fZ', '2025-01-01', '+' || i || ' days'),
      date('2025-01-01', '+' || i || ' days'), 3000 FROM n;
    INSERT INTO exercise_logs SELECT id, 'barbell-squat', 0 FROM workout_sessions;
    INSERT INTO set_entries (session_id, exercise_id, position, reps, weight_kg)
      SELECT session_id, exercise_id, 0, 5, 60 FROM exercise_logs;
  `);
  const result = await store.getLiftPerformance('barbell-squat', 'strength', 'all');
  assert.equal(result.sessionCount, 180);
  assert.ok(result.points.length <= 72);
  assert.equal(result.points[0].id, 'progress-001');
  assert.deepEqual(result.points.slice(-2).map(({ id }) => id), ['progress-179', 'progress-180']);
  const visible = new Set(result.points.map(({ id }) => id));
  const omitted = Array.from({ length: 180 }, (_, index) => `progress-${String(index + 1).padStart(3, '0')}`)
    .find((id) => !visible.has(id));
  assert.ok(omitted);
  const focused = await store.getLiftPerformance('barbell-squat', 'strength', 'all', omitted);
  assert.ok(focused.points.some(({ id }) => id === omitted));
  assert.equal(focused.points.length, result.points.length + 1);
});

test('bodyweight charts plot the best working rep count per session and link from History', async (t) => {
  const { adapter } = temporaryDatabase(t);
  let now = new Date(2026, 10, 18, 12);
  const store = await createWorkoutRepository(adapter, () => now);
  await store.addSet('dips', { weightKg: 0, reps: 18, isWarmup: true });
  await store.addSet('dips', { weightKg: 0, reps: 12 });
  await store.addSet('dips', { weightKg: 0, reps: 10 });
  const unweighted = await store.finishDraft();
  now = new Date(2026, 10, 21, 12);
  await store.addSet('dips', { weightKg: 5, reps: 8 });
  await store.addSet('close-grip-pull-ups', { weightKg: 0, reps: 7 });
  await store.finishDraft();

  assert.deepEqual(workoutChartTarget(unweighted, unweighted.exercises[0].sets, 'dips'), {
    workoutId: unweighted.id, completedAt: unweighted.completedAt, metric: 'reps',
  });
  const dips = await store.getLiftPerformance('dips', 'reps', 'all');
  assert.deepEqual(dips.points.map(({ value, weightKg }) => [value, weightKg]), [[12, 0], [8, 5]]);
  assert.equal((await store.getLiftPerformance('dips', 'weight', 'all')).sessionCount, 1);
  assert.equal((await store.getLiftPerformance('close-grip-pull-ups', 'reps', 'all')).points[0].value, 7);
});

test('History reads compact assessments and leaves sessions without saved grades ungraded', async (t) => {
  const { db, adapter, queries, plan } = temporaryDatabase(t);
  let now = new Date(2026, 10, 20, 10);
  let store = await createWorkoutRepository(adapter, () => now);
  await store.addSet('barbell-squat', { weightKg: 70, reps: 1 });
  const legacy = await store.finishDraft();

  // Simulate opening a phone DB from before rank snapshots existed.
  db.exec('DROP TABLE workout_rank_results; PRAGMA user_version = 2;');
  store = await createWorkoutRepository(adapter, () => now);
  now = new Date(2026, 10, 21, 10);
  await store.startRoutine({ id: 'test-squat', name: 'Squat', lifts: [
    { exerciseId: 'barbell-squat', setCount: 1, targets: [{ weightKg: 80, minReps: 1 }] },
  ] });
  await store.addSet('barbell-squat', { weightKg: 80, reps: 1, routineSlot: 0 });
  const result = await store.finishRankedWorkout();
  assert.equal(result.grade, 'S');

  queries.length = 0;
  assert.deepEqual(await store.getHistoryMonth('2026-11'), [
    { day: '2026-11-20', workoutCount: 1 },
    { day: '2026-11-21', workoutCount: 1, recordCount: 1, routineName: 'Squat' },
  ]);
  const [summary] = await store.getHistoryDay('2026-11-21');
  assert.deepEqual(summary.rank, { grade: 'S', recordCount: 1 });
  assert.equal(queries.length, 2);
  assert.ok(queries.every(({ sql }) => !/\br\.detail\b|\bjson_group_array\b/.test(sql)));
  assert.match(plan(queries[1]), /SEARCH workout_sessions USING INDEX workout_training_day_idx/);

  queries.length = 0;
  const saved = await store.getHistoryWorkout(result.workout.id);
  assert.equal(queries.length, 1);
  assert.equal(saved.assessment.grade, result.grade);
  assert.deepEqual(saved.assessment.highlights, result.highlights);
  assert.equal(saved.reconstructed, false);

  const earlier = await store.getHistoryWorkout(legacy.id);
  assert.equal(earlier.reconstructed, false);
  assert.equal(earlier.rank, null);
  assert.equal(earlier.assessment, undefined);
  assert.deepEqual(earlier.workout, legacy);

  await store.deleteWorkout(legacy.id);
  const corrected = await store.getHistoryWorkout(result.workout.id);
  assert.deepEqual(corrected.workout, saved.workout);
  assert.deepEqual(await store.getHistoryMonth('2026-11'), [{ day: '2026-11-21', workoutCount: 1, routineName: 'Squat' }]);
  assert.equal(corrected.assessment.grade, 'A');
  assert.equal(corrected.assessment.training.days, 1);
  await store.deleteWorkout(result.workout.id);
  assert.equal((await store.getHistoryMonth('2026-11')).length, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM workout_rank_results').get().count, 0);
});

test('a failed assessment snapshot write rolls back the workout and preserves the draft', async (t) => {
  const { db, adapter } = temporaryDatabase(t);
  const store = await createWorkoutRepository(adapter, () => new Date(2026, 10, 21, 10));
  await store.addSet('barbell-squat', { weightKg: 70, reps: 1 });
  db.exec(`
    CREATE TRIGGER reject_rank_result BEFORE INSERT ON workout_assessments
    BEGIN SELECT RAISE(ABORT, 'assessment snapshot failed'); END
  `);
  await assert.rejects(store.finishRankedWorkout(), /assessment snapshot failed/);
  assert.deepEqual(await store.getHistoryDay('2026-11-21'), []);
  assert.equal((await store.getDraft()).exercises[0].sets.length, 1);
});

test('an edited high-rep workout links to Top weight and retains its exact session', async (t) => {
  const { adapter } = temporaryDatabase(t);
  let now = new Date(2026, 10, 23, 10);
  const store = await createWorkoutRepository(adapter, () => now);
  const exerciseId = 'barbell-squat';
  await store.addSet(exerciseId, { weightKg: 2, reps: 5 });
  const original = await store.finishDraft();

  now = new Date(2026, 10, 23, 13);
  await store.addSet(exerciseId, { weightKg: 60, reps: 5 });
  const later = await store.finishDraft();
  const sets = [{ weightKg: 2, reps: 55 }];
  await store.updateWorkout(original.id, [{ exerciseId, sets }], original.exercises);

  assert.deepEqual(workoutChartTarget(original, sets), {
    workoutId: original.id, completedAt: original.completedAt, metric: 'weight',
  });
  assert.equal(workoutChartTarget(original, [{ ...sets[0], isWarmup: true }]), null);
  const strength = await store.getLiftPerformance(exerciseId, 'strength', 'quarter', original.id);
  assert.deepEqual(strength.points.map(({ id }) => id), [later.id]);
  const weights = await store.getLiftPerformance(exerciseId, 'weight', 'quarter', original.id);
  assert.deepEqual(weights.points.map(({ id, value, reps }) => ({ id, value, reps })), [
    { id: original.id, value: 2, reps: 55 }, { id: later.id, value: 60, reps: 5 },
  ]);
});

test('calendar shows routine names and working-set shares while session PP follows the current history', async (t) => {
  const { adapter } = temporaryDatabase(t);
  let now = new Date(2026, 10, 23, 10);
  const store = await createWorkoutRepository(adapter, () => now);
  const bench = 'barbell-bench-press';
  const row = 't-bar-rows-wide-grip';
  await store.startRoutine({ id: 'upper', name: 'Upper', lifts: [{ exerciseId: bench, setCount: 2 }, { exerciseId: row, setCount: 1 }] });
  await store.addSet(bench, { weightKg: 90, reps: 1, routineSlot: 0 }, true);
  await store.addSet(bench, { weightKg: 30, reps: 5, isWarmup: true, routineSlot: 1 }, true);
  await store.addSet(row, { weightKg: 65, reps: 1, routineSlot: 0 }, true);
  const first = await store.finishRankedWorkout({ note: 'First upper day.' });
  now = new Date(2026, 10, 23, 16);
  await store.addSet(bench, { weightKg: 80, reps: 1 });
  const second = await store.finishRankedWorkout();
  assert.equal((await store.getHistoryMonth('2026-11'))[0].routineName, 'Upper');
  const sessions = await store.getHistoryDay('2026-11-23');
  assert.equal(sessions[1].routineName, 'Upper');
  const { catalog } = await store.loadWorkoutContext();
  assert.deepEqual(muscleSetBreakdown(sessions.flatMap(({ lifts }) => lifts), catalog), {
    total: 3, breakdown: [{ name: 'Chest', sets: 2, percent: 67, subgroups: [{ name: 'Mid chest', sets: 2, percent: 100 }] },
      { name: 'Back', sets: 1, percent: 33, subgroups: [{ name: 'Upper Back', sets: 1, percent: 100 }] }],
  });
  assert.equal((await store.getHistoryWorkoutPp(first.workout.id)).pp, 150);
  assert.equal((await store.getHistoryWorkoutPp(second.workout.id)).pp, 0);
  await store.deleteWorkout(first.workout.id);
  assert.equal((await store.getHistoryWorkoutPp(second.workout.id)).pp, 80 / 90 * 100);
  assert.equal((await store.getHistoryMonth('2026-11'))[0].routineName, undefined);
});

test('muscle filters use rolling local dates and include only completed working sets in the range', async (t) => {
  assert.equal(muscleRangeStart('2026-11-24', 'today'), '2026-11-24');
  assert.equal(muscleRangeStart('2026-11-24', 'week'), '2026-11-18');
  assert.equal(muscleRangeStart('2026-01-03', 'week'), '2025-12-28');
  assert.equal(muscleRangeStart('2026-11-24', 'month'), '2026-10-26');
  assert.equal(muscleRangeStart('2026-05-31', 'quarter'), '2026-02-28');
  assert.equal(muscleRangeStart('2024-02-29', 'year'), '2023-02-28');

  const { adapter, queries, plan } = temporaryDatabase(t);
  let now = new Date(2026, 9, 25, 12);
  const store = await createWorkoutRepository(adapter, () => now);
  await store.addSet('barbell-squat', { weightKg: 80, reps: 5 });
  await store.finishDraft();
  now = new Date(2026, 9, 26, 12);
  await store.addSet('barbell-bench-press', { weightKg: 90, reps: 5 });
  await store.finishDraft();
  now = new Date(2026, 10, 24, 12);
  await store.addSet('deadlift', { weightKg: 60, reps: 6, isWarmup: true });
  await store.addSet('deadlift', { weightKg: 110, reps: 3 });
  await store.finishDraft();
  await store.addSet('barbell-bench-press', { weightKg: 90, reps: 5 });

  queries.length = 0;
  const rows = (await store.getWorkingSetCounts('2026-10-26', '2026-11-24'))
    .map(({ exerciseId, workingSets }) => ({ exerciseId, workingSets }))
    .sort((a, b) => a.exerciseId.localeCompare(b.exerciseId));
  assert.deepEqual(rows, [
    { exerciseId: 'barbell-bench-press', workingSets: 1 },
    { exerciseId: 'deadlift', workingSets: 1 },
  ]);
  assert.equal(queries.length, 1);
  assert.match(plan(queries[0]), /SEARCH s USING INDEX workout_training_day_idx|SEARCH s USING COVERING INDEX workout_training_day_idx/);
  const allTime = (await store.getWorkingSetCounts())
    .map(({ exerciseId, workingSets }) => ({ exerciseId, workingSets }))
    .sort((a, b) => a.exerciseId.localeCompare(b.exerciseId));
  assert.deepEqual(allTime, [
    { exerciseId: 'barbell-bench-press', workingSets: 1 },
    { exerciseId: 'barbell-squat', workingSets: 1 },
    { exerciseId: 'deadlift', workingSets: 1 },
  ]);
});

test('muscle report groups arm heads and compares working-set shares over two equal periods', async (t) => {
  assert.deepEqual(previousMusclePeriod('2026-11-18', '2026-11-24'), { start: '2026-11-11', end: '2026-11-17' });
  assert.deepEqual(previousMusclePeriod('2026-10-26', '2026-11-24'), { start: '2026-09-26', end: '2026-10-25' });
  assert.deepEqual(previousMusclePeriod('2024-03-01', '2024-03-01'), { start: '2024-02-29', end: '2024-02-29' });
  const { adapter } = temporaryDatabase(t);
  const store = await createWorkoutRepository(adapter);
  const { catalog } = await store.loadWorkoutContext();
  const current = muscleSetBreakdown([
    { exerciseId: 'preacher-curls-machine', workingSets: 2 },
    { exerciseId: 'dips', workingSets: 2 },
    { exerciseId: 'single-arm-cable-extension', workingSets: 2 },
    { exerciseId: 'barbell-bench-press', workingSets: 4 },
  ], catalog);
  const previous = muscleSetBreakdown([{ exerciseId: 'barbell-bench-press', workingSets: 3 }], catalog);
  assert.deepEqual(current.breakdown[0], {
    name: 'Arms', sets: 6, percent: 60, subgroups: [{ name: 'Triceps', sets: 4, percent: 67 }, { name: 'Biceps', sets: 2, percent: 33 }],
  });
  assert.deepEqual(largestMuscleShareChange(current, previous), { name: 'Arms', points: 60 });
  assert.deepEqual(largestMuscleShareChange(previous, current), { name: 'Chest', points: 60 });

  const legSets = [
    { exerciseId: 'barbell-squat', workingSets: 3 },
    { exerciseId: 'hamstring-curls', workingSets: 2 },
    { exerciseId: 'standing-calf-raise', workingSets: 1 },
  ];
  const detailed = muscleSetBreakdown(legSets, catalog, { splitLegs: true });
  assert.equal(detailed.total, 6);
  assert.deepEqual(detailed.breakdown.map(({ name, sets, percent }) => ({ name, sets, percent })), [
    { name: 'Quads', sets: 3, percent: 50 },
    { name: 'Hamstrings', sets: 2, percent: 33 },
    { name: 'Calves', sets: 1, percent: 17 },
  ]);
  assert.equal(muscleSetBreakdown(legSets, catalog).breakdown[0].name, 'Legs');
  assert.deepEqual(muscleSetBreakdown([], catalog), { total: 0, breakdown: [] });
  const targetedSets = [
    { exerciseId: 'reverse-curls', workingSets: 2 },
    { exerciseId: 'machine-hip-abduction', workingSets: 2 },
    { exerciseId: 'barbell-hip-thrust', workingSets: 1 },
    { exerciseId: 'machine-hip-adduction', workingSets: 1 },
    { exerciseId: 'standing-calf-raise', workingSets: 0 },
  ];
  const targeted = muscleSetBreakdown(targetedSets, catalog);
  assert.equal(targeted.total, 6);
  assert.deepEqual(targeted.breakdown.map(({ name, subgroups }) => [name, subgroups.map(({ name, sets }) => [name, sets])]), [
    ['Legs', [['Abductors', 2], ['Adductors', 1], ['Glutes', 1]]],
    ['Arms', [['Forearms', 2]]],
  ]);
  assert.deepEqual(muscleSetBreakdown(targetedSets, catalog, { splitLegs: true }).breakdown.map(({ name }) => name),
    ['Abductors', 'Arms', 'Adductors', 'Glutes']);

});

test('Home uses the same time, volume estimates, units and working set totals in both themes', async () => {
  const { homeStats } = await import('../src/views/home-stats.ts');
  const progress = { recordCount: 2 };
  const training = { durationSeconds: 4140, estimatedVolume: true, volumeKg: 1000, workingSets: 5 };
  const stats = homeStats({ training, progress }, 'kg');
  assert.deepEqual(stats.map(item => item.value), ['1h 9m', '≈1K kg', '5', '2']);
  assert.equal(homeStats({ training, progress }, 'lb')[1].value, '≈2.2K lb');
  assert.equal(homeStats({ training: { ...training, durationSeconds: 10 }, progress }, 'kg')[0].value, '<1 min');
});
