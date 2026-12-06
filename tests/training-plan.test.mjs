import assert from 'node:assert/strict';
import test from 'node:test';

import { exerciseLoad, exercises, matchesExerciseSearch } from '../src/exercises.ts';
import { calculateCoverage, calculateGoalSubTargets, exerciseGoalMuscles, goalAreaNames, nextWorkoutLift, normalizeMuscleGoals, recommendRoutine, routineGoalMuscles, suggestExerciseSwaps, weeklyMuscleProgress, workoutShortcuts } from '../src/training-plan.ts';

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

test('chest sub-targets deduplicate training days independently of the whole-chest goal', () => {
  const rows = [
    { day: '2026-11-23', muscleGroup: 'Chest', subTarget: 'Upper' },
    { day: '2026-11-23', muscleGroup: 'Chest', subTarget: 'upper chest' },
    { day: '2026-11-23', muscleGroup: 'Chest', subTarget: 'Mid' },
    { day: '2026-11-24', muscleGroup: 'Chest', subTarget: 'Mid' },
    { day: '2026-11-24', muscleGroup: 'Core', subTarget: 'Obliques' },
  ];
  const details = calculateGoalSubTargets(rows);
  assert.deepEqual(details.chest, [
    { name: 'Upper chest', count: 1 }, { name: 'Mid chest', count: 2 }, { name: 'Lower chest', count: 0 },
  ]);
  assert.deepEqual(details.core, [{ name: 'Abs', count: 0 }, { name: 'Obliques', count: 1 }]);
  assert.equal(calculateCoverage(rows, {}).find(({ muscle }) => muscle === 'chest').count, 2);
});

test('routine recommendations use distinct muscles and only credit goals that can advance today', () => {
  const catalog = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const routine = (id, exerciseIds) => ({ id, name: id, lifts: exerciseIds.map((exerciseId) => ({ exerciseId, setCount: 3 })) });
  const legs = routine('Leg Day', ['barbell-squat', 'leg-press-machine', 'hamstring-curls']);
  const push = routine('Push Day', ['barbell-bench-press', 'lateral-raise']);
  const pull = routine('Pull Day', ['lat-pulldown-machine']);
  const day = '2026-11-25';
  const rows = [
    { ...catalog.get('barbell-squat'), day },
    { ...catalog.get('hamstring-curls'), day: '2026-11-24' },
    { ...catalog.get('barbell-bench-press'), day: '2026-11-23' },
    { ...catalog.get('lateral-raise'), day: '2026-11-23' },
  ];
  const goals = { chest: 1, lats: 0, 'side-delts': 3 };
  const plan = weeklyMuscleProgress(rows, goals, day);
  assert.deepEqual(routineGoalMuscles(legs, catalog), ['quads', 'hamstrings']);
  assert.deepEqual(goalAreaNames(routineGoalMuscles(legs, catalog)), ['Legs']);
  assert.deepEqual(plan.trainedToday, ['quads']);
  assert.equal(recommendRoutine([legs, push, pull], catalog, plan).routine, push);
  assert.deepEqual(recommendRoutine([legs, pull], catalog, plan).muscles, ['hamstrings']);
  assert.equal(recommendRoutine([pull], catalog, plan), undefined);
  const tomorrow = weeklyMuscleProgress(rows, goals, '2026-11-26');
  assert.deepEqual(recommendRoutine([push, legs], catalog, tomorrow).muscles, ['quads', 'hamstrings']);
});

test('back goals follow catalog targets and count supporting work separately', () => {
  const catalog = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const rows = [
    ['lat-pulldown-machine', '2026-11-23'], ['single-arm-dumbbell-row', '2026-11-23'],
    ['t-bar-rows-wide-grip', '2026-11-24'], ['barbell-shrug', '2026-11-25'],
    ['back-extension', '2026-11-24'], ['dumbbell-romanian-deadlift', '2026-11-25'],
  ].map(([id, day]) => ({ ...catalog.get(id), day }));
  const goals = normalizeMuscleGoals({ back: 3, lats: 0, 'lower-back': 4 });
  const coverage = calculateCoverage(rows, goals);
  assert.deepEqual(coverage.filter(({ muscle }) => ['lats', 'upper-back', 'lower-back'].includes(muscle)), [
    { muscle: 'lats', count: 1, target: 0 },
    { muscle: 'upper-back', count: 2, target: 3 },
    { muscle: 'lower-back', count: 2, target: 4, supportingDays: 1 },
  ]);
  assert.equal(coverage.some(({ muscle }) => muscle === 'back'), false);
  for (const exercise of exercises.filter(({ muscleGroup }) => muscleGroup === 'Back')) {
    assert.deepEqual(exerciseGoalMuscles(exercise), [exercise.subTarget.toLowerCase().replace(' ', '-')]);
  }
  assert.deepEqual(exerciseGoalMuscles({ muscleGroup: 'Back', subTarget: 'Rhomboids' }), ['upper-back']);
  assert.deepEqual(exerciseGoalMuscles({ muscleGroup: 'Back', subTarget: 'Back' }), []);
});

test('swap suggestions prioritize matching movements and keep unrelated muscles out', () => {
  const bench = exercises.find(({ id }) => id === 'barbell-bench-press');
  const chestSuggestions = suggestExerciseSwaps(bench, exercises).map(({ id }) => id);
  assert.deepEqual(chestSuggestions.slice(0, 3),
    ['dumbbell-bench-press', 'machine-chest-press', 'smith-machine-bench-press']);
  assert.deepEqual(new Set(chestSuggestions), new Set(exercises
    .filter(({ id, muscleGroup }) => id !== bench.id && muscleGroup === 'Chest')
    .map(({ id }) => id)));
  const pulldown = exercises.find(({ id }) => id === 'lat-pulldown-machine');
  const suggestions = suggestExerciseSwaps(pulldown, exercises);
  assert.ok(suggestions.some(({ id }) => id === 'close-grip-pull-ups'));
  assert.ok(suggestions.every(({ subTarget }) => subTarget === 'Lats'));
});

test('the expanded library has stable unique entries, search, and logging modes', () => {
  assert.equal(exercises.length, 102);
  assert.equal(new Set(exercises.map(({ id }) => id)).size, exercises.length);
  assert.equal(new Set(exercises.map(({ name }) => name.toLowerCase())).size, exercises.length);
  assert.ok(matchesExerciseSearch('Push-Up', 'push up'));
  assert.ok(matchesExerciseSearch('Rope Triceps Pushdown', 'triceps rope'));
  assert.ok(!matchesExerciseSearch('Rope Triceps Pushdown', 'dumbbell rope'));
  assert.equal(exerciseLoad('push-up'), 'reps-only');
  assert.equal(exerciseLoad('dumbbell-bench-press'), 'per-hand');
  assert.equal(exerciseLoad('pull-up'), 'bodyweight-plus-added');
});
