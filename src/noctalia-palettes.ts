import type { PresetPalette } from './theme';

// Base colors from https://github.com/noctalia-dev/community-palettes.
// GymTracker adds surface levels, chart colors, and neumorphic shadows.
export const cyberpunkPalette = {
  surface: '#0C1017',
  surfaceContainer: '#11151D',
  navigationSurface: '#171D29',
  surfaceHigh: '#222938',
  onSurface: '#DFEBFC',
  onSurfaceVariant: '#CDBCE3',
  outline: '#7C9BC5',
  outlineVariant: '#5478A0',
  primary: '#E9C94D',
  onPrimary: '#0E1015',
  primaryContainer: '#373421',
  onPrimaryContainer: '#FFF0A8',
  secondaryContainer: '#351E28',
  onSecondaryContainer: '#FFC0DE',
  tertiaryContainer: '#0E312C',
  onTertiaryContainer: '#8DFFE0',
  chartSurface: '#151D2B',
  chartInk: '#E7F2FF',
  chartLine: '#E9C94D',
  chartAccent: '#69F0DF',
  chartGrid: '#617494',
  error: '#FF9BA9',
  shadow: '#05080BB3',
  highlight: '#80A4D138',
} satisfies PresetPalette;
