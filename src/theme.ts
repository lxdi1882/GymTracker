import { createContext, useContext } from 'react';

import type { ThemeChoice } from './app-preferences';
import { noctaliaPalettes } from './noctalia-palettes.ts';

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
  highlight: '#46516A38',
};

function makeTheme(colors: Palette, raisedDepth?: { raised: string; compact: string }) {
  return {
    colors,
    depth: {
      raised: raisedDepth?.raised ?? `5px 5px 12px ${colors.shadow}, -5px -5px 12px ${colors.highlight}`,
      compact: raisedDepth?.compact ?? `3px 3px 7px ${colors.shadow}, -3px -3px 7px ${colors.highlight}`,
      recessed: `inset 2px 2px 5px ${colors.shadow}, inset -2px -2px 5px ${colors.highlight}`,
    },
  };
}

type Theme = ReturnType<typeof makeTheme>;
export type PresetPalette = Omit<Palette, 'statusBar' | 'heatmapSaturation' | 'heatmapLightness' | 'scrim'>;

function makeLightPreset(palette: PresetPalette) {
  return makeTheme({ ...light, ...palette });
}

function makeDarkPreset(palette: PresetPalette) {
  const { shadow, highlight } = palette;
  return makeTheme({ ...dark, ...palette }, {
    raised: `inset 1px 2px 2px ${highlight}, 1px 2px 3px ${shadow}, 6px 8px 14px ${shadow}`,
    compact: `inset 1px 1px 2px ${highlight}, 1px 2px 3px ${shadow}, 4px 6px 10px ${shadow}`,
  });
}

