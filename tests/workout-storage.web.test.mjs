import assert from 'node:assert/strict';
import test from 'node:test';

import { changeProfile, discardRoutine, loadProfile, addWorkoutSet, logTimedSet, removeDraftSet, loadWorkoutContext, deleteHistoryWorkout, updateHistoryWorkout, finishDraft, finishRankedWorkout, loadTrainingPlan, loadTrainingProfile, saveMuscleGoal, startRoutine, loadHistoryDay, loadHistoryMonth, loadHistoryWorkout, loadWorkoutLog, loadWorkoutPage, removeWorkoutSet } from '../src/workout-storage.web.ts';
import { loadCheckInWorkouts, loadRatedWorkouts, loadAppPreferences, saveAppPreferences, loadHistoryMonthOverview, loadLiftPerformance, loadLiftRecords, saveNamedMachine, loadWeeklyWorkouts, loadWorkingSetCounts, saveWeeklyWorkoutGoal } from '../src/workout-storage.web.ts';
import { isRestDay } from '../src/weekly-workouts.ts';
import { deleteRoutine, saveRoutine } from '../src/workout-storage.web.ts';

test('browser preview preserves old local history and keeps logging after switching storage on Android', async () => {
  const key = 'gym-tracker.workout-log';
  const draft = [{ exerciseId: 'barbell-squat', sets: [{ weightKg: 60, reps: 5 }] }];
  const original = Array.from({ length: 32 }, (_, index) => ({
    id: `old-${index}`,
    completedAt: new Date(Date.UTC(2026, 10, 22 - index)).toISOString(),
    exercises: draft,
  }));
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([[key, JSON.stringify({ draft, workouts: original })]]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (name) => values.get(name), setItem: (name, value) => values.set(name, value) },
  });

  try {
    const preferenceKey = 'gym-tracker:app-preferences';
    values.set(preferenceKey, JSON.stringify({ theme: 'dark', weightUnit: 'lb' }));
    const preferences = await loadAppPreferences();
    assert.equal(preferences.workoutHeatmapFullColorSets, 3);
    assert.equal(preferences.restTimerSeconds, 0);
    const updatedPreferences = { ...preferences, theme: 'pop-dark', muteSounds: true, workoutHeatmapFullColorSets: 2, restTimerSeconds: 480,
      restTimerByExercise: { 'barbell-squat': 275, 'barbell-bench-press': 0 } };
    await saveAppPreferences(updatedPreferences);
    assert.deepEqual(await loadAppPreferences(), updatedPreferences);

    const initial = await loadWorkoutLog();
    assert.equal(initial.workouts.length, 30);
    assert.equal(initial.workouts[0].durationSeconds, 0);
    assert.equal((await loadWorkoutPage(initial.nextCursor)).workouts.length, 2);
    assert.ok(initial.catalog.length > 1);
    assert.deepEqual(await loadWorkingSetCounts(), [{ exerciseId: 'barbell-squat', workingSets: 32 }]);
    await addWorkoutSet('barbell-squat', { weightKg: 65, reps: 4 });
    await removeWorkoutSet('barbell-squat', 0);
    const workout = await finishDraft();
    assert.deepEqual(workout.exercises[0].sets, [{ weightKg: 65, reps: 4 }]);
    const saved = await loadWorkoutLog();
    assert.equal(saved.workouts[0].id, workout.id);
    assert.deepEqual(saved.draft, []);
    await assert.rejects(finishDraft(), /no workout/);
    await addWorkoutSet('close-grip-pull-ups', { weightKg: 0, reps: 15, isWarmup: true });
    await addWorkoutSet('close-grip-pull-ups', { weightKg: 0, reps: 11 });
    await addWorkoutSet('close-grip-pull-ups', { weightKg: 0, reps: 9 });
    await finishDraft();
    const reps = await loadLiftPerformance('close-grip-pull-ups', 'reps', 'all');
    assert.equal(reps.sessionCount, 1);
    assert.equal(reps.points[0].value, 11);
    assert.equal((await loadLiftPerformance('close-grip-pull-ups', 'strength', 'all')).sessionCount, 0);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('web keeps freestyle ungraded and counts distinct training days', async (t) => {
  const key = 'gym-tracker.workout-log';
  const today = new Date(2026, 10, 25, 12);
  t.mock.timers.enable({ apis: ['Date'], now: today });
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const exerciseId = 'barbell-squat';
  const recorded = (weightKg) => [{ exerciseId, sets: [{ weightKg, reps: 1 }] }];
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([[key, JSON.stringify({ draft: recorded(65), goals: { back: 3 }, workouts: [
    { id: 'same-day-1', completedAt: yesterday.toISOString(), exercises: recorded(70) },
    { id: 'same-day-2', completedAt: yesterday.toISOString(), exercises: recorded(75) },
  ] })]]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (name) => values.get(name), setItem: (name, value) => values.set(name, value) },
  });

  try {
    const finish = await finishRankedWorkout();
    assert.equal(finish.training.days, 2);
    assert.deepEqual((await loadTrainingPlan()).trainedToday, ['quads']);
    assert.equal(finish.grade, null);
    assert.equal(finish.newTrainingDay, true);
    assert.deepEqual(finish.muscleGoalGains, [{ muscle: 'quads', before: 1, after: 2, target: 2 }]);
    const [year, month, day] = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((value) => String(value).padStart(2, '0'));
    const date = `${year}-${month}-${day}`;
    const [summary] = await loadHistoryDay(date);
    assert.deepEqual(summary.rank, { grade: null, recordCount: 0 });
    const saved = await loadHistoryWorkout(finish.workout.id);
    assert.equal(saved.reconstructed, false);
    assert.deepEqual(saved.assessment.highlights, []);
    const older = await loadHistoryWorkout('same-day-1');
    assert.equal(older.reconstructed, false);
    assert.equal(older.rank, null);

    await addWorkoutSet(exerciseId, { weightKg: 80, reps: 1 });
    const bigWin = await finishRankedWorkout();
    assert.equal(bigWin.grade, null);
    assert.equal(bigWin.newTrainingDay, false);
    assert.deepEqual(bigWin.muscleGoalGains, []);
    assert.equal(bigWin.highlights.length, 2);
    assert.deepEqual((await loadHistoryMonth(`${year}-${month}`)).find(({ day }) => day === date), {
      day: date, workoutCount: 2, recordCount: 1,
    });
    const { days, ...totals } = await loadHistoryMonthOverview(`${year}-${month}`);
    assert.equal(days.length, 2);
    assert.deepEqual(totals, { workouts: 4, volumeKg: 290, durationSeconds: 0, workingSets: 4 });

    await saveMuscleGoal('lats', 1);
    await addWorkoutSet('lat-pulldown-machine', { weightKg: 50, reps: 10 });
    await addWorkoutSet('t-bar-rows-wide-grip', { weightKg: 40, reps: 10 });
    await addWorkoutSet('dumbbell-romanian-deadlift', { weightKg: 30, reps: 10 });
    assert.deepEqual((await finishRankedWorkout()).muscleGoalGains, [
      { muscle: 'lats', before: 0, after: 1, target: 1 },
      { muscle: 'upper-back', before: 0, after: 1, target: 3 },
      { muscle: 'lower-back', before: 0, after: 1, target: 2 },
      { muscle: 'hamstrings', before: 0, after: 1, target: 2 },
    ]);
    assert.deepEqual((await loadTrainingPlan()).goals, { lats: 1, 'upper-back': 3 });
    assert.deepEqual(await loadWeeklyWorkouts(), { goal: 3, nextGoal: 3, thisWeek: 2, streak: 0, firstWeek: '2026-11-23' });
    await saveWeeklyWorkoutGoal(4);
    assert.equal((await loadWeeklyWorkouts()).nextGoal, 4);
    await saveWeeklyWorkoutGoal(3);
    assert.equal((await loadWeeklyWorkouts()).nextGoal, 3);
    await saveWeeklyWorkoutGoal(2);
    assert.equal(isRestDay('2026-11-23', '2026-11-23', '2026-11-23', 0), false);
    t.mock.timers.setTime(new Date(2026, 10, 30).getTime());
    const nextWeek = await loadWeeklyWorkouts();
    assert.deepEqual(nextWeek, { goal: 2, nextGoal: 2, thisWeek: 0, streak: 0, firstWeek: '2026-11-23' });
    assert.equal(isRestDay('2026-11-23', nextWeek.firstWeek, '2026-11-30', 0), true);
    assert.equal(isRestDay('2026-11-24', nextWeek.firstWeek, '2026-11-30', 2), false);
    assert.equal(isRestDay('2026-11-22', nextWeek.firstWeek, '2026-11-30', 0), false);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});


