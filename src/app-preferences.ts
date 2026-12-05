import type { WeightUnit } from './weight-units.ts';

export const themeChoices = [
  { value: 'system', label: 'System', category: null },
  { value: 'training-times', label: 'The Training Times', category: 'Flat' },
  { value: 'last-rep', label: 'Last Rep!', category: 'Flat' },
  { value: 'dot-matrix', label: 'Dot Matrix', category: 'Flat' },
  { value: 'daylight', label: 'Daylight', category: 'Flat' },
  { value: 'dusk', label: 'Dusk', category: 'Flat' },
  { value: 'graphite', label: 'Graphite', category: 'Flat' },
  { value: 'deep-sea', label: 'Deep Sea', category: 'Flat' },
  { value: 'ember', label: 'Ember', category: 'Flat' },
  { value: 'gruvbox-flat', label: 'Gruvbox Flat', category: 'Flat' },
  { value: 'everforest-flat', label: 'Everforest Flat', category: 'Flat' },
  { value: 'light', label: 'Light', category: 'Neumorphic' },
  { value: 'dark', label: 'Dark', category: 'Neumorphic' },
  { value: 'gruvbox', label: 'Gruvbox', category: 'Neumorphic' },
  { value: 'tokyo-night', label: 'Tokyo Night', category: 'Neumorphic' },
  { value: 'dracula', label: 'Dracula', category: 'Neumorphic' },
  { value: 'catppuccin-mocha', label: 'Catppuccin Mocha', category: 'Neumorphic' },
  { value: 'everforest', label: 'Everforest', category: 'Neumorphic' },
  { value: 'monochrome', label: 'Monochrome', category: 'Neumorphic' },
  { value: 'solarized-dark', label: 'Solarized Dark', category: 'Neumorphic' },
  { value: 'cyberpunk', label: 'Cyberpunk', category: 'Neumorphic' },
  { value: 'paper', label: 'Paper', category: 'Neumorphic' },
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
  theme: 'dot-matrix',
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
