import assert from 'node:assert/strict';
import test from 'node:test';

import { exerciseLoad, exercises, matchesExerciseSearch } from '../src/exercises.ts';
import { calculateCoverage, nextWorkoutLift, suggestExerciseSwaps, workoutShortcuts } from '../src/training-plan.ts';

test('one-tap shortcuts keep a busy station reachable and retain the previous split order', () => {
  const a = 'barbell-bench-press';
  const b = 'lat-pulldown-machine';
  const c = 't-bar-rows-wide-grip';
  const triceps = 'single-arm-cable-extension';
  const plan = { bySplit: { torso: [a, b, c, triceps] }, recent: [c, triceps, b, 'cable-crunch'] };
  const ordered = workoutShortcuts(exercises, { split: 'torso', core: true }, plan);
  assert.deepEqual(ordered.slice(0, 3), [a, b, c]);
  assert.ok(ordered.includes('cable-crunch'));
  assert.ok(!ordered.includes(triceps));

  const worked = [{ exerciseId: a, sets: [{ weightKg: 80, reps: 5 }] }];
  assert.equal(nextWorkoutLift([a, b, c], a, worked), b);
  assert.equal(nextWorkoutLift([a, b, c], c, worked), b);
  assert.equal(nextWorkoutLift([a, b, c], b, [...worked, { exerciseId: b, sets: [{ weightKg: 15, reps: 8, isWarmup: true }] }]), c);
});

test('coverage uses one hit per muscle per day and individual goal overrides', () => {
  const rows = [
    { day: '2026-11-23', muscleGroup: 'Chest', subTarget: 'Mid' },
    { day: '2026-11-23', muscleGroup: 'Chest', subTarget: 'Upper' },
    { day: '2026-11-24', muscleGroup: 'Chest', subTarget: 'Mid' },
    { day: '2026-11-24', muscleGroup: 'Shoulders', subTarget: 'Side Delts' },
  ];
  const coverage = calculateCoverage(rows, { 'side-delts': 3 });
  assert.deepEqual(coverage.find(({ muscle }) => muscle === 'chest'), { muscle: 'chest', count: 2, target: 2 });
  assert.deepEqual(coverage.find(({ muscle }) => muscle === 'side-delts'), { muscle: 'side-delts', count: 1, target: 3 });
  assert.equal(coverage.find(({ muscle }) => muscle === 'triceps').count, 0);
});

test('swap suggestions prioritize matching movements and keep unrelated muscles out', () => {
  const bench = exercises.find(({ id }) => id === 'barbell-bench-press');
  assert.deepEqual(suggestExerciseSwaps(bench, exercises).slice(0, 3).map(({ id }) => id),
    ['dumbbell-bench-press', 'machine-chest-press', 'smith-machine-bench-press']);
  const pulldown = exercises.find(({ id }) => id === 'lat-pulldown-machine');
  const suggestions = suggestExerciseSwaps(pulldown, exercises);
  assert.ok(suggestions.some(({ id }) => id === 'close-grip-pull-ups'));
  assert.ok(suggestions.every(({ subTarget }) => subTarget === 'Lats'));
});

test('the expanded library has stable unique entries, search, and logging modes', () => {
  assert.equal(exercises.length, 100);
  assert.equal(new Set(exercises.map(({ id }) => id)).size, exercises.length);
  assert.equal(new Set(exercises.map(({ name }) => name.toLowerCase())).size, exercises.length);
  assert.ok(matchesExerciseSearch('Push-Up', 'push up'));
  assert.ok(matchesExerciseSearch('Rope Triceps Pushdown', 'triceps rope'));
  assert.ok(!matchesExerciseSearch('Rope Triceps Pushdown', 'dumbbell rope'));
  assert.equal(exerciseLoad('push-up'), 'reps-only');
  assert.equal(exerciseLoad('dumbbell-bench-press'), 'per-hand');
  assert.equal(exerciseLoad('pull-up'), 'bodyweight-plus-added');
});
