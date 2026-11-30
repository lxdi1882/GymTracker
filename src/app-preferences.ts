import type { WeightUnit } from './weight-units.ts';

export type ThemeChoice = 'system' | 'light' | 'dark';

export type AppPreferences = {
  theme: ThemeChoice;
  weightUnit: WeightUnit;
  reduceMotion: boolean;
};

export const defaultPreferences: AppPreferences = {
  theme: 'system',
  weightUnit: 'kg',
  reduceMotion: false,
};

export function normalizePreferences(value?: Partial<AppPreferences> | null): AppPreferences {
  return {
    theme: value?.theme === 'dark' || value?.theme === 'light' ? value.theme : 'system',
    weightUnit: value?.weightUnit === 'lb' ? 'lb' : 'kg',
    reduceMotion: value?.reduceMotion === true,
  };
}
