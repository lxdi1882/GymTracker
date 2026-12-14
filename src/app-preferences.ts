import type { WeightUnit } from './weight-units.ts';

export const themeChoices = [
  { value: 'system', label: 'Pop · System', category: null },
  { value: 'pop-light', label: 'Pop · Light', category: 'Flat' },
  { value: 'pop-dark', label: 'Pop · Dark', category: 'Flat' },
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
export const restTimerChoices = [
  { seconds: 0, label: 'Off' }, { seconds: 60, label: '60s' }, { seconds: 90, label: '90s' },
  { seconds: 120, label: '2 min' }, { seconds: 180, label: '3 min' }, { seconds: 300, label: '5 min' },
  { seconds: 480, label: '8 min' },
] as const;
export const minRestTimerSeconds = 5;
export const maxRestTimerSeconds = 480;

export function isRestTimerDuration(seconds: unknown): seconds is number {
  return typeof seconds === 'number' && Number.isInteger(seconds)
    && seconds >= minRestTimerSeconds && seconds <= maxRestTimerSeconds;
}

export type AppPreferences = {
  theme: ThemeChoice;
  weightUnit: WeightUnit;
  reduceMotion: boolean;
  muteSounds?: boolean;
  workoutHeatmapFullColorSets: WorkoutHeatmapFullColorSets;
  restTimerSeconds: number;
  restTimerByExercise?: Record<string, number>;
  workoutNotification?: boolean;
  restTimerSound?: boolean;
  pinnedGraphExerciseIds?: string[];
  pinLevelExerciseIds?: string[];
  lastMachineByExercise?: Record<string, string>;
};

export const defaultPreferences: AppPreferences = {
  theme: 'system',
  weightUnit: 'kg',
  reduceMotion: false,
  workoutHeatmapFullColorSets: 3,
  restTimerSeconds: 0,
};

export type RestTimerPreferences = Pick<AppPreferences, 'restTimerSeconds' | 'restTimerByExercise'>;

export function restTimerForExercise(preferences: RestTimerPreferences, exerciseId: string) {
  const overrides = preferences.restTimerByExercise;
  return overrides && Object.hasOwn(overrides, exerciseId) ? overrides[exerciseId] : preferences.restTimerSeconds;
}

export function normalizePreferences(value?: Partial<AppPreferences> | null): AppPreferences {
  const pins = value?.pinnedGraphExerciseIds;
  const machines = value?.lastMachineByExercise;
  const restTimers = value?.restTimerByExercise;
  return {
    theme: themeChoices.find((choice) => choice.value === value?.theme)?.value ?? defaultPreferences.theme,
    weightUnit: value?.weightUnit === 'lb' ? 'lb' : 'kg',
    ...(value?.muteSounds === true && { muteSounds: true }),
    reduceMotion: value?.reduceMotion === true,
    workoutHeatmapFullColorSets: value?.workoutHeatmapFullColorSets === 2 ? 2 : defaultPreferences.workoutHeatmapFullColorSets,
    restTimerSeconds: isRestTimerDuration(value?.restTimerSeconds) ? value.restTimerSeconds : defaultPreferences.restTimerSeconds,
    ...(value?.workoutNotification === true && { workoutNotification: true }),
    ...(value?.restTimerSound === true && { restTimerSound: true }),
    ...(restTimers && typeof restTimers === 'object' && !Array.isArray(restTimers) && {
      restTimerByExercise: Object.fromEntries(Object.entries(restTimers)
        .filter(([id, seconds]) => id.trim() && (seconds === 0 || isRestTimerDuration(seconds)))),
    }),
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
