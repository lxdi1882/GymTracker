import assert from 'node:assert/strict';
import test from 'node:test';

import { estimateStrength, setComparison, weekBoundaries, workoutSetComparison } from '../src/progression.ts';

const set = (weightKg, reps) => ({ weightKg, reps });
const previous = { completedAt: '2026-11-17T08:00:00.000Z', sets: [set(60, 5), set(60, 4), { ...set(90, 10), isWarmup: true }] };

test('Epley compares working sets with different loads and keeps singles exact', () => {
  assert.equal(estimateStrength(set(60, 7)), 74);
  assert.equal(estimateStrength(set(85, 1)), 85);
  assert.equal(estimateStrength(set(50, 11)), null);
  assert.equal(estimateStrength(set(0, 5)), null);
  assert.equal(estimateStrength({ ...set(60, 5), isWarmup: true }), null);
  assert.equal(setComparison(set(65, 5), previous).headline, '+5.8 kg estimated strength');
});

test('rep feedback uses the best set at the same load and handles ties and missing history', () => {
  assert.equal(setComparison(set(60, 7), previous).headline, '2 more reps than last time');
  assert.equal(setComparison(set(60, 3), previous).headline, '2 reps short of last time');
  assert.equal(setComparison(set(60, 5), previous).headline, 'Matched last time');
  assert.equal(setComparison(set(60, 7), null).headline, 'Baseline logged');
  assert.equal(setComparison({ ...set(60, 7), isWarmup: true }, previous).headline, 'Warm-up logged');
});

test('workout feedback reports the suggested reps or falls back to a comparable logged set', () => {
  const target = { weightKg: 60, minReps: 7 };
  const last = set(60, 5);
  assert.equal(workoutSetComparison(set(60, 7), target, last, 'kg').headline, 'Matched target');
  assert.equal(workoutSetComparison(set(60, 8), target, last, 'kg').headline, '1 more rep than target');
  assert.equal(workoutSetComparison(set(60, 5), target, last, 'kg').headline, '2 reps below target');
  assert.equal(workoutSetComparison(set(65, 5), undefined, last, 'kg').headline, '+5.8 kg estimated strength');
  assert.equal(workoutSetComparison({ ...set(0, 7), pinLevel: 4 }, { pinLevel: 4, minReps: 7 }, undefined, 'kg').headline, 'Matched target');
  assert.equal(workoutSetComparison(set(60, 7), undefined, undefined, 'kg').headline, 'Baseline logged');
  assert.equal(workoutSetComparison({ ...set(60, 3), isWarmup: true }, target, last, 'kg').headline, 'Warm-up logged');
});

test('changed weight or pin feedback reports both changes without a strength estimate', () => {
  const target = { weightKg: 23, minReps: 10 };
  assert.deepEqual(workoutSetComparison(set(20.5, 9), target, set(23, 12), 'kg'), {
    headline: 'Lower weight and fewer reps',
    detail: 'Target 23 kg × 10 · Logged 20.5 kg × 9',
  });
  assert.equal(workoutSetComparison(set(25.5, 9), target, undefined, 'kg').headline, 'Higher weight and fewer reps');
  assert.equal(workoutSetComparison(set(20.5, 11), target, undefined, 'kg').headline, 'Lower weight and more reps');
  assert.equal(workoutSetComparison(set(20.5, 10), target, undefined, 'kg').headline, 'Lower weight');
  assert.equal(workoutSetComparison(set(20.5, 9), undefined, set(23, 12), 'kg').headline, 'Lower weight and fewer reps');
  assert.equal(workoutSetComparison({ ...set(0, 9), pinLevel: 3 }, { pinLevel: 4, minReps: 10 }, undefined, 'kg').headline, 'Lower pin and fewer reps');
  assert.match(workoutSetComparison(set(65, 5), { weightKg: 60, minReps: 7 }, set(60, 5), 'kg').detail, /\+5\.8 kg estimated strength/);
});

test('weekly report uses a local Monday boundary', () => {
  const sunday = new Date(2026, 10, 22, 16);
  const monday = new Date(2026, 10, 16, 0);
  assert.equal(weekBoundaries(sunday).start, monday.toISOString());
});
