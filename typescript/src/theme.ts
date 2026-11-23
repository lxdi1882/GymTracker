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
  error: string;
  scrim: string;
  shadow: string;
  highlight: string;
};

// Add a palette with the same roles and select it here to retheme the app.
const palette: Palette = {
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
  error: '#9C2F3D',
  scrim: '#18223599',
  shadow: '#A6B3C7',
  highlight: '#FFFFFF',
};

export const colors = palette;
export const depth = {
  raised: `5px 5px 12px ${palette.shadow}, -5px -5px 12px ${palette.highlight}`,
  compact: `3px 3px 7px ${palette.shadow}, -3px -3px 7px ${palette.highlight}`,
  recessed: `inset 2px 2px 5px ${palette.shadow}, inset -2px -2px 5px ${palette.highlight}`,
};
