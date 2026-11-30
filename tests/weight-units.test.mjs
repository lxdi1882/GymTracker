import assert from 'node:assert/strict';
import test from 'node:test';

import { weightInput } from '../src/weight-units.ts';
import { parseSetInput } from '../src/workout.ts';

test('pound entry converts new values and preserves exact prefilled kilograms', () => {
  const original = { weightKg: 25, bodyweightKg: 73.1 };
  const load = weightInput(original.weightKg, 'lb');
  const bodyweight = weightInput(original.bodyweightKg, 'lb');
  assert.deepEqual(parseSetInput(load, '8', false, bodyweight, 'lb', original), {
    ...original, reps: 8,
  });

  const edited = parseSetInput('100', '10', false, '180', 'lb', original);
  assert.ok(Math.abs(edited.weightKg - 45.359237) < 1e-8);
  assert.ok(Math.abs(edited.bodyweightKg - 81.6466266) < 1e-8);
  assert.throws(() => parseSetInput('100 lb', '8', false, '', 'lb'));
});
