import assert from 'node:assert/strict';
import test from 'node:test';

import { estimateStrength, setComparison, weekBoundaries } from '../src/progression.ts';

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

test('weekly report uses a local Monday boundary', () => {
  const sunday = new Date(2026, 10, 22, 16);
  const monday = new Date(2026, 10, 16, 0);
  assert.equal(weekBoundaries(sunday).start, monday.toISOString());
});
