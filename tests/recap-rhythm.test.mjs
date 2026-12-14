import assert from 'node:assert/strict';
import test from 'node:test';
import { hitPitch, replayInterval, replayVolumes } from '../src/recap-rhythm.ts';
import { sessionVolume, recapPinKgPerLevel } from '../src/workout.ts';

test('each eight-hit phrase resolves an octave up, then repeats', () => {
  const phrase = Array.from({ length: 8 }, (_, i) => hitPitch(i));
  assert.equal(phrase[0], 1);
  assert.equal(phrase.at(-1), 2);
  assert.ok(phrase.every(rate => rate >= 1 && rate <= 2));
  assert.deepEqual(Array.from({ length: 8 }, (_, i) => hitPitch(i + 8)), phrase);
});

test('short sessions leave space between hits and long sessions cap the tempo', () => {
  assert.equal(replayInterval(0), replayInterval(1));
  assert.equal(replayInterval(1), 185);
  assert.ok(replayInterval(30) < replayInterval(11));
  assert.equal(replayInterval(1000), 74);
});

test('the volume counter lands on the exact recap total for mixed and fractional loads', () => {
  const exercises = [
    { exerciseId: 'barbell-row', sets: [{ weightKg: 0.1, reps: 1, isWarmup: true }] },
    { exerciseId: 'barbell-squat', sets: [{ weightKg: 0.2, reps: 1 }, { weightKg: 0.3, reps: 1 }] },
  ];
  const volumes = replayVolumes(exercises, recapPinKgPerLevel);
  assert.equal(volumes.at(-1), sessionVolume(exercises).kg);
  exercises.push({ exerciseId: 'lat-pulldown-machine', sets: [{ pinLevel: 5, weightKg: 0, reps: 8 }] });
  const mixed = replayVolumes(exercises, recapPinKgPerLevel);
  assert.deepEqual(mixed.slice(0, -1), volumes);
  assert.equal(mixed.length, 5);
  assert.equal(mixed.at(-1), sessionVolume(exercises).kg);
  assert.deepEqual(replayVolumes([], recapPinKgPerLevel), [0]);
});
