import { exerciseLoad } from './exercises.ts';
import { completedRoutineSlots, setTargetLoad, workoutSetSuggestion, type RoutineSession, type SetTarget } from './routines.ts';
import { parseWeightInput, weightInput, type WeightUnit } from './weight-units.ts';
import { isPinLevel, parseSetInput, type WorkoutExercise, type WorkoutSet } from './workout.ts';
import type { PendingSetInput as SetInput, SetField } from './workout-resume.ts';

export type WorkoutSetSlot = { exerciseId: string; slot: number; pinMode: boolean; previous?: WorkoutSet; prescription?: SetTarget };

export function inputKey({ exerciseId, slot }: WorkoutSetSlot) {
  return `${exerciseId}:${slot}`;
}

export function stepSetField(value: string, field: SetField, unit: WeightUnit, pinMode: boolean, direction: 1 | -1) {
  const wholeNumber = field === 'reps' || (field === 'weight' && pinMode);
  const step = field === 'weight' && !pinMode ? (unit === 'lb' ? 5 : 2.5) : 1;
  const next = String(Number(Math.max(wholeNumber ? 1 : 0, (Number(value.replace(',', '.')) || 0) + step * direction).toFixed(4)));
  return next.length <= 7 ? next : value;
}

export function normalizeSetFieldEntry(value: string, field: 'weight' | 'reps', pinMode: boolean) {
  const input = value.trim();
  const wholeNumber = field === 'reps' || pinMode;
  if (input.length > 7 || !(wholeNumber ? /^\d+$/ : /^\d+(?:[.,]\d+)?$/).test(input)) return;
  const number = Number(input.replace(',', '.'));
  if (wholeNumber && number < 1) return;
  return String(number);
}

export function startingInput({ exerciseId, previous, prescription, pinMode }: WorkoutSetSlot, unit: WeightUnit, bodyweightKg?: number): SetInput {
  const load = exerciseLoad(exerciseId);
  const bodyweightLift = load === 'bodyweight-plus-added';
  const pinLevel = prescription?.pinLevel ?? previous?.pinLevel;
  const weightKg = pinMode ? undefined : prescription?.weightKg ?? previous?.weightKg ?? (bodyweightLift ? 0 : undefined);
  const prescribed = setTargetLoad(prescription, pinMode);
  const reps = prescription?.minReps ?? (prescribed === undefined || setTargetLoad(previous, pinMode) === prescribed ? previous?.reps : undefined);
  return {
    weight: pinMode ? String(pinLevel ?? '') : weightInput(weightKg, unit),
    reps: String(reps ?? ''),
    bodyweight: weightInput(bodyweightKg, unit),
    unit,
    weightKg,
    bodyweightKg,
    weighted: load !== 'reps-only' && (!bodyweightLift || !!weightKg),
    warmup: false,
  };
}

export function convertSetInput(input: SetInput, unit: WeightUnit, pinMode: boolean): SetInput {
  if (input.unit === unit) return input;
  const weightKg = parseWeightInput(input.weight, input.unit, input.weightKg);
  const bodyweightKg = parseWeightInput(input.bodyweight, input.unit, input.bodyweightKg);
  return {
    ...input, unit, weightKg, bodyweightKg,
    weight: !pinMode && Number.isFinite(weightKg) ? weightInput(weightKg, unit) : input.weight,
    bodyweight: Number.isFinite(bodyweightKg) ? weightInput(bodyweightKg, unit) : input.bodyweight,
  };
}

export function parseWorkoutSetInput(slot: WorkoutSetSlot, input: SetInput) {
  return parseSetInput(input.weighted ? input.weight : '0', input.reps, input.warmup,
    exerciseLoad(slot.exerciseId) === 'bodyweight-plus-added' ? input.bodyweight : '', input.unit,
    { weightKg: input.weighted ? input.weightKg : 0, bodyweightKg: input.bodyweightKg }, slot.pinMode);
}

export function missingSetField(slot: WorkoutSetSlot, input: SetInput): SetField {
  if (input.weighted && (slot.pinMode ? !isPinLevel(Number(input.weight)) : !/^\d+(?:[.,]\d+)?$/.test(input.weight))) return 'weight';
  if (!/^\d+$/.test(input.reps) || Number(input.reps) < 1) return 'reps';
  return exerciseLoad(slot.exerciseId) === 'bodyweight-plus-added' ? 'bodyweight' : 'reps';
}

export function nextWorkoutSetSlot(active: RoutineSession, draft: WorkoutExercise[], pinIds: readonly string[], afterExercise?: string) {
  const lifts = active.routine.lifts;
  const afterIndex = lifts.findIndex(({ exerciseId }) => exerciseId === afterExercise
    || (afterExercise !== undefined && active.swappedFrom?.[exerciseId]?.includes(afterExercise)));
  const start = Math.max(0, afterIndex);

  for (const { exerciseId, setCount } of [...lifts.slice(start), ...lifts.slice(0, start)]) {
    const logged = completedRoutineSlots(active, exerciseId, draft);
    const pinMode = pinIds.includes(exerciseId);
    let inheritedCount = 0;
    for (let slot = 0; slot < setCount; slot++) {
      const entry = logged.get(slot);
      if (entry) {
        if (entry.exerciseId !== exerciseId) inheritedCount++;
        continue;
      }
      const historySlot = Math.max(0, slot - inheritedCount);
      const previous = active.previous[exerciseId]?.filter((set) => (set.pinLevel !== undefined) === pinMode)[historySlot];
      const sets = draft.find((item) => item.exerciseId === exerciseId)?.sets ?? [];
      const { target: prescription } = workoutSetSuggestion(active, exerciseId, slot, historySlot, pinMode, sets);
      return { exerciseId, slot, pinMode, previous, prescription, setCount };
    }
  }
}
