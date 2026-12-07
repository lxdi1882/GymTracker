import assert from 'node:assert/strict';
import test from 'node:test';

import { exercises, namedMachine } from '../src/exercises.ts';
import { exerciseMuscleAllocation, heatmapRegions } from '../src/muscle-heatmap.ts';
import { estimateRoutineDuration, generateRoutineLifts, isFullBodySelection, routineMuscleCoverage } from '../src/routine-generator.ts';
import { checkRoutine, comparableRoutineHistory, resolveRoutinePlan } from '../src/routines.ts';

test('any selectable body region generates a valid routine with automatic rep targets', () => {
  const allowed = new Set(exercises.map(({ id }) => id));
  const pairedRegions = new Set(['chest', 'lats', 'quads', 'hamstrings']);
  for (const region of Object.keys(heatmapRegions).filter((region) => region !== 'unmapped')) {
    const lifts = generateRoutineLifts([region], exercises, []);
    assert.equal(lifts.length, pairedRegions.has(region) ? 2 : 1, region);
    assert.doesNotThrow(() => checkRoutine({ id: 'generated', name: 'Generated', lifts }, allowed));
    for (const lift of lifts) {
      const exercise = exercises.find(({ id }) => id === lift.exerciseId);
      assert.ok(exerciseMuscleAllocation(exercise.id, exercise)[region] > 0, region);
      assert.equal(lift.targets, undefined);
    }
  }
});

test('generated routines start without prescribed reps and use logged reps after a baseline workout', () => {
  const lifts = generateRoutineLifts(['triceps'], exercises, []);
  const routine = { id: 'generated', name: 'Triceps workout', lifts };
  assert.ok(resolveRoutinePlan(routine, {}).every(({ target }) => target.minReps === undefined));

  const history = [{
    id: 'baseline',
    completedAt: '2026-11-29T00:00:00.000Z',
    exercises: [{ exerciseId: lifts[0].exerciseId, sets: [{ weightKg: 15, reps: 11 }, { weightKg: 15, reps: 9 }] }],
  }];
  const plan = resolveRoutinePlan(routine, comparableRoutineHistory(routine, history));
  assert.deepEqual(plan.map(({ target }) => [target.weightKg, target.minReps]), [[15, 11], [15, 9]]);
});

test('a familiar exercise with only secondary coverage cannot displace a direct match', () => {
  const history = [{ exerciseId: 'barbell-bench-press', workingSets: 80 }];
  const [lift] = generateRoutineLifts(['triceps'], exercises, history);
  const allocation = exerciseMuscleAllocation(lift.exerciseId, exercises.find(({ id }) => id === lift.exerciseId));
  assert.equal(allocation.triceps, Math.max(...Object.values(allocation)));
});

test('a Romanian deadlift covers glutes and lower back while hamstrings retain their curl', () => {
  const history = [
    { exerciseId: 'romanian-deadlift', workingSets: 8 },
    { exerciseId: 'deadlift', workingSets: 80 },
    { exerciseId: 'back-extension', workingSets: 80 },
    { exerciseId: 'lying-leg-curl', workingSets: 80 },
  ];
  for (const selected of [['glutes', 'lowerBack', 'hamstrings', 'glutes'], ['hamstrings', 'lowerBack', 'glutes']]) {
    const lifts = generateRoutineLifts(selected, exercises, history);
    assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), ['romanian-deadlift', 'seated-leg-curl']);
  }
});

test('quads get one prioritized squat or leg press and a leg extension', () => {
  const press = namedMachine('leg-press-machine', 'Cybex');
  const extension = namedMachine('leg-extension', 'Cybex');
  const catalog = [...exercises, press, extension];
  const history = [
    { exerciseId: press.id, workingSets: 2 },
    { exerciseId: 'dumbbell-walking-lunge', workingSets: 80 },
    { exerciseId: 'barbell-squat', workingSets: 80 },
  ];
  const lifts = generateRoutineLifts(['hamstrings', 'quads'], catalog, history, { 'leg-extension': extension.id });
  const ids = lifts.map(({ exerciseId }) => exerciseId);
  assert.deepEqual(ids.slice(0, 2), ['romanian-deadlift', press.id]);
  assert.deepEqual(new Set(ids.slice(2)), new Set(['seated-leg-curl', extension.id]));
});

test('limited leg catalogs use available movement alternatives and skip unfilled slots', () => {
  const ids = ['goblet-squat', 'dumbbell-romanian-deadlift', 'lying-leg-curl', 'dumbbell-walking-lunge'];
  const catalog = exercises.filter(({ id }) => ids.includes(id));
  const lifts = generateRoutineLifts(['quads', 'hamstrings'], catalog, []);
  assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), ids.slice(0, 3));
});

test('focused leg modes keep one hinge and scale their working sets', () => {
  const ids = ['leg-press-machine', 'romanian-deadlift', 'leg-extension', 'seated-leg-curl'];
  const catalog = exercises.filter(({ id }) => ids.includes(id));
  const regions = ['quads', 'hamstrings'];
  assert.equal(isFullBodySelection(new Set(regions)), false);
  for (const [mode, expectedIds, sets] of [
    ['minimalist', ids.filter((id) => id !== 'leg-extension'), 2],
    ['standard', ids, 2],
    ['maximalist', ids, 4],
  ]) {
    const lifts = generateRoutineLifts(regions, catalog, [], {}, mode);
    assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), expectedIds);
    assert.ok(lifts.every(({ setCount, targets }) => setCount === sets && targets === undefined));
  }
});

