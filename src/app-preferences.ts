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
  { value: 'oxide', label: 'Oxide' },
  { value: 'osaka-jade', label: 'Osaka Jade' },
  { value: 'occult-umbral', label: 'Occult Umbral' },
  { value: 'oasis-abyss', label: 'Oasis Abyss' },
  { value: 'kanagawa-paper', label: 'Kanagawa Paper' },
  { value: 'garnet', label: 'Garnet' },
  { value: 'frutilla', label: 'Frutilla' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
  { value: 'chocolatada', label: 'Chocolatada' },
  { value: 'cherry-blossom', label: 'Cherry Blossom' },
  { value: 'breeze', label: 'Breeze' },
  { value: 'catppuccin-latte', label: 'Catppuccin Latte' },
  { value: 'breeze-light', label: 'Breeze Light' },
  { value: 'creamy-forest', label: 'Creamy Forest' },
  { value: 'flexoki-light', label: 'Flexoki Light' },
  { value: 'seabed-light', label: 'SeaBed Light' },
  { value: 'alpenglow-light', label: 'Alpenglow Light' },
  { value: 'solarized-light', label: 'Solarized Light' },
  { value: 'paper', label: 'Paper' },
] as const;

export type ThemeChoice = (typeof themeChoices)[number]['value'];

export type WorkoutHeatmapFullColorSets = 2 | 3;

export type AppPreferences = {
  theme: ThemeChoice;
  weightUnit: WeightUnit;
  reduceMotion: boolean;
  workoutHeatmapFullColorSets: WorkoutHeatmapFullColorSets;
  pinnedGraphExerciseIds?: string[];
};

export const defaultPreferences: AppPreferences = {
  theme: 'system',
  weightUnit: 'kg',
  reduceMotion: false,
  workoutHeatmapFullColorSets: 3,
};

export function normalizePreferences(value?: Partial<AppPreferences> | null): AppPreferences {
  const pins = value?.pinnedGraphExerciseIds;
  return {
    theme: themeChoices.find((choice) => choice.value === value?.theme)?.value ?? defaultPreferences.theme,
    weightUnit: value?.weightUnit === 'lb' ? 'lb' : 'kg',
    reduceMotion: value?.reduceMotion === true,
    workoutHeatmapFullColorSets: value?.workoutHeatmapFullColorSets === 2 ? 2 : defaultPreferences.workoutHeatmapFullColorSets,
    ...(Array.isArray(pins) && {
      pinnedGraphExerciseIds: [...new Set(pins.filter((id) => typeof id === 'string' && id.trim()))],
    }),
  };
}
