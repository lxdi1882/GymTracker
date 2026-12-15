import assert from 'node:assert/strict';
import test from 'node:test';
import { comparableRoutineHistory, recentWorkingSets, resolveRoutinePlan, workoutSetSuggestion } from '../src/routines.ts';
import { assessWorkout, badgesFromHistory, describePersonalTarget, describeSessionGrade, describeWorkingSet, groupBadges, legacyBenchmarkVersion, performanceBadge, personalEstimate, profileLiftHistory } from '../src/ranking/workout-results.ts';
import { sessionVolume, totalVolume, workingVolume } from '../src/workout.ts';

const bench = 'barbell-bench-press';
const squat = 'barbell-squat';
const pulldown = 'lat-pulldown-machine';
const context = { bodyweightKg: 72, sex: 'male', ageBand: '18–35' };
const set = (weightKg, reps, routineSlot) => ({ weightKg, reps, ...(routineSlot === undefined ? {} : { routineSlot }) });
const exercise = (exerciseId, sets) => ({ exerciseId, sets });
const session = (...exercises) => ({ id: 'workout', completedAt: '2026-11-29T00:00:00.000Z', durationSeconds: 90, programId: 0, trainingDayId: 0, exercises });
const planFor = (exerciseId, weightKg, minReps, count = 1) => Array.from({ length: count }, (_, slot) => ({ exerciseId, slot, target: { weightKg, minReps } }));
const grade = (workout, plan, history = [], strengthContext) => assessWorkout(workout, history, plan, strengthContext, 1, true);

test('volume uses every actual non-warm-up set, with decimal weights and zero-volume sessions', () => {
  const plan = planFor(bench, 60, 8, 3);
  const workout = session(exercise(bench, [
    { ...set(20, 10), isWarmup: true }, set(60, 8, 0), set(60, 8, 1), set(60, 7, 2),
  ]));
  assert.equal(workingVolume(workout.exercises), 1380);
  assert.equal(totalVolume(workout.exercises), 1580);
  const partial = grade(workout, plan, [], context);
  assert.deepEqual([partial.grade, partial.completedSets, partial.hits], ['B', 3, 2]);
  workout.exercises[0].sets.push(set(62.5, 3, 3));
  assert.equal(workingVolume(workout.exercises), 1567.5);
  assert.deepEqual([grade(workout, plan).completedSets, grade(workout, plan).grade], [3, 'B']);
  assert.equal(grade(workout, []).grade, null);
  assert.equal(grade(workout, []).workingSets, 4);
  assert.equal(workingVolume(session(exercise(bench, [{ ...set(20, 10), isWarmup: true }]), exercise('push-up', [set(0, 20)])).exercises), 0);
});

test('recap volume can include estimated pin sets while keeping warm-ups out', () => {
  const pin = { ...set(0, 12), pinLevel: 5 };
  const pinOnly = [exercise('leg-extension', [pin, { ...pin, pinLevel: 2, isWarmup: true }])];
  const mixed = [...pinOnly, exercise(bench, [set(40, 10)])];

  assert.equal(workingVolume(pinOnly, 5), 300);
  assert.equal(workingVolume(mixed, 5), 700);
  assert.equal(workingVolume(mixed), 400);
});

test('bodyweight volume uses the weight saved with each set and adds external load when applicable', () => {
  const bodyweight = { ...set(0, 10), bodyweightKg: 72 };
  const addedWeight = { ...set(7.5, 8), bodyweightKg: 70 };
  const workout = session(
    exercise('push-up', [bodyweight]),
    exercise('pull-up', [bodyweight, addedWeight, { ...bodyweight, isWarmup: true }]),
    exercise('hanging-knee-raise', [bodyweight]),
    exercise('dips', [set(5, 4)]),
    exercise(bench, [{ ...set(50, 8), bodyweightKg: 72 }]),
  );
  assert.equal(workingVolume(workout.exercises), 3200);
  assert.equal(describeWorkingSet('push-up', bodyweight), '72 kg bodyweight × 10');
  assert.equal(describeWorkingSet('pull-up', addedWeight), '77.5 kg total × 8');
  assert.equal(describeWorkingSet('dips', set(5, 4)), '5 kg added × 4');
  assert.equal(workingVolume([exercise('push-up', [set(0, 10)])]), 0);
});

