import assert from 'node:assert/strict';
import test from 'node:test';

import { exercises } from '../src/exercises.ts';
import { heatmapOpacity, heatmapProgress, heatmapRegions, muscleHeatmap, weeklyHeatmapSetTarget, workoutHeatmapCounts } from '../src/muscle-heatmap.ts';

test('every built-in exercise assigns its entire working set to body regions', () => {
  for (const { id } of exercises) {
    const { total, regions } = muscleHeatmap([{ exerciseId: id, workingSets: 1 }], exercises);
    assert.equal(total, 1, id);
    assert.ok(regions.every(({ region, share }) => region !== 'unmapped' && region in heatmapRegions && share > 0), id);
    assert.ok(Math.abs(regions.reduce((sum, { share }) => sum + share, 0) - 1) < 1e-12, id);

    const weekly = muscleHeatmap([{ exerciseId: id, workingSets: 1 }], exercises, 'full-primary');
    assert.equal(weekly.regions[0].sets, 1, id);
    const highestShare = regions[0].share;
    for (const { region, share } of regions) {
      assert.equal(weekly.regions.find((entry) => entry.region === region)?.sets,
        share === highestShare ? 1 : share, id);
    }
  }
});

test('bodyweight sets count without a load and warm-ups contribute nothing', () => {
  const counts = workoutHeatmapCounts([
    { exerciseId: 'push-up', sets: [{ reps: 20, weightKg: 0 }, { reps: 10, weightKg: 0, isWarmup: true }] },
    { exerciseId: 'barbell-bench-press', sets: [{ reps: 8, weightKg: 60 }, { reps: 6, weightKg: 70 }] },
    { exerciseId: 'leg-extension', sets: [{ reps: 12, weightKg: 25, isWarmup: true }] },
  ]);
  const { total, regions } = muscleHeatmap(counts, exercises);
  assert.equal(total, 3);
  assert.deepEqual(regions.map(({ region, share }) => [region, share]), [
    ['chest', 0.5], ['frontDelts', 0.25], ['triceps', 0.25],
  ]);
  assert.deepEqual(regions[0].lifts.map(({ id, sets }) => [id, sets]), [
    ['barbell-bench-press', 1], ['push-up', 0.5],
  ]);
});

test('chair knee raises and lying leg raises credit hip flexors from working sets', () => {
  const counts = workoutHeatmapCounts([
    { exerciseId: 'captains-chair-knee-raise', sets: [{ reps: 12, weightKg: 0 }, { reps: 8, weightKg: 0, isWarmup: true }] },
    { exerciseId: 'lying-leg-raise', sets: [{ reps: 15, weightKg: 0 }] },
    { exerciseId: 'barbell-hip-thrust', sets: [{ reps: 10, weightKg: 40 }] },
  ]);
  const { regions } = muscleHeatmap(counts, exercises, 'full-primary');
  assert.deepEqual(regions.find(({ region }) => region === 'hipFlexors')?.lifts.map(({ id, sets }) => [id, sets]), [
    ['lying-leg-raise', 1], ['captains-chair-knee-raise', 0.4],
  ]);
});

test('custom targets map to their catalog muscle and unknown targets remain visible', () => {
  const custom = { id: 'custom-1', name: 'Custom raise', muscleGroup: 'Shoulders', subTarget: 'Lateral delts', isDefault: false };
  const missing = { id: 'custom-2', name: 'Imported exercise', muscleGroup: '', subTarget: '', isDefault: false };
  const { total, regions } = muscleHeatmap([
    { exerciseId: custom.id, workingSets: 3 },
    { exerciseId: missing.id, workingSets: 1 },
  ], [custom, missing]);
  assert.equal(total, 4);
  assert.deepEqual(regions, [
    { region: 'sideDelts', share: 0.75, sets: 3, lifts: [{ id: custom.id, name: custom.name, sets: 3 }] },
    { region: 'unmapped', share: 0.25, sets: 1, lifts: [{ id: missing.id, name: missing.name, sets: 1 }] },
  ]);
});

