import assert from 'node:assert/strict';
import test from 'node:test';

import { leagueRank, liftStrengthRank, muscleStrengthProgress, rankedSetEstimate, workoutMuscleProgress } from '../src/ranking/strength-rank.ts';
import { calculateCoverage } from '../src/training-plan.ts';
import { rankedLifts } from '../src/ranking/workout-results.ts';

test('only deadlift, barbell bench press, and barbell squat earn strength ranks', () => {
  const ranked = ['deadlift', 'barbell-bench-press', 'barbell-squat'];
  assert.deepEqual(rankedLifts, ranked);
  const lifts = [...ranked, 'incline-dumbbell-press', 'leg-press-machine', 'romanian-deadlift'];
  const rows = lifts.map((exerciseId) => ({ day: '2026-11-01', exerciseId, estimateKg: 150 }));
  assert.deepEqual(lifts.filter((id) => liftStrengthRank(id, 150)), ranked);
  assert.deepEqual(workoutMuscleProgress([], rows).promotions.map(({ exerciseId }) => exerciseId), ranked);
});

test('same-day chest variants share a slot and only the best three days contribute', () => {
  const scores = [90, 81, 72, 63].map((estimateKg, index) => ({
    day: `2026-11-0${index + 1}`, exerciseId: 'barbell-bench-press', estimateKg,
  }));
  scores.push({ day: '2026-11-01', exerciseId: 'incline-dumbbell-press', estimateKg: 36 });
  const progress = muscleStrengthProgress(scores);
  assert.equal(progress.pp, 207.5);
  assert.deepEqual(progress.history.map(({ pp }) => pp), [100, 167.5, 207.5, 207.5]);
  assert.equal(progress.rank, 'Gold IV');
  assert.equal(leagueRank(225).name, 'Challenger');
});

test('lats and upper back share the back PP budget and deadlift covers lower back', () => {
  const day = '2026-11-01';
  const progress = muscleStrengthProgress([
    { day, exerciseId: 'lat-pulldown-machine', estimateKg: 70 },
    { day, exerciseId: 't-bar-rows-wide-grip', estimateKg: 65 },
    { day, exerciseId: 'deadlift', estimateKg: 140 },
  ]);
  assert.equal(progress.groups.find(({ name }) => name === 'Back').pp, 100);
  assert.equal(progress.groups.find(({ name }) => name === 'Legs').pp, 100 / 3);
  const coverage = calculateCoverage([{ day, muscleGroup: 'Legs', subTarget: 'Posterior Chain' }], {});
  for (const muscle of ['glutes', 'hamstrings', 'lower-back']) {
    assert.equal(coverage.find(({ muscle: name }) => name === muscle).count, 1);
  }
  assert.equal(coverage.find(({ muscle }) => muscle === 'lower-back').supportingDays, 1);
  assert.equal(rankedSetEstimate('close-grip-pull-ups', { weightKg: 12.5, reps: 4 }), null);
  assert.equal(rankedSetEstimate('close-grip-pull-ups', { weightKg: 12.5, reps: 4, bodyweightKg: 69 }), 81.5 * (1 + 4 / 30));
});