export const themes = {
  light: makeTheme(light),
  dark: makeTheme(dark, {
    raised: 'inset 1px 2px 2px #C1CCFA30, 1px 2px 3px #080B14B3, 6px 8px 14px #080B14A6',
    compact: 'inset 1px 1px 2px #C1CCFA29, 1px 2px 3px #080B14B3, 4px 6px 10px #080B148C',
  }),
  gruvbox: makeDarkPreset({
    surface: '#282828',
    surfaceContainer: '#30302D',
    navigationSurface: '#34322E',
    surfaceHigh: '#3C3836',
    onSurface: '#FBF1C7',
    onSurfaceVariant: '#D5C4A1',
    outline: '#A89984',
    outlineVariant: '#74675D',
    primary: '#FABD2F',
    onPrimary: '#3B2A05',
    primaryContainer: '#513E20',
    onPrimaryContainer: '#FFE19B',
    secondaryContainer: '#3A482B',
    onSecondaryContainer: '#EBF3B5',
    tertiaryContainer: '#55392B',
    onTertiaryContainer: '#FFDFCA',
    chartSurface: '#30281F',
    chartInk: '#FBF1C7',
    chartLine: '#FABD2F',
    chartGrid: '#8C7458',
    error: '#FFAEA3',
    shadow: '#14110FB3',
    highlight: '#D5C4A134',
  }),
  'tokyo-night': makeDarkPreset({
    surface: '#1A1B26',
    surfaceContainer: '#222433',
    navigationSurface: '#252838',
    surfaceHigh: '#2F3248',
    onSurface: '#E0E7FF',
    onSurfaceVariant: '#BBC7ED',
    outline: '#96A6CE',
    outlineVariant: '#626C8E',
    primary: '#7AA2F7',
    onPrimary: '#131D39',
    primaryContainer: '#303F67',
    onPrimaryContainer: '#DFE8FF',
    secondaryContainer: '#234248',
    onSecondaryContainer: '#C1F5EC',
    tertiaryContainer: '#47365C',
    onTertiaryContainer: '#F5DEFF',
    chartSurface: '#1D2440',
    chartInk: '#E0E7FF',
    chartLine: '#7DCFFF',
    chartGrid: '#667BA8',
    error: '#FF9CAB',
    shadow: '#0C0D18B3',
    highlight: '#A6B9FE36',
  }),
  dracula: makeDarkPreset({
    surface: '#282A36',
    surfaceContainer: '#303241',
    navigationSurface: '#343647',
    surfaceHigh: '#3A3D50',
    onSurface: '#F8F8F2',
    onSurfaceVariant: '#CFCDE0',
    outline: '#AAACCA',
    outlineVariant: '#6D7090',
    primary: '#BD93F9',
    onPrimary: '#29163F',
    primaryContainer: '#493768',
    onPrimaryContainer: '#F1E2FF',
    secondaryContainer: '#254837',
    onSecondaryContainer: '#BAFFCB',
    tertiaryContainer: '#563448',
    onTertiaryContainer: '#FFDBED',
    chartSurface: '#322743',
    chartInk: '#F8F8F2',
    chartLine: '#FF79C6',
    chartGrid: '#8772A4',
    error: '#FFACA8',
    shadow: '#13141EB3',
    highlight: '#D7C3FF38',
  }),
  'catppuccin-mocha': makeDarkPreset({
    surface: '#1E1E2E',
    surfaceContainer: '#272839',
    navigationSurface: '#2C2D3F',
    surfaceHigh: '#313244',
    onSurface: '#CDD6F4',
    onSurfaceVariant: '#BAC2DE',
    outline: '#A6ADC8',
    outlineVariant: '#686E89',
    primary: '#CBA6F7',
    onPrimary: '#2C1D3F',
    primaryContainer: '#493B5F',
    onPrimaryContainer: '#F4E4FF',
    secondaryContainer: '#304539',
    onSecondaryContainer: '#C6F4CD',
    tertiaryContainer: '#533E39',
    onTertiaryContainer: '#FFE2D1',
    chartSurface: '#29243C',
    chartInk: '#E2E9FF',
    chartLine: '#F5C2E7',
    chartGrid: '#82769C',
    error: '#F38BA8',
    shadow: '#11111BB3',
    highlight: '#CDD6F436',
  }),
  everforest: makeDarkPreset({
    surface: '#2D353B',
    surfaceContainer: '#343F41',
    navigationSurface: '#384445',
    surfaceHigh: '#3D4949',
    onSurface: '#E9E1CA',
    onSurfaceVariant: '#D3C9AC',
    outline: '#AEB79F',
    outlineVariant: '#6D7D70',
    primary: '#A7C080',
    onPrimary: '#253019',
    primaryContainer: '#414E35',
    onPrimaryContainer: '#E3F0BD',
    secondaryContainer: '#2F4947',
    onSecondaryContainer: '#C7F0DB',
    tertiaryContainer: '#544735',
    onTertiaryContainer: '#FFE3B4',
    chartSurface: '#283731',
    chartInk: '#E9E1CA',
    chartLine: '#A7C080',
    chartGrid: '#7E8D70',
    error: '#FFA9A6',
    shadow: '#151F1DB3',
    highlight: '#DAE7C93A',
  }),
  monochrome: makeDarkPreset({
    surface: '#222222',
    surfaceContainer: '#2A2A2A',
    navigationSurface: '#2E2E2E',
    surfaceHigh: '#373737',
    onSurface: '#F5F5F5',
    onSurfaceVariant: '#CCCCCC',
    outline: '#A8A8A8',
    outlineVariant: '#707070',
    primary: '#E0E0E0',
    onPrimary: '#212121',
    primaryContainer: '#454545',
    onPrimaryContainer: '#FFFFFF',
    secondaryContainer: '#383838',
    onSecondaryContainer: '#E7E7E7',
    tertiaryContainer: '#505050',
    onTertiaryContainer: '#F5F5F5',
    chartSurface: '#292929',
    chartInk: '#F5F5F5',
    chartLine: '#E0E0E0',
    chartGrid: '#777777',
    error: '#FFACB2',
    shadow: '#0B0B0BB3',
    highlight: '#FFFFFF30',
  }),
  'solarized-dark': makeDarkPreset({
    surface: '#002B36',
    surfaceContainer: '#073642',
    navigationSurface: '#0A3A46',
    surfaceHigh: '#10424E',
    onSurface: '#FDF6E3',
    onSurfaceVariant: '#BCC9C7',
    outline: '#95AFAE',
    outlineVariant: '#527984',
    primary: '#62C6BD',
    onPrimary: '#002C31',
    primaryContainer: '#145052',
    onPrimaryContainer: '#CAFFF2',
    secondaryContainer: '#384718',
    onSecondaryContainer: '#EBF2B0',
    tertiaryContainer: '#513D23',
    onTertiaryContainer: '#FFE6AB',
    chartSurface: '#022F39',
    chartInk: '#FDF6E3',
    chartLine: '#5CCBC2',
    chartGrid: '#5F858C',
    error: '#FFAB98',
    shadow: '#001821B3',
    highlight: '#93CFD433',
  }),
  oxide: makeDarkPreset(noctaliaPalettes.oxide),
  'osaka-jade': makeDarkPreset(noctaliaPalettes['osaka-jade']),
  'occult-umbral': makeDarkPreset(noctaliaPalettes['occult-umbral']),
  'oasis-abyss': makeDarkPreset(noctaliaPalettes['oasis-abyss']),
  'kanagawa-paper': makeLightPreset(noctaliaPalettes['kanagawa-paper']),
  garnet: makeDarkPreset(noctaliaPalettes.garnet),
  frutilla: makeDarkPreset(noctaliaPalettes.frutilla),
  cyberpunk: makeDarkPreset(noctaliaPalettes.cyberpunk),
  chocolatada: makeDarkPreset(noctaliaPalettes.chocolatada),
  'cherry-blossom': makeLightPreset(noctaliaPalettes['cherry-blossom']),
  breeze: makeDarkPreset(noctaliaPalettes.breeze),
  'catppuccin-latte': makeLightPreset(noctaliaPalettes['catppuccin-latte']),
  'breeze-light': makeLightPreset(noctaliaPalettes['breeze-light']),
  'creamy-forest': makeLightPreset(noctaliaPalettes['creamy-forest']),
  'flexoki-light': makeLightPreset(noctaliaPalettes['flexoki-light']),
  'seabed-light': makeLightPreset(noctaliaPalettes['seabed-light']),
  'alpenglow-light': makeLightPreset(noctaliaPalettes['alpenglow-light']),
  'solarized-light': makeLightPreset(noctaliaPalettes['solarized-light']),
  paper: makeTheme({
    ...light,
    surface: '#F5EDDB',
    surfaceContainer: '#F2E8D2',
    navigationSurface: '#FBF4E6',
    surfaceHigh: '#EBE1CB',
    onSurface: '#30291E',
    onSurfaceVariant: '#5D5141',
    outline: '#8C7A61',
    outlineVariant: '#C3B296',
    primary: '#754936',
    onPrimary: '#FFF8EB',
    primaryContainer: '#E8D4B8',
    onPrimaryContainer: '#503827',
    secondaryContainer: '#DEDCCC',
    onSecondaryContainer: '#454937',
    tertiaryContainer: '#EED8AD',
    onTertiaryContainer: '#563E25',
    chartSurface: '#3D2F28',
    chartInk: '#F5EDDB',
    chartLine: '#E3B788',
    chartGrid: '#9C856E',
    error: '#912F2D',
    scrim: '#352A2099',
    shadow: '#CFC1A5',
    highlight: '#FFF9ED',
  }),
} satisfies Record<Exclude<ThemeChoice, 'system'>, Theme>;
export const ThemeContext = createContext(themes.light);

export function useTheme() {
  return useContext(ThemeContext);
}

export function createThemedStyles<T>(create: (theme: Theme) => T) {
  const cache = new Map<Theme, T>();
  return function useStyles() {
    const theme = useTheme();
    const cached = cache.get(theme);
    if (cached !== undefined) return cached;
    const styles = create(theme);
    cache.set(theme, styles);
    return styles;
  };
}
