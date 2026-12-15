import assert from 'node:assert/strict';
import test from 'node:test';
import { inCompletionOrder } from '../src/workout.ts';
import { orderRecap, replayWorkout } from '../src/workout-replay.ts';
import { addWorkoutSet, finishRankedWorkout, loadHistoryDay, loadHistoryWorkout, loadHomeTrainingHistory, updateHistoryWorkout } from '../src/workout-storage.web.ts';

const bench = 'barbell-bench-press';
const squat = 'barbell-squat';
const set = loggedAtMs => ({ weightKg: 50, reps: 5, loggedAtMs });
const exercises = [
  { exerciseId: bench, sets: [set(30), set(10)] },
  { exerciseId: 'deadlift', sets: [set()] },
  { exerciseId: squat, sets: [set(20)] },
  { exerciseId: 'push-up', sets: [{ ...set(), isWarmup: true }] },
];
const ids = rows => rows.map(x => x.exerciseId);

test('replay sorts by latest log, preserves ties and untimed order, and never invents an assessment', () => {
  const workout = { exercises };
  const legacy = replayWorkout({ workout, rank: { grade: 'A', lifts: [] } });
  assert.equal(legacy.legacyGrade, 'A');
  assert.equal(legacy.workingSets, 4);
  assert.equal(replayWorkout({ workout }).grade, null);
  assert.deepEqual(replayWorkout({ workout, assessment: { ...legacy, muscleGoalGains: undefined } }).muscleGoalGains, []);
  const result = orderRecap({ ...legacy, badgeChanges: exercises, highlights: exercises, baselines: ids(exercises) });
  for (const rows of [result.workout.exercises, result.badgeChanges, result.highlights]) {
    assert.deepEqual(ids(rows), [squat, bench, 'deadlift', 'push-up']);
  }
  assert.deepEqual(ids(workout.exercises), [bench, 'deadlift', squat, 'push-up']);
  const tied = exercises.map(lift => ({ ...lift, sets: [set(100)] }));
  assert.deepEqual(inCompletionOrder(tied), tied);
});

test('web history replays saved gains read-only, keeps drafts, and drops stale gains after edits', async t => {
  const now = new Date(2026, 10, 19, 12);
  t.mock.timers.enable({ apis: ['Date'], now });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const key = 'gym-tracker.workout-log';
  const values = new Map([[key, JSON.stringify({draft: exercises.slice(0,3), workouts: [], startedAt: now.getTime() - 90000, goals: { chest: 2 }})]]);
  let writes = 0;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => values.get(k), setItem(k, v) { writes++; values.set(k, v); },
  } });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage; });
  const result = await finishRankedWorkout();
  await addWorkoutSet(bench, set());
  const before = writes;
  const { id } = result.workout;
  assert.deepEqual(ids((await loadHistoryDay('2026-11-19'))[0].lifts), [squat, bench, 'deadlift']);
  assert.equal((await loadHomeTrainingHistory()).durationSeconds, 90);
  const replay = replayWorkout(await loadHistoryWorkout(id));
  assert.ok(replay.muscleGoalGains.length);
  assert.deepEqual(replay.muscleGoalGains, result.muscleGoalGains);
  assert.equal(writes, before);
  await updateHistoryWorkout(id, exercises.slice(1,3), result.workout.exercises);
  assert.deepEqual(replayWorkout(await loadHistoryWorkout(id)).muscleGoalGains, []);
  assert.equal(JSON.parse(values.get(key)).draft.length, 1);
});
