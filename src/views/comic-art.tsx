import type { ReactNode } from 'react';
import { I18nManager, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';

import { useTheme } from '../theme';

// Dots shrink away from the center, like a circular halftone printed in two inks.
const halftone = Array.from({ length: 19 }, (_, row) => {
  const cy = 7 + row * 6;
  return Array.from({ length: 19 }, (_, column) => {
    const cx = 7 + column * 6 + (row % 2 ? 3 : 0);
    const strength = Math.max(0, 1 - Math.hypot(cx - 64, cy - 64) / 59);
    const radius = Number((0.45 + strength * 2.4).toFixed(2));
    return strength ? `M${cx - radius},${cy}a${radius},${radius} 0 1 0 ${radius * 2},0a${radius},${radius} 0 1 0 -${radius * 2},0z` : '';
  }).join('');
}).join('');

const burstPoints = '12,35 47,39 38,14 76,25 91,5 117,26 149,8 153,30 192,21 181,42 210,47 183,61 196,84 158,76 147,97 120,79 94,98 80,80 43,95 51,72 12,76 32,57 5,48';
const speedLines = 'M3 16 29 31 0 21Z M19 7 35 29 15 10Z M216 90 195 76 218 85Z M204 101 191 81 208 98Z';

export function ComicSpread() {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, I18nManager.isRTL && styles.mirrored]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Path d="M0 0H51.5L46.5 100H0Z M53.5 0H100V100H48.5Z" fill={colors.onSurface} />
        <Path d="M0 0H50.9L45.9 100H0Z" fill={colors.surfaceContainer} />
        <Path d="M54.1 0H100V100H49.1Z" fill={colors.surfaceHigh} />
      </Svg>
    </View>
  );
}

export function ComicPanelGutter() {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={28} viewBox="0 0 100 28" preserveAspectRatio="none">
        <Path d="M0 0H100V28H0Z" fill={colors.surface} />
        <Path d="M0 0H100V2L0 18Z" fill={colors.surfaceContainer} />
        <Path d="M0 18L100 2V4L0 20Z" fill={colors.onSurface} />
        <Path d="M0 25L100 9V11L0 27Z" fill={colors.onSurface} />
        <Path d="M0 27L100 11V28H0Z" fill={colors.surfaceHigh} />
      </Svg>
    </View>
  );
}

export function ComicHalftone({ style, color }: { style: StyleProp<ViewStyle>; color: string }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={style}>
      <Svg width="100%" height="100%" viewBox="0 0 128 128">
        <Path d={halftone} fill={colors.error} translateX={2} translateY={2} />
        <Path d={halftone} fill={color} />
      </Svg>
    </View>
  );
}

export function ComicBurst({ children, style }: { children: ReactNode; style: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.burst, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 220 106" style={StyleSheet.absoluteFill}>
        <Path d={speedLines} fill={colors.onSurface} />
        <Polygon points={burstPoints} translateX={5} translateY={5} fill={colors.error}
          stroke={colors.onSurface} strokeWidth={3} strokeLinejoin="round" />
        <Polygon points={burstPoints} fill={colors.tertiaryContainer}
          stroke={colors.onSurface} strokeWidth={3} strokeLinejoin="round" />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  burst: { alignItems: 'center', justifyContent: 'center' },
  mirrored: { transform: [{ scaleX: -1 }] },
});