test('browser updates or deletes saved workouts independently of the active draft', async () => {
  const key = 'gym-tracker.workout-log';
  const now = new Date();
  const firstDate = new Date(now);
  firstDate.setDate(now.getDate() - 2);
  const exerciseId = 'barbell-squat';
  const recorded = (weightKg) => [{ exerciseId, sets: [{ weightKg, reps: 1 }] }];
  const original = { id: 'typo', completedAt: firstDate.toISOString(), exercises: recorded(800) };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let data = JSON.stringify({ draft: [], workouts: [original] });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (name) => name === key ? data : null, setItem: (_name, value) => { data = value; } },
  });

  try {
    await startRoutine({ id: 'squat', name: 'Squat', lifts: [
      { exerciseId, setCount: 1, targets: [{ weightKg: 85, minReps: 1 }] },
    ] });
    await logTimedSet(exerciseId, { weightKg: 85, reps: 1, routineSlot: 0 });
    const later = await finishRankedWorkout();
    await addWorkoutSet(exerciseId, { weightKg: 90, reps: 1 });
    const fixed = recorded(80);
    await updateHistoryWorkout(original.id, fixed, original.exercises);
    assert.equal((await loadHistoryWorkout(later.workout.id)).assessment.grade, 'S');
    await deleteHistoryWorkout(original.id);
    assert.equal((await loadHistoryWorkout(later.workout.id)).assessment.grade, 'A');
    assert.equal((await loadTrainingProfile()).training.days, 1);
    assert.deepEqual((await loadWorkoutLog()).draft, recorded(90));
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('browser draft clocks use the persisted start and set times', async () => {
  const values = new Map();
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const actualNow = Date.now;
  let now = Date.now() - 120_000;
  Date.now = () => now;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
  });
  try {
    const first = await logTimedSet('barbell-squat', { weightKg: 80, reps: 5 });
    assert.equal(first.runningSinceMs, now);
    now += 75_000;
    await logTimedSet('deadlift', { weightKg: 100, reps: 4 });
    const resumed = (await loadWorkoutContext()).draftState;
    assert.equal(resumed.exercises[1].sets[0].loggedAtMs, now);
    assert.equal(resumed.runningSinceMs, first.runningSinceMs);
    await removeDraftSet('deadlift', 0);
    const empty = await removeDraftSet('barbell-squat', 0);
    assert.equal(empty.runningSinceMs, null);
  } finally {
    Date.now = actualNow;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});