test('a surplus in one set never cancels a deficit in another, and a range is fulfilled at its floor', () => {
  const plan = planFor(bench, 60, 8, 3).map((entry) => ({ ...entry, target: { ...entry.target, maxReps: 12 } }));
  const workout = session(exercise(bench, [set(60, 13, 0), set(60, 8, 1), set(60, 7, 2)]));
  assert.equal(grade(workout, plan).grade, 'B');
  assert.equal(workingVolume(workout.exercises), 1680);
  workout.exercises[0].sets[2].reps = 8;
  assert.equal(grade(workout, plan).grade, 'A');
});

test('B needs all gradable sets at the right load; C/D respond to skipped sets and missed prescribed work', () => {
  const result = (planned, completed, reps = 8) => grade(
    session(exercise(bench, Array.from({ length: completed }, (_, slot) => set(60, reps, slot)))),
    planFor(bench, 60, 8, planned),
  ).grade;
  assert.equal(result(2, 1), 'D');
  assert.equal(result(3, 2), 'C');
  assert.equal(result(20, 19), 'C');
  assert.equal(result(2, 2, 4), 'D');
  assert.equal(result(2, 2, 5), 'C');
  assert.equal(result(1, 1, 7), 'B');
  assert.equal(grade(session(exercise(bench, [set(57.5, 1, 0)])), planFor(bench, 60, 1)).grade, 'D');
});

test('an established plateau earns A and a heavier single without an estimated-strength PR is a highlight only', () => {
  const start = session(exercise(bench, [set(60, 8, 0), set(60, 8, 1), set(60, 8, 2)]));
  assert.equal(grade(start, planFor(bench, 60, 8, 3), [start]).grade, 'A');
  const heavySingle = grade(session(exercise(bench, [set(70, 1, 0)])), planFor(bench, 70, 1), [start]);
  assert.equal(heavySingle.grade, 'A');
  assert.deepEqual(heavySingle.highlights, [{ kind: 'weight', exerciseId: bench, before: 60, after: 70 }]);
});

test('comparable high-rep records and eligible estimated-strength records are independent ways to earn S', () => {
  const prior = session(exercise(pulldown, [set(50, 11)]), exercise(bench, [set(60, 8)]));
  const reps = grade(session(exercise(pulldown, [set(50, 12, 0)])), planFor(pulldown, 50, 11), [prior], context);
  assert.equal(reps.grade, 'S');
  assert.deepEqual(reps.highlights, [{ kind: 'reps', exerciseId: pulldown, before: 11, after: 12, loadKg: 50 }]);
  assert.deepEqual(reps.badgeChanges, []);
  const strength = grade(session(exercise(bench, [set(75, 4, 0)])), planFor(bench, 75, 4), [prior]);
  assert.equal(strength.grade, 'S');
  assert.deepEqual(strength.highlights.map(({ kind }) => kind), ['weight', 'estimate']);
});

test('a planned-lift PR earns A at 70% of prescribed reps and S at 90% with every set attempted', () => {
  const previous = session(exercise(bench, [set(60, 8)]));
  const benchPR = exercise(bench, [set(75, 6, 0)]);
  const benchPlan = planFor(bench, 75, 4);
  const squatPlan = planFor(squat, 95, 12, 3);
  const result = (lastReps, middleReps = 12) => grade(
    session(benchPR, exercise(squat, [set(95, 12, 0), set(95, middleReps, 1), set(95, lastReps, 2)])),
    [...benchPlan, ...squatPlan], [previous],
  );

  assert.equal(result(1, 10).grade, 'C');
  assert.equal(result(1, 11).grade, 'A');
  assert.equal(result(1).grade, 'A');
  assert.equal(result(7).grade, 'A');
  const partialS = result(8);
  assert.equal(partialS.grade, 'S');
  assert.equal(describeSessionGrade(partialS), 'Hit 3 of 4 working-set targets. Your PR boosted the grade.');
  assert.equal(describeSessionGrade(result(2)), 'Hit 3 of 4 working-set targets. Your PR boosted the grade.');

  const shortenedPlan = squatPlan.map((entry, slot) => ({
    ...entry, target: { ...entry.target, minReps: slot === 2 ? 4 : 16 },
  }));
  const skipped = session(benchPR, exercise(squat, [set(95, 16, 0), set(95, 16, 1)]));
  assert.equal(grade(skipped, [...benchPlan, ...shortenedPlan], [previous]).grade, 'A');
});

