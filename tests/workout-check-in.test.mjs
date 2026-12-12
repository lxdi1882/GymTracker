import assert from 'node:assert/strict';
import test from 'node:test';

import { checkInYearStart, monthlyCheckIns, workoutCheckInRecap, workoutCheckInTrends } from '../src/workout-check-in.ts';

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
  assert.deepEqual(result.sleep.averages, { low: 90, high: 100 });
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


test('monthly check-ins use stored training days and independent denominators, including Light Days', () => {
  const sessions = [
    { id: 'same-day-1', completedAt: '2026-12-01T00:10:00Z', localTrainingDay: '2026-11-30', sleepRating: 1, lightDay: true },
    { id: 'same-day-2', completedAt: '2026-12-01T00:05:00Z', localTrainingDay: '2026-11-30', sleepRating: 3, energyRating: 2 },
    { id: 'high', completedAt: '2026-12-01T13:00:00Z', localTrainingDay: '2026-12-01', energyRating: 5 },
    { id: 'unrated', completedAt: '2026-12-02T00:00:00Z', localTrainingDay: '2026-12-02' },
    { id: 'old', completedAt: '2025-12-14T00:00:00Z', localTrainingDay: '2025-12-14', sleepRating: 1 },
    { id: 'future', completedAt: '2026-12-13T00:00:00Z', localTrainingDay: '2026-12-13', sleepRating: 1 },
  ];
  assert.equal(checkInYearStart(now), '2026-01-01');
  const months = monthlyCheckIns(sessions, now);
  assert.equal(months.length, 12);
  const [november, december] = months.slice(-2);
  assert.equal(november.month, '2026-11');
  assert.deepEqual(november.sleepRating, { total: 2, low: [sessions[0]], average: [sessions[1]], high: [] });
  assert.deepEqual(november.energyRating, { total: 1, low: [sessions[1]], average: [], high: [] });
  assert.deepEqual(december.sleepRating, { total: 0, low: [], average: [], high: [] });
  assert.deepEqual(december.energyRating, { total: 1, low: [], average: [], high: [sessions[2]] });
  assert.ok(months.slice(0, -2).every(({ sleepRating }) => sleepRating.total === 0));
});

test('rolling comparisons use only workouts logged by each sampled date', () => {
  const low = Array.from({ length: 5 }, (_, index) => workout(35 - index, 90, { sleepRating: 2 }));
  const high = Array.from({ length: 5 }, (_, index) => workout(30 - index, 100, { sleepRating: 5 }));
  const recent = Array.from({ length: 5 }, (_, index) => workout(5 - index, 100, { sleepRating: 2 }));
  const result = workoutCheckInTrends([workout(100, 100), ...low, ...high, ...recent], now);

  assert.equal(result.history[0].sleep, null);
  assert.equal(result.history.at(-2).through, now.getTime() - 7 * 86_400_000);
  assert.equal(result.history.at(-2).sleep, -10);
  assert.equal(result.history.at(-1).sleep, -5);
  assert.equal(result.history.at(-1).sleep, result.sleep.percent);
  assert.ok(result.history.every(({ energy }) => energy === null));
});
