import assert from 'node:assert/strict';
import test from 'node:test';

import { addWorkoutSet, deleteHistoryWorkout, updateHistoryWorkout, finishDraft, finishRankedWorkout, loadCareerRank, loadHistoryDay, loadHistoryMonth, loadHistoryWorkout, loadWorkoutLog, loadWorkoutPage, previewLiftResult, removeWorkoutSet } from '../src/workout-storage.web.ts';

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
    const initial = await loadWorkoutLog();
    assert.equal(initial.workouts.length, 30);
    assert.equal(initial.workouts[0].durationSeconds, 0);
    assert.equal((await loadWorkoutPage(initial.nextCursor)).workouts.length, 2);
    assert.ok(initial.catalog.length > 1);
    await addWorkoutSet('barbell-squat', { weightKg: 65, reps: 4 });
    await removeWorkoutSet('barbell-squat', 0);
    const workout = await finishDraft();
    assert.deepEqual(workout.exercises[0].sets, [{ weightKg: 65, reps: 4 }]);
    const saved = await loadWorkoutLog();
    assert.equal(saved.workouts[0].id, workout.id);
    assert.deepEqual(saved.draft, []);
    await assert.rejects(finishDraft(), /no workout/);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('web ranks one best score per lift per day and training days independently', async () => {
  const key = 'gym-tracker.workout-log';
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const exerciseId = 'barbell-squat';
  const recorded = (weightKg) => [{ exerciseId, sets: [{ weightKg, reps: 1 }] }];
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([[key, JSON.stringify({ draft: recorded(65), workouts: [
    { id: 'same-day-1', completedAt: yesterday.toISOString(), exercises: recorded(70) },
    { id: 'same-day-2', completedAt: yesterday.toISOString(), exercises: recorded(75) },
  ] })]]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (name) => values.get(name), setItem: (name, value) => values.set(name, value) },
  });

  try {
    assert.equal((await loadCareerRank()).pp, 75);
    assert.deepEqual((await previewLiftResult(exerciseId)).board, [75, 65]);
    const finish = await finishRankedWorkout();
    assert.equal(finish.ppGain, 48.75);
    assert.equal(finish.training.days, 2);
    assert.equal(finish.grade, 'C');
    assert.equal((await loadCareerRank()).pp, 123.75);
    const [year, month, day] = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((value) => String(value).padStart(2, '0'));
    const date = `${year}-${month}-${day}`;
    const [summary] = await loadHistoryDay(date);
    assert.deepEqual(summary.rank, { ppGain: 48.75, grade: 'C', recordCount: 0 });
    const saved = await loadHistoryWorkout(finish.workout.id);
    assert.equal(saved.reconstructed, false);
    assert.equal(saved.rank.ppGain, 48.75);
    const older = await loadHistoryWorkout('same-day-1');
    assert.equal(older.reconstructed, true);
    assert.equal(older.rank.ppGain, 70);

    await addWorkoutSet(exerciseId, { weightKg: 80, reps: 1 });
    const bigWin = await finishRankedWorkout();
    assert.equal(bigWin.grade, 'S');
    assert.deepEqual((await loadHistoryMonth(`${year}-${month}`)).find(({ day }) => day === date), {
      day: date, workoutCount: 2, recordCount: 2,
    });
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
  let data = JSON.stringify({ draft: recorded(85), workouts: [original] });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (name) => name === key ? data : null, setItem: (_name, value) => { data = value; } },
  });

  try {
    const later = await finishRankedWorkout();
    await addWorkoutSet(exerciseId, { weightKg: 90, reps: 1 });
    const fixed = recorded(80);
    await updateHistoryWorkout(original.id, fixed, original.exercises);
    assert.equal((await loadHistoryWorkout(later.workout.id)).rank.grade, 'S');
    await deleteHistoryWorkout(original.id);
    assert.equal((await loadHistoryWorkout(later.workout.id)).rank.grade, 'C');
    assert.equal((await loadCareerRank()).pp, 85);
    assert.deepEqual((await loadWorkoutLog()).draft, recorded(90));
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});