test('qualifying PRs give planned sets rep credit at adjusted weights and pin levels', () => {
  const previous = session(exercise(bench, [set(60, 8)]));
  const plan = [
    ...planFor(bench, 70, 6, 2),
    ...planFor(squat, 95, 8),
    { exerciseId: pulldown, slot: 0, target: { pinLevel: 6, minReps: 8 } },
  ];
  const workout = session(
    exercise(bench, [set(75, 6, 0), set(60, 6, 1)]),
    exercise(squat, [set(85, 8, 0)]),
    exercise(pulldown, [{ ...set(0, 8, 0), pinLevel: 5 }]),
  );

  const result = grade(workout, plan, [previous]);
  assert.deepEqual([result.grade, result.hits, result.targets], ['S', 0, 4]);
  assert.equal(grade(workout, plan).grade, 'D');

  workout.exercises[2].sets = [set(35, 8, 0)];
  assert.equal(grade(workout, plan, [previous]).grade, 'A');
});

test('warm-ups, extra slots, and unmatched work structures cannot earn a medal record', () => {
  const previous = session(exercise(bench, [set(60, 8), set(60, 8)]));
  const plan = planFor(bench, 60, 8, 2);
  const current = session(exercise(bench, [set(60, 8, 0), set(60, 8, 1), set(90, 6, 2), { ...set(150, 10), isWarmup: true }]));
  assert.equal(grade(current, plan, [previous]).grade, 'A');
  assert.deepEqual(grade(current, plan, [previous]).highlights.map(({ kind }) => kind), ['weight']);
  assert.equal(workingVolume(current.exercises), 1500);

  const assorted = session(exercise(pulldown, [set(50, 11)]));
  const currentTwo = session(exercise(pulldown, [set(50, 12, 0), set(50, 12, 1)]));
  assert.equal(grade(currentTwo, planFor(pulldown, 50, 11, 2), [assorted]).grade, 'A');
  const pastWithExtras = { ...previous, exercises: [exercise(bench, [set(60, 8, 0), set(60, 8, 1), set(60, 8, 2)])], assessment: { plan } };
  const addedReps = session(exercise(bench, [set(60, 9, 0), set(60, 8, 1)]));
  assert.equal(grade(addedReps, plan, [pastWithExtras]).highlights.find(({ kind }) => kind === 'reps').before, 16);
});

test('SS needs records on two distinct planned lifts or a genuine single-lift promotion', () => {
  const previous = session(exercise(bench, [set(60, 8)]), exercise(squat, [set(95, 5)]));
  const newBench = exercise(bench, [set(60, 9, 0)]);
  const newSquat = exercise(squat, [set(95, 6, 0)]);
  const benchPlan = planFor(bench, 60, 8);
  const squatPlan = planFor(squat, 95, 5);
  const one = grade(session(newBench), benchPlan, [previous], context);
  assert.equal(one.grade, 'S');
  assert.equal(one.highlights.length, 2);
  assert.equal(one.badgeChanges[0].previous, undefined);
  assert.equal(grade(session(newBench, newSquat), [...benchPlan, ...squatPlan], [previous]).grade, 'SS');

  const older = session(exercise(bench, [set(77, 1, 0)]));
  const historic = { ...older, assessment: grade(older, planFor(bench, 77, 1), [], context) };
  const promoted = grade(session(exercise(bench, [set(98, 1, 0)])), planFor(bench, 98, 1), [historic], context);
  assert.equal(promoted.grade, 'SS');
  assert.ok(promoted.badgeChanges[0].previous);
});

test('first strong performance places Gold immediately and a weaker supporting lift preserves the group leader', () => {
  const placement = session(exercise(bench, [set(50, 8, 0)]), exercise(squat, [set(90, 5, 0)]));
  const assessment = grade(placement, [...planFor(bench, 50, 8), ...planFor(squat, 90, 5)], [], context);
  assert.equal(assessment.grade, 'A');
  assert.equal(assessment.badgeChanges[0].name, 'Gold IV');
  assert.equal(assessment.badgeChanges[0].previous, undefined);
  const first = { ...placement, assessment };
  const weaker = session(exercise('deadlift', [set(70, 1, 0)]));
  const second = { ...weaker, assessment: grade(weaker, planFor('deadlift', 70, 1), [first], context) };
  const badges = badgesFromHistory([first, second]);
  assert.deepEqual(groupBadges('Legs', badges).map(({ exerciseId }) => exerciseId), [squat, 'deadlift']);
  assert.equal(groupBadges('Back', badges)[0].exerciseId, 'deadlift');
  assert.equal(performanceBadge(bench, set(98, 1)), null);
  assert.equal(performanceBadge(bench, set(98, 11), context), null);
  assert.equal(performanceBadge('dumbbell-bench-press', set(40, 5), context), null);
  assert.equal(personalEstimate('dumbbell-bench-press', set(30, 6)), 36);
  assert.equal(personalEstimate('close-grip-pull-ups', { ...set(10, 1), bodyweightKg: 72 }), 82);
  assert.equal(workingVolume([exercise('close-grip-pull-ups', [{ ...set(10, 1), bodyweightKg: 72 }])]), 82);
});