test('full-body modes use distinct time and working-set budgets and prioritize compound lifts', () => {
  const regions = new Set(Object.keys(heatmapRegions).filter((region) => region !== 'unmapped'));
  assert.equal(isFullBodySelection(regions), true);
  const catalog = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  for (const [mode, sets, min, max] of [
    ['minimalist', 12, 25, 40], ['standard', 23, 50, 75], ['maximalist', 34, 90, 120],
  ]) {
    const lifts = generateRoutineLifts([...regions], exercises, [], {}, mode);
    assert.doesNotThrow(() => checkRoutine({ id: mode, name: mode, lifts }, new Set(catalog.keys())));
    assert.deepEqual(estimateRoutineDuration(lifts, mode), { workingSets: sets, minMinutes: min, maxMinutes: max });
    assert.equal(lifts.filter(({ exerciseId }) => exerciseId.includes('deadlift')).length, 1);
    const coverage = routineMuscleCoverage(regions, lifts, catalog);
    assert.ok(coverage.direct.includes('chest') && coverage.direct.includes('quads') && coverage.direct.includes('hamstrings'));
    assert.ok((mode === 'maximalist' ? coverage.direct : coverage.indirect).includes('triceps'));
    if (mode === 'minimalist') assert.ok(coverage.uncovered.includes('calves'));
  }
});

test('a shorter full-body selection gives selected glutes direct work without adding a hamstring slot', () => {
  const regions = new Set(['chest', 'upperBack', 'quads', 'glutes']);
  const catalog = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const lifts = generateRoutineLifts([...regions], exercises, []);
  assert.ok(routineMuscleCoverage(regions, lifts, catalog).direct.includes('glutes'));
  assert.ok(!lifts.some(({ exerciseId }) => exerciseId.includes('leg-curl')));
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

test('chest-supported rows cover upper back and rear delts and take priority over a familiar T-bar row', () => {
  const history = [{ exerciseId: 't-bar-rows-wide-grip', workingSets: 30 }];
  const supported = namedMachine('chest-supported-machine-row', 'Cybex');
  const catalog = [...exercises, supported];
  for (const selected of [['upperBack', 'rearDelts'], ['rearDelts', 'upperBack']]) {
    const lifts = generateRoutineLifts(selected, catalog, history, { 'chest-supported-machine-row': supported.id });
    assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), [supported.id]);
  }
  const alternatives = exercises.filter(({ id }) => ['chest-supported-dumbbell-row', 't-bar-rows-wide-grip'].includes(id));
  assert.equal(generateRoutineLifts(['upperBack'], alternatives, history)[0].exerciseId, 'chest-supported-dumbbell-row');
  const [rearDeltLift] = generateRoutineLifts(['rearDelts'], exercises, history);
  const exercise = exercises.find(({ id }) => id === rearDeltLift.exerciseId);
  const allocation = exerciseMuscleAllocation(exercise.id, exercise);
  assert.equal(allocation.rearDelts, Math.max(...Object.values(allocation)));
});

test('reverse curls take priority over a familiar wrist curl for direct forearm work', () => {
  const history = [{ exerciseId: 'dumbbell-wrist-curl', workingSets: 80 }];
  for (const mode of ['minimalist', 'standard', 'maximalist']) {
    assert.equal(generateRoutineLifts(['forearms'], exercises, history, {}, mode)[0].exerciseId, 'reverse-curls');
  }
  const alternatives = exercises.filter(({ id }) => id === 'dumbbell-wrist-curl');
  assert.equal(alternatives.length, 1);
  assert.equal(generateRoutineLifts(['forearms'], alternatives, history)[0].exerciseId, 'dumbbell-wrist-curl');
});

test('reverse pec deck is preferred for isolated rear delts even with more history on other flyes', () => {
  const history = [{ exerciseId: 'cable-reverse-fly', workingSets: 80 }];
  for (const mode of ['minimalist', 'standard', 'maximalist']) {
    const lifts = generateRoutineLifts(['rearDelts'], exercises, history, {}, mode);
    assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), ['reverse-pec-deck']);
  }
  const alternatives = exercises.filter(({ id }) => id === 'cable-reverse-fly');
  assert.equal(generateRoutineLifts(['rearDelts'], alternatives, history)[0].exerciseId, 'cable-reverse-fly');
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

test('lat and upper-back selections produce two distinct lat pulls and one chest-supported row', () => {
  const history = [{ exerciseId: 'barbell-row', workingSets: 40 }, { exerciseId: 'lat-pulldown-machine', workingSets: 20 }];
  for (const selected of [['lats', 'rearDelts', 'upperBack'], ['upperBack', 'lats', 'rearDelts']]) {
    const ids = generateRoutineLifts(selected, exercises, history).map(({ exerciseId }) => exerciseId);
    assert.deepEqual(ids.sort(), ['chest-supported-machine-row', 'lat-pulldown-machine', 'single-arm-dumbbell-row']);
  }
});

test('front delts keep an overhead press after chest and back compounds and before isolation', () => {
  const ids = ['barbell-overhead-press', 'machine-chest-press', 'incline-machine-chest-press',
    'lat-pulldown-machine', 'single-arm-dumbbell-row', 'chest-supported-machine-row', 'rope-triceps-pushdown'];
  const catalog = exercises.filter(({ id }) => ids.includes(id));
  const lifts = generateRoutineLifts(['frontDelts', 'triceps', 'chest', 'lats', 'upperBack'], catalog, []);
  assert.deepEqual(lifts.map(({ exerciseId }) => exerciseId), [
    'machine-chest-press', 'incline-machine-chest-press', 'lat-pulldown-machine', 'single-arm-dumbbell-row',
    'chest-supported-machine-row', 'barbell-overhead-press', 'rope-triceps-pushdown',
  ]);
});
