import type { WeightUnit } from './weight-units';

export type SetField = 'weight' | 'reps' | 'bodyweight';

export type PendingSetInput = Record<SetField, string> & {
  weighted: boolean;
  warmup: boolean;
  unit: WeightUnit;
  weightKg?: number;
  bodyweightKg?: number;
  edited?: Partial<Record<SetField, true>>;
};

export type WorkoutResume = {
  session: number;
  offset: number;
  exerciseId?: string;
  values: Record<string, PendingSetInput>;
};
