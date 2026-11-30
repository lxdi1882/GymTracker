import assert from 'node:assert/strict';
import test from 'node:test';

import { exercises } from '../src/exercises.ts';
import { heatmapRegions, muscleHeatmap, workoutHeatmapCounts } from '../src/muscle-heatmap.ts';

test('every built-in exercise assigns its entire working set to body regions', () => {
  for (const { id } of exercises) {
    const { total, regions } = muscleHeatmap([{ exerciseId: id, workingSets: 1 }], exercises);
    assert.equal(total, 1, id);
    assert.ok(regions.every(({ region, share }) => region !== 'unmapped' && region in heatmapRegions && share > 0), id);
    assert.ok(Math.abs(regions.reduce((sum, { share }) => sum + share, 0) - 1) < 1e-12, id);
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

test('custom targets map to their catalog muscle and unknown targets remain visible', () => {
  const custom = { id: 'custom-1', name: 'Custom raise', muscleGroup: 'Shoulders', subTarget: 'Lateral delts', isDefault: false };
  const missing = { id: 'custom-2', name: 'Imported exercise', muscleGroup: '', subTarget: '', isDefault: false };
  const { total, regions } = muscleHeatmap([
    { exerciseId: custom.id, workingSets: 3 },
    { exerciseId: missing.id, workingSets: 1 },
  ], [custom, missing]);
  assert.equal(total, 4);
  assert.deepEqual(regions, [
    { region: 'sideDelts', share: 0.75, lifts: [{ id: custom.id, name: custom.name, sets: 3 }] },
    { region: 'unmapped', share: 0.25, lifts: [{ id: missing.id, name: missing.name, sets: 1 }] },
  ]);
});
