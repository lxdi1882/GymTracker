import type { WeightUnit } from './weight-units.ts';

export const themeChoices = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'gruvbox', label: 'Gruvbox' },
  { value: 'tokyo-night', label: 'Tokyo Night' },
  { value: 'dracula', label: 'Dracula' },
  { value: 'catppuccin-mocha', label: 'Catppuccin Mocha' },
  { value: 'everforest', label: 'Everforest' },
  { value: 'monochrome', label: 'Monochrome' },
  { value: 'solarized-dark', label: 'Solarized Dark' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
  { value: 'paper', label: 'Paper' },
  { value: 'training-times', label: 'The Training Times' },
  { value: 'last-rep', label: 'Last Rep!' },
] as const;

export type ThemeChoice = (typeof themeChoices)[number]['value'];

export type WorkoutHeatmapFullColorSets = 2 | 3;

export type AppPreferences = {
  theme: ThemeChoice;
  weightUnit: WeightUnit;
  reduceMotion: boolean;
  workoutHeatmapFullColorSets: WorkoutHeatmapFullColorSets;
  pinnedGraphExerciseIds?: string[];
  pinLevelExerciseIds?: string[];
  lastMachineByExercise?: Record<string, string>;
};

export const defaultPreferences: AppPreferences = {
  theme: 'system',
  weightUnit: 'kg',
  reduceMotion: false,
  workoutHeatmapFullColorSets: 3,
};

export function normalizePreferences(value?: Partial<AppPreferences> | null): AppPreferences {
  const pins = value?.pinnedGraphExerciseIds;
  const machines = value?.lastMachineByExercise;
  return {
    theme: themeChoices.find((choice) => choice.value === value?.theme)?.value ?? defaultPreferences.theme,
    weightUnit: value?.weightUnit === 'lb' ? 'lb' : 'kg',
    reduceMotion: value?.reduceMotion === true,
    workoutHeatmapFullColorSets: value?.workoutHeatmapFullColorSets === 2 ? 2 : defaultPreferences.workoutHeatmapFullColorSets,
    ...(machines && typeof machines === 'object' && !Array.isArray(machines) && {
      lastMachineByExercise: Object.fromEntries(Object.entries(machines).filter(([id, machine]) => id && typeof machine === 'string' && machine)),
    }),
    ...(Array.isArray(value?.pinLevelExerciseIds) && {
      pinLevelExerciseIds: [...new Set(value.pinLevelExerciseIds.filter((id) => typeof id === 'string' && id.trim()))],
    }),
    ...(Array.isArray(pins) && {
      pinnedGraphExerciseIds: [...new Set(pins.filter((id) => typeof id === 'string' && id.trim()))],
    }),
  };
}