test('weekly heat reaches full color at ten credited sets regardless of other training', () => {
  const counts = [
    { exerciseId: 'incline-barbell-bench-press', workingSets: 10 },
    { exerciseId: 'leg-extension', workingSets: 12 },
  ];
  const { total, regions } = muscleHeatmap(counts, exercises, 'full-primary');
  assert.equal(total, 22);
  assert.equal(heatmapProgress(0, weeklyHeatmapSetTarget), 0);
  assert.deepEqual(regions.map(({ region, sets }) => [region, sets, heatmapProgress(sets, weeklyHeatmapSetTarget)]), [
    ['quads', 12, 1], ['chest', 10, 1], ['frontDelts', 3, 0.3], ['triceps', 2, 0.2],
  ]);
  assert.deepEqual(regions.find(({ region }) => region === 'triceps')?.lifts.map(({ id, sets }) => [id, sets]), [
    ['incline-barbell-bench-press', 2],
  ]);
  const benchOnly = muscleHeatmap(counts.slice(0, 1), exercises, 'full-primary');
  assert.equal(heatmapProgress(benchOnly.regions[0].sets, weeklyHeatmapSetTarget), 1);
});

test('two co-primary muscles each receive full credit in the weekly map', () => {
  const { regions } = muscleHeatmap([
    { exerciseId: 'romanian-deadlift', workingSets: 3 },
  ], exercises, 'full-primary');
  assert.deepEqual(regions.map(({ region, sets }) => [region, sets]), [
    ['glutes', 3], ['hamstrings', 3], ['forearms', 0.75], ['lowerBack', 0.6],
  ]);
});

test('conventional deadlifts give full heatmap credit to glutes, hamstrings, and lower back', () => {
  const counts = workoutHeatmapCounts([{ exerciseId: 'deadlift', sets: [
    { weightKg: 60, reps: 5, isWarmup: true }, { weightKg: 100, reps: 5 },
  ] }]);
  const { total, regions } = muscleHeatmap(counts, exercises, 'full-primary');
  assert.equal(total, 1);
  assert.deepEqual(regions.map(({ region, sets }) => [region, sets]), [
    ['glutes', 1], ['hamstrings', 1], ['lowerBack', 1], ['forearms', 0.25], ['quads', 0.19],
  ]);
});

test('weekly grip work adds fractional forearm credit alongside direct forearm work', () => {
  const counts = [
    { exerciseId: 'pull-up', workingSets: 3 },
    { exerciseId: 'lat-pulldown-machine', workingSets: 2 },
    { exerciseId: 'barbell-row', workingSets: 4 },
    { exerciseId: 'deadlift', workingSets: 1 },
    { exerciseId: 'barbell-good-morning', workingSets: 3 },
    { exerciseId: 'dumbbell-wrist-curl', workingSets: 2 },
  ];
  const weekly = muscleHeatmap(counts, exercises, 'full-primary');
  assert.equal(weekly.total, 15);
  const forearms = weekly.regions.find(({ region }) => region === 'forearms');
  assert.equal(forearms?.sets, 4.5);
  assert.deepEqual(forearms?.lifts.map(({ id, sets }) => [id, sets]), [
    ['dumbbell-wrist-curl', 2], ['barbell-row', 1], ['pull-up', 0.75],
    ['lat-pulldown-machine', 0.5], ['deadlift', 0.25],
  ]);
  const proportional = muscleHeatmap(counts, exercises);
  assert.equal(proportional.regions.find(({ region }) => region === 'forearms')?.sets, 2);
});

test('short heatmaps reach full color at the selected set count', () => {
  const exerciseId = 'incline-barbell-bench-press';
  const { regions } = muscleHeatmap([{ exerciseId, workingSets: 2 }], exercises, 'full-primary');
  const chest = regions.find(({ region }) => region === 'chest').sets;
  assert.equal(heatmapProgress(chest, 2), 1);
  assert.equal(heatmapProgress(chest, 3), 2 / 3);
  assert.equal(heatmapProgress(chest, weeklyHeatmapSetTarget), 0.2);
  assert.equal(heatmapProgress(4, 3), 1);
});

test('any credited sets show a soft fill and opacity increases to full color', () => {
  for (const cap of [2, 3, weeklyHeatmapSetTarget]) {
    assert.equal(heatmapOpacity(0, cap), 0);
    assert.ok(heatmapOpacity(0.01, cap) >= 0.18);
    assert.ok(heatmapOpacity(0.5, cap) < heatmapOpacity(1, cap));
    assert.equal(heatmapOpacity(1, cap), 0.28);
    assert.ok(heatmapOpacity(1.5, cap) > heatmapOpacity(1, cap));
    assert.equal(heatmapOpacity(cap, cap), 1);
    assert.equal(heatmapOpacity(cap + 1, cap), 1);
  }
});
