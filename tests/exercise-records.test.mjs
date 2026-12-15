import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseRecords } from '../src/exercise-records.ts';
import { loadExerciseRecords } from '../src/workout-storage.web.ts';

const lift = (exerciseId, ...sets) => ({ exerciseId, sets });
const workout = (id, ...exercises) => ({ id, exercises, completedAt: '2025-01-0' + id + 'T02:00:00Z', localTrainingDay: '2025-01-0' + id });
const body = reps => ({ weightKg: 0, bodyweightKg: 70, reps });

test('older bodyweight records compare the best reps per workout and ignore warmups and ties', () => {
  const history = [workout(3, lift('push-up', body(12))), workout(1, lift('push-up', body(8))),
    workout(2, lift('push-up', body(9), body(12), { ...body(24), isWarmup: true }))];
  const records = exerciseRecords('push-up', history);
  assert.equal(records.estimate, undefined);
  assert.equal(records.workingSets, 4);
  assert.equal(records.bestSets[0].workoutId, 2);
  assert.deepEqual(records.improvements.map(x => [x.day, x.changes[0].before, x.changes[0].after]), [['2025-01-02', 8, 12]]);
  assert.equal(exerciseRecords('pull-up', [workout(1, lift('pull-up', { ...body(1), weightKg: 10 }))]).estimate.kg, 80);
});

test('web records keep custom loads and pin levels independent and only read saved workouts', async t => {
  const id = 'custom-machine';
  const pin = reps => ({ weightKg: 0, reps, pinLevel: 4 });
  const raw = JSON.stringify({ draft: [lift(id, pin(50))], workouts: [
    workout(2, lift(id, pin(10), { weightKg: 4, reps: 5 })),
    workout(1, lift(id, pin(8)), lift('other', pin(14))) ] });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {getItem: () => raw} });
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage; });
  const result = await loadExerciseRecords(id);
  assert.deepEqual(result.bestSets.map(row => row.set.reps), [5, 10]);
  assert.equal(result.improvements[0].changes[0].pinLevel, 4);
});