test('Gold uses the published median, and the displayed next set reaches a higher tier', () => {
  const silver = performanceBadge(bench, set(50, 7), context);
  assert.equal(silver.name, 'Silver I');
  assert.deepEqual(silver.next, { name: 'Gold IV', weightKg: 50, reps: 8 });
  assert.equal(performanceBadge(bench, silver.next, context).name, 'Gold IV');
  const gold = performanceBadge(bench, set(49, 10), context);
  assert.equal(gold.name, 'Gold IV');
  assert.ok(performanceBadge(bench, gold.next, context).index > gold.index);
  assert.equal(performanceBadge(bench, set(50, 8), { ...context, bodyweightKg: 80 }).name, 'Silver II');
  assert.equal(performanceBadge(bench, set(50, 8), { ...context, bodyweightKg: 40 }), null);
  assert.equal(performanceBadge(bench, set(50, 8), { ...context, ageBand: '12–17' }), null);
  assert.equal(performanceBadge(bench, { ...set(50, 8), isWarmup: true }, context), null);
});

test('the recalibrated bench ladder makes 100 kg Emerald and reuses saved gym performances', () => {
  const comparison = { ...context, bodyweightKg: 75 };
  const workout = session(exercise(bench, [set(100, 1)]));
  const assessment = assessWorkout(workout, [], [], comparison, 1, true, 'gymstreak-2026-v1');
  const saved = { ...workout, assessment };

  assert.equal(assessment.badgeChanges[0].name, 'Challenger');
  const [rank] = badgesFromHistory([saved]);
  assert.equal(rank.name, 'Emerald I');
  assert.equal(rank.next.name, 'Diamond IV');
  assert.equal(performanceBadge(bench, rank.next, comparison).name, rank.next.name);
  assert.equal(performanceBadge(bench, set(209, 1), comparison).name, 'Grandmaster');
  assert.equal(performanceBadge(bench, set(209.5, 1), comparison).name, 'Challenger');

  const following = { ...workout, completedAt: new Date(Date.parse(workout.completedAt) + 86_400_000).toISOString() };
  assert.deepEqual(assessWorkout(following, [saved], [], comparison, 2, true).badgeChanges, []);
});

test('legacy ranks stay separate and unbenchmarked lifts still get personal targets', () => {
  const workout = session(exercise(bench, [set(98, 1)]),
    exercise('incline-dumbbell-press', [set(25, 8), set(20, 10)]),
    exercise('hanging-knee-raise', [set(0, 12), { ...set(0, 20), isWarmup: true }]));
  const legacy = { ...workout, assessment: assessWorkout(workout, [], [], context, 1, true, legacyBenchmarkVersion) };
  assert.equal(legacy.assessment.badgeChanges[0].name, 'Gold II');
  assert.deepEqual(badgesFromHistory([legacy]), []);
  assert.equal(badgesFromHistory([legacy], legacyBenchmarkVersion)[0].name, 'Gold II');
  assert.equal(grade(workout, [], [legacy], context).badgeChanges[0].previous, undefined);
  const [, dumbbells, kneeRaise] = profileLiftHistory([workout]);
  assert.equal(describePersonalTarget(dumbbells), '25 kg per hand × 9');
  assert.equal(describePersonalTarget(kneeRaise), '13 reps');
});

test('explicit loads take precedence, fallback skips other loads and counts, and a mixed workout grades known targets', () => {
  const routine = { id: 'routine', name: 'Bench and back', lifts: [
    { exerciseId: bench, setCount: 1, targets: [{ weightKg: 60 }] },
    { exerciseId: pulldown, setCount: 1 },
  ] };
  const older = session(exercise(bench, [set(60, 8)]));
  const deload = session(exercise(bench, [set(50, 6)]));
  const differentSetCount = session(exercise(bench, [set(60, 10), set(60, 6)]));
  const plan = resolveRoutinePlan(routine, comparableRoutineHistory(routine, [differentSetCount, deload, older]));
  assert.deepEqual(plan[0].target, { weightKg: 60, minReps: 8, maxReps: undefined });
  const result = grade(session(exercise(bench, [set(60, 8, 0)]), exercise(pulldown, [set(40, 10, 0)])), plan);
  assert.equal(result.grade, 'A');
  assert.deepEqual(result.baselines, [pulldown]);
  assert.deepEqual([result.completedSets, result.targets], [2, 1]);
});

