import { createContext, useContext } from 'react';

type Palette = {
  statusBar: 'light' | 'dark';
  surface: string;
  surfaceContainer: string;
  navigationSurface: string;
  surfaceHigh: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  chartSurface: string;
  chartInk: string;
  chartLine: string;
  chartGrid: string;
  heatmapSaturation: number;
  heatmapLightness: number;
  error: string;
  scrim: string;
  shadow: string;
  highlight: string;
};

const light: Palette = {
  statusBar: 'dark',
  surface: '#E4E9F1',
  surfaceContainer: '#E4E9F1',
  navigationSurface: '#FFFFFF',
  surfaceHigh: '#D9E0EC',
  onSurface: '#202A3D',
  onSurfaceVariant: '#4B5870',
  outline: '#747F94',
  outlineVariant: '#BAC5D6',
  primary: '#49418A',
  onPrimary: '#FFFFFF',
  primaryContainer: '#DCD8FA',
  onPrimaryContainer: '#302665',
  secondaryContainer: '#C9EEDC',
  onSecondaryContainer: '#133D33',
  tertiaryContainer: '#FFE3AE',
  onTertiaryContainer: '#523512',
  chartSurface: '#302665',
  chartInk: '#F4EEFF',
  chartLine: '#D9CAFF',
  chartGrid: '#6E649E',
  heatmapSaturation: 76,
  heatmapLightness: 43,
  error: '#9C2F3D',
  scrim: '#18223599',
  shadow: '#A6B3C7',
  highlight: '#FFFFFF',
};

const dark: Palette = {
  statusBar: 'light',
  surface: '#1D2230',
  surfaceContainer: '#252B3A',
  navigationSurface: '#282F40',
  surfaceHigh: '#30384B',
  onSurface: '#F0F2FA',
  onSurfaceVariant: '#C2CADE',
  outline: '#A5AFC5',
  outlineVariant: '#56627A',
  primary: '#CBC2FF',
  onPrimary: '#28204F',
  primaryContainer: '#433969',
  onPrimaryContainer: '#EEE8FF',
  secondaryContainer: '#244D42',
  onSecondaryContainer: '#D1F7E6',
  tertiaryContainer: '#594329',
  onTertiaryContainer: '#FFE9BE',
  chartSurface: '#29213F',
  chartInk: '#F4EEFF',
  chartLine: '#D9CAFF',
  chartGrid: '#7F73AA',
  heatmapSaturation: 90,
  heatmapLightness: 66,
  error: '#FFB4BC',
  scrim: '#090B14B3',
  shadow: '#111521',
  highlight: '#343C4E',
};

function makeTheme(colors: Palette) {
  return {
    colors,
    depth: {
      raised: `5px 5px 12px ${colors.shadow}, -5px -5px 12px ${colors.highlight}`,
      compact: `3px 3px 7px ${colors.shadow}, -3px -3px 7px ${colors.highlight}`,
      recessed: `inset 2px 2px 5px ${colors.shadow}, inset -2px -2px 5px ${colors.highlight}`,
    },
  };
}

type Theme = ReturnType<typeof makeTheme>;
export const themes = { light: makeTheme(light), dark: makeTheme(dark) };
export const ThemeContext = createContext(themes.light);

export function useTheme() {
  return useContext(ThemeContext);
}

export function createThemedStyles<T>(create: (theme: Theme) => T) {
  const lightStyles = create(themes.light);
  const darkStyles = create(themes.dark);
  return function useStyles() {
    return useTheme() === themes.dark ? darkStyles : lightStyles;
  };
}
