import assert from 'node:assert/strict';
import test from 'node:test';

import { exercises, namedMachine } from '../src/exercises.ts';
import { exerciseMuscleAllocation, heatmapRegions } from '../src/muscle-heatmap.ts';
import { generateRoutineLifts } from '../src/routine-generator.ts';
import { checkRoutine } from '../src/routines.ts';

test('any selectable body region generates a valid routine with editable rep targets', () => {
  const allowed = new Set(exercises.map(({ id }) => id));
  for (const region of Object.keys(heatmapRegions).filter((region) => region !== 'unmapped')) {
    const lifts = generateRoutineLifts([region], exercises, []);
    assert.equal(lifts.length, region === 'chest' || region === 'lats' ? 2 : 1, region);
    assert.doesNotThrow(() => checkRoutine({ id: 'generated', name: 'Generated', lifts }, allowed));
    for (const lift of lifts) {
      const exercise = exercises.find(({ id }) => id === lift.exerciseId);
      assert.ok(exerciseMuscleAllocation(exercise.id, exercise)[region] > 0, region);
      assert.deepEqual(lift.targets, Array.from({ length: lift.setCount }, () => ({ minReps: 8, maxReps: 12 })));
    }
  }
});

test('a familiar exercise with only secondary coverage cannot displace a direct match', () => {
  const history = [{ exerciseId: 'barbell-bench-press', workingSets: 80 }];
  const [lift] = generateRoutineLifts(['triceps'], exercises, history);
  const allocation = exerciseMuscleAllocation(lift.exerciseId, exercises.find(({ id }) => id === lift.exerciseId));
  assert.equal(allocation.triceps, Math.max(...Object.values(allocation)));
});

test('a co-primary exercise covers both selected targets without duplicated variants', () => {
  const lifts = generateRoutineLifts(['glutes', 'hamstrings', 'glutes'], exercises, [
    { exerciseId: 'romanian-deadlift', workingSets: 8 },
  ]);
  assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), ['romanian-deadlift']);
});

test('generation uses a familiar named machine and returns no lifts for an unmapped catalog', () => {
  const machine = namedMachine('machine-chest-press', 'Hoist');
  const catalog = [...exercises, machine];
  const lifts = generateRoutineLifts(['chest'], catalog, [{ exerciseId: machine.id, workingSets: 5 }]);
  assert.ok(lifts.some(({ exerciseId }) => exerciseId === machine.id));
  assert.deepEqual(generateRoutineLifts(['chest'], [], []), []);
});

test('direct triceps isolation wins over a familiar compound, with a compound fallback', () => {
  const ids = ['close-grip-barbell-bench-press', 'rope-triceps-pushdown'];
  const catalog = exercises.filter(({ id }) => ids.includes(id));
  const history = [{ exerciseId: ids[0], workingSets: 80 }];
  assert.equal(generateRoutineLifts(['triceps'], catalog, history)[0].exerciseId, ids[1]);
  assert.equal(generateRoutineLifts(['triceps'], catalog.filter(({ id }) => id === ids[0]), history)[0].exerciseId, ids[0]);
});

test('wide-grip T-bar rows cover upper back and rear delts together in either selection order', () => {
  const history = [{ exerciseId: 'barbell-row', workingSets: 30 }];
  for (const selected of [['upperBack', 'rearDelts'], ['rearDelts', 'upperBack']]) {
    assert.deepEqual(generateRoutineLifts(selected, exercises, history).map(({ exerciseId }) => exerciseId), ['t-bar-rows-wide-grip']);
  }
  const [rearDeltLift] = generateRoutineLifts(['rearDelts'], exercises, history);
  const exercise = exercises.find(({ id }) => id === rearDeltLift.exerciseId);
  const allocation = exerciseMuscleAllocation(exercise.id, exercise);
  assert.equal(allocation.rearDelts, Math.max(...Object.values(allocation)));
});

test('generation puts main compounds before smaller compounds and isolation regardless of tap order', () => {
  const machine = namedMachine('lat-pulldown-machine', 'Hoist');
  const ids = ['barbell-squat', 'lat-pulldown-machine', 'rope-triceps-pushdown'];
  const catalog = [...exercises.filter(({ id }) => ids.includes(id)), machine];
  const lifts = generateRoutineLifts(['triceps', 'lats', 'quads'], catalog, [
    { exerciseId: machine.id, workingSets: 10 },
  ]);
  assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), [ids[0], machine.id, ids[2]]);
});

test('chest gets both flat and incline slots even with more history on other chest exercises', () => {
  const lifts = generateRoutineLifts(['chest'], exercises, [
    { exerciseId: 'peck-deck-machine', workingSets: 100 },
    { exerciseId: 'incline-dumbbell-press', workingSets: 50 },
    { exerciseId: 'barbell-bench-press', workingSets: 10 },
  ]);
  assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), ['barbell-bench-press', 'incline-dumbbell-press']);
});

test('lat and upper-back selections produce two distinct lat pulls and one wide-grip row', () => {
  const history = [{ exerciseId: 'barbell-row', workingSets: 40 }, { exerciseId: 'lat-pulldown-machine', workingSets: 20 }];
  for (const selected of [['lats', 'rearDelts', 'upperBack'], ['upperBack', 'lats', 'rearDelts']]) {
    const ids = generateRoutineLifts(selected, exercises, history).map(({ exerciseId }) => exerciseId);
    assert.deepEqual(ids, ['t-bar-rows-wide-grip', 'lat-pulldown-machine', 'single-arm-dumbbell-row']);
  }
});

test('front delts keep an overhead press after chest and back compounds and before isolation', () => {
  const ids = ['barbell-overhead-press', 'machine-chest-press', 'incline-machine-chest-press',
    'lat-pulldown-machine', 'single-arm-dumbbell-row', 't-bar-rows-wide-grip', 'rope-triceps-pushdown'];
  const catalog = exercises.filter(({ id }) => ids.includes(id));
  const lifts = generateRoutineLifts(['frontDelts', 'triceps', 'chest', 'lats', 'upperBack'], catalog, []);
  assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), [
    't-bar-rows-wide-grip', 'machine-chest-press', 'incline-machine-chest-press', 'lat-pulldown-machine',
    'single-arm-dumbbell-row', 'barbell-overhead-press', 'rope-triceps-pushdown',
  ]);
});