test('browser discards a populated routine draft and preserves profile, routines, and history', async (t) => {
  const values = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });

  const exerciseId = 'barbell-squat';
  await changeProfile({ type: 'haptics', enabled: false });
  await logTimedSet(exerciseId, { weightKg: 50, reps: 5 });
  const saved = await finishDraft();

  const routine = { id: 'squat', name: 'Squat', lifts: [{ exerciseId, setCount: 1 }] };
  await startRoutine(routine);
  await logTimedSet(exerciseId, { weightKg: 60, reps: 5, routineSlot: 0 });
  const before = await loadWorkoutContext();
  assert.ok(before.activeRoutine);
  assert.equal(before.draftState.exercises.length, 1);

  await discardRoutine();

  const after = await loadWorkoutContext();
  assert.equal(after.activeRoutine, null);
  assert.deepEqual(after.draftState, { exercises: [], elapsedBeforeMs: 0, runningSinceMs: null });
  assert.deepEqual(after.routines, before.routines);
  assert.equal((await loadProfile()).haptics, false);
  assert.deepEqual((await loadWorkoutLog()).workouts.map(({ id }) => id), [saved.id]);
});

test('browser deletes only the selected routine and keeps its completed workout', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });

  const exerciseId = 'barbell-squat';
  const routine = { id: 'squat-day', name: 'Squat day', lifts: [{ exerciseId, setCount: 1 }] };
  const other = { ...routine, id: 'other-squat-day' };
  await saveRoutine(routine);
  await saveRoutine(other);
  await startRoutine(routine);
  await logTimedSet(exerciseId, { weightKg: 60, reps: 5, routineSlot: 0 });
  const { workout } = await finishRankedWorkout({ note: 'Paused reps.' });
  const history = await loadHistoryWorkout(workout.id);

  assert.deepEqual(await deleteRoutine(routine.id), [other]);
  assert.deepEqual((await loadWorkoutContext()).routines, [other]);
  assert.deepEqual(await loadHistoryWorkout(workout.id), history);
});