test('automatic targets use five comparable workouts and reps at the selected weight or pin', () => {
  const routine = { id: 'routine', name: 'Bench and back', lifts: [
    { exerciseId: bench, setCount: 2, targets: [null, { weightKg: 35, minReps: 6, maxReps: 8 }] },
    { exerciseId: pulldown, setCount: 1 },
  ] };
  const historyRow = (day, benchWeight, reps, pinLevel) => ({
    ...session(
      exercise(bench, [{ ...set(20, 15), isWarmup: true }, set(benchWeight, reps, 0), set(35, 10, 1)]),
      exercise(pulldown, [pinLevel === undefined ? set(40, reps, 0) : { ...set(0, reps, 0), pinLevel }]),
    ),
    completedAt: `2026-11-${day}T00:00:00.000Z`,
  });
  const history = [
    historyRow(10, 40, 20, 5),
    historyRow(16, 46, 5, 7),
    historyRow(13, 40, 4, 5),
    historyRow(14, 40, 5, 5),
    historyRow(12, 40, 8, 5),
    historyRow(15, 40, 6, 5),
    { ...session(exercise(pulldown, [set(40, 20, 0)])), completedAt: '2026-11-17T00:00:00.000Z' },
  ];
  const pinIds = [pulldown];
  const plan = resolveRoutinePlan(routine, comparableRoutineHistory(routine, history, pinIds), pinIds);
  assert.deepEqual(plan.map(({ target }) => target), [
    { weightKg: 40, minReps: 5, maxReps: 6 },
    { weightKg: 35, minReps: 6, maxReps: 8 },
    { pinLevel: 5, minReps: 5, maxReps: 6 },
  ]);
});

test('logging suggestions start with one workout, cap samples at five, and carry a working set forward', () => {
  const active = { routine: { id: 'push', name: 'Push', lifts: [{ exerciseId: bench, setCount: 3 }] },
    startedAt: 1, previous: {} };
  const warmup = { ...set(20, 12, 0), isWarmup: true };
  const warmupOnly = workoutSetSuggestion(active, bench, 1, 1, false, [warmup]);
  assert.equal(warmupOnly.target.minReps, undefined);
  const today = workoutSetSuggestion(active, bench, 1, 1, false, [warmup, set(45, 7, 0)]);
  assert.equal(today.fromToday, true);
  assert.deepEqual(today.target, { weightKg: 45, minReps: 7, maxReps: undefined });
  const history = [20, 6, 7, 8, 9, 10].map((reps, index) => ({
    ...session(exercise(bench, [warmup, set(50, reps, 0)])),
    completedAt: new Date(Date.UTC(2026, 10, 20 + index)).toISOString(),
  }));
  const suggestion = (workouts) => workoutSetSuggestion(
    { ...active, recentSets: recentWorkingSets([bench], workouts) }, bench, 0, 0, false, []).target;
  assert.equal(suggestion(history.slice(-1)).minReps, 10);
  assert.equal(suggestion(history.slice(-2)).minReps, 9);
  assert.deepEqual([suggestion(history.slice(-4)).minReps, suggestion(history.slice(-4)).maxReps], [8, 9]);
  assert.equal(suggestion(history).minReps, 8);
  assert.equal(workoutSetSuggestion({ ...active, plan: planFor(bench, 55, 6, 3) }, bench, 1, 1, false,
    [set(45, 7, 0)]).target.minReps, 6);
});

test('session volume labels pin estimates and counts warm-ups consistently', () => {
  const pins = [{ ...set(0, 10), pinLevel: 4 }, { ...set(0, 5), pinLevel: 2, isWarmup: true }];
  assert.deepEqual(sessionVolume([exercise(pulldown, pins)]), { label: 'Estimated total volume', kg: 250 });
  assert.deepEqual(sessionVolume([exercise(bench, [{ ...set(30, 8), isWarmup: true }])]), { label: 'Total volume', kg: 240 });
});

test('profile volume uses the same working pin estimates as History and excludes warmups', async () => {
  const { summarizeProfileWorkouts } = await import('../src/training-profile.ts');
  const summary = summarizeProfileWorkouts([{ localTrainingDay: '2026-11-22', durationSeconds: 180,
    exercises: [{ exerciseId: 'lat-pulldown-machine', sets: [
      { weightKg: 0, reps: 10, pinLevel: 5 }, { weightKg: 0, reps: 10, pinLevel: 2, isWarmup: true },
    ] }] }]);
  assert.equal(summary.volumeKg, 250);
  assert.equal(summary.estimatedVolume, true);
});
