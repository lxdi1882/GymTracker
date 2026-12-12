import assert from 'node:assert/strict';
import test from 'node:test';

import { workoutCheckInRecap, workoutCheckInTrends } from '../src/workout-check-in.ts';

const now = new Date('2026-12-12T12:00:00Z');
function workout(daysAgo, weightKg, ratings = {}, extras = []) {
  return {
    id: String(daysAgo),
    completedAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
    exercises: [{ exerciseId: 'barbell-bench-press', sets: [{ weightKg, reps: 5 }, ...extras] }],
    ...ratings,
  };
}

test('check-in trends use prior comparable bests and keep independent groups', () => {
  const baseline = workout(100, 100);
  const low = Array.from({ length: 5 }, (_, index) => workout(20 - index, 90, { sleepRating: 2, energyRating: 3 }));
  const high = Array.from({ length: 5 }, (_, index) => workout(10 - index, 100, { sleepRating: 4, energyRating: 4 }));
  const excluded = [
    workout(115, 300),
    workout(23, 200, { sleepRating: 1, lightDay: true }),
    workout(22, 90, {}, [{ weightKg: 200, reps: 5, isWarmup: true }]),
    workout(2, 0, { sleepRating: 1 }, [{ weightKg: 0, reps: 8, pinLevel: 3 }]),
  ];
  const result = workoutCheckInTrends([baseline, ...low, ...high, ...excluded], now);
  assert.equal(result.sleep.percent, -10);
  assert.equal(result.sleep.low.length, 5);
  assert.equal(result.sleep.high.length, 5);
  assert.equal(result.energy.low.length, 0);
  assert.equal(result.energy.high.length, 5);
  assert.equal(result.energy.percent, null);
  assert.equal(workoutCheckInTrends([baseline, ...low.slice(1), ...high], now).sleep.percent, null);
});

test('recap describes an actual accomplishment and prioritizes a low rating over a high one', () => {
  const result = { workout: workout(0, 50, { sleepRating: 1, energyRating: 5 }), hits: 8, targets: 9, workingSets: 9, highlights: [] };
  const name = () => 'bench press';
  assert.equal(workoutCheckInRecap(result, name), 'You showed up after a rough night and still hit 8 of 9 working-set targets.');
  assert.match(workoutCheckInRecap({ ...result, highlights: [{ exerciseId: 'bench' }] }, name), /set a PR on bench press/);
  assert.match(workoutCheckInRecap({ ...result, hits: 0 }, name), /logged 9 working sets/);
  assert.equal(workoutCheckInRecap({ ...result, workout: workout(0, 50, { sleepRating: 3 }) }, name), undefined);
});