test('browser keeps named machine targets, pin records, and weighted history independent', async (t) => {
  const now = new Date(2026, 10, 25, 12);
  t.mock.timers.enable({ apis: ['Date'], now });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (name) => values.get(name), setItem: (name, value) => values.set(name, value) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });

  const baseId = 'lat-pulldown-machine';
  const machine = await saveNamedMachine(baseId, 'By the window');
  await saveAppPreferences({ ...await loadAppPreferences(), pinLevelExerciseIds: [machine.id] });
  await addWorkoutSet(baseId, { weightKg: 40, reps: 8 });
  await finishRankedWorkout();
  t.mock.timers.setTime(new Date(2026, 10, 26, 12).getTime());

  const routine = { id: 'pull', name: 'Pull', lifts: [{ exerciseId: machine.id, setCount: 1, targets: [{ pinLevel: 4, minReps: 8 }] }] };
  await startRoutine(routine);
  await logTimedSet(machine.id, { weightKg: 0, pinLevel: 4, reps: 8, routineSlot: 0 });
  const result = await finishRankedWorkout();
  assert.equal(result.grade, 'A');
  assert.ok((await loadWorkoutContext()).catalog.some(({ id }) => id === machine.id));
  assert.equal((await loadHistoryWorkout(result.workout.id)).workout.exercises[0].sets[0].pinLevel, 4);
  assert.deepEqual((await loadLiftRecords(machine.id)).bestRepsByPin, { 4: 8 });
  assert.equal((await loadLiftPerformance(machine.id, 'pin', 'all')).points[0].value, 76 / 15);
  assert.equal((await loadLiftPerformance(machine.id, 'strength', 'all')).sessionCount, 0);
  assert.equal((await loadLiftPerformance(baseId, 'pin', 'all')).sessionCount, 0);
  assert.equal((await loadLiftPerformance(baseId, 'weight', 'all')).points[0].value, 40);

  t.mock.timers.setTime(new Date(2026, 10, 27, 12).getTime());
  await addWorkoutSet(machine.id, { weightKg: 0, pinLevel: 15, reps: 7 });
  await finishRankedWorkout();
  t.mock.timers.setTime(new Date(2026, 10, 28, 12).getTime());
  await addWorkoutSet(machine.id, { weightKg: 0, pinLevel: 17, reps: 9, isWarmup: true });
  await addWorkoutSet(machine.id, { weightKg: 0, pinLevel: 15, reps: 9 });
  await addWorkoutSet(machine.id, { weightKg: 0, pinLevel: 16, reps: 4 });
  await finishRankedWorkout();
  const { points } = await loadLiftPerformance(machine.id, 'pin', 'all');
  assert.deepEqual(points.slice(-2).map(({ pinLevel, reps, value }) => ({ pinLevel, reps, value })), [
    { pinLevel: 15, reps: 7, value: 18.5 },
    { pinLevel: 15, reps: 9, value: 19.5 },
  ]);
});

test('web keeps optional ratings and Light Day across reads without changing the routine', async (t) => {
  const values = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => values.get(key), setItem: (key, value) => { values.set(key, value); } },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });

  const exerciseId = 'barbell-squat';
  const routine = { id: 'light-day', name: 'Leg day', lifts: [{ exerciseId, setCount: 2 }] };
  await saveRoutine(routine);
  const active = await startRoutine(routine, true);
  assert.deepEqual((await loadWorkoutContext()).activeRoutine, JSON.parse(JSON.stringify(active)));
  await logTimedSet(exerciseId, { weightKg: 50, reps: 8, routineSlot: 0 });
  const result = await finishRankedWorkout({ energyRating: 2, updateRoutine: true });
  assert.equal(result.plannedSets, 1);
  const saved = (await loadHistoryWorkout(result.workout.id)).workout;
  assert.deepEqual([saved.lightDay, saved.sleepRating, saved.energyRating], [true, undefined, 2]);
  const range = await loadCheckInWorkouts(new Date(Date.now() - 86_400_000), new Date());
  assert.deepEqual(range, []);
  const [rated] = await loadRatedWorkouts('2000-01-01', new Date());
  assert.equal(rated.id, saved.id);
  assert.deepEqual([rated.energyRating, rated.lightDay], [2, true]);
  const regular = await startRoutine(routine);
  assert.deepEqual(regular.routine, routine);
  assert.deepEqual(regular.previous[exerciseId], []);
  assert.equal(regular.plan[0].target.minReps, undefined);
});

test('the repeating week and weekly goals survive browser finishes and routine deletion', async (t) => {
  const { saveWeeklyRoutine } = await import('../src/workout-storage.web.ts');
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value),
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const routine = { id: 'upper', name: 'Upper', lifts: [{ exerciseId: 'barbell-bench-press', setCount: 1 }] };
  await saveRoutine(routine);
  await saveWeeklyWorkoutGoal(5);
  const schedule = ['upper', null, null, 'upper', null, null, null];
  await saveWeeklyRoutine(schedule);
  await assert.rejects(saveWeeklyRoutine(['bad', ...schedule.slice(1)]));
  for (const finish of [finishDraft, finishRankedWorkout]) {
    await startRoutine(routine);
    await addWorkoutSet('barbell-bench-press', { weightKg: 50, reps: 5, routineSlot: 0 });
    await finish();
    assert.deepEqual((await loadWorkoutContext()).weeklyRoutine, schedule);
    assert.equal((await loadWeeklyWorkouts()).nextGoal, 5);
  }
  await deleteRoutine('upper');
  assert.deepEqual((await loadWorkoutContext()).weeklyRoutine, Array(7).fill(null));
  assert.equal((await loadWorkoutLog()).workouts.length, 2);
});
