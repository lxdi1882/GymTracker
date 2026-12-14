import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { motion, nativeMotion, ReducedMotion } from '../motion';
import { useTheme } from '../theme';

export const ink = '#142F30';
export const paper = '#FFF9E9';
export const coral = '#FF8993';
export const mint = '#88E1BE';
export const mango = '#FFCB58';
export const marine = '#11564F';
export const bold = { fontFamily: 'OutfitBold', fontWeight: 'normal' as const };
export const medium = { fontFamily: 'OutfitMedium', fontWeight: 'normal' as const };
type Symbol = ComponentProps<typeof Icon>['name'];

export function Stamp({ icon, color = mango, size = 38, turn = 0 }: {
  icon: Symbol; color?: string; size?: number; turn?: number;
}) {
  return (
    <View aria-hidden style={{ backgroundColor: color, width: size, height: size, borderRadius: size / 2,
      alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${turn}deg` }] }}>
      <Icon name={icon} size={size * 0.57} color={ink} accessible={false} />
    </View>
  );
}

export function SectionTitle({ children, icon, color }: { children: ReactNode; icon: Symbol; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Stamp icon={icon} color={color} size={33} turn={-8} />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>{children}</Text>
    </View>
  );
}

// Entrance transforms never move layout or delay touch targets.
export function Bounce({ children, delay = 0, active = true, style, tilt = -6, onStart }: {
  children: ReactNode; delay?: number; active?: boolean; style?: StyleProp<ViewStyle>; tilt?: number; onStart?: () => void;
}) {
  const reduced = useContext(ReducedMotion);
  const phase = useRef(new Animated.Value(1)).current;
  const cue = useRef(onStart);
  useLayoutEffect(() => { cue.current = onStart; }, [onStart]);
  useLayoutEffect(() => {
    if (reduced || !active) {
      phase.setValue(1);
      return;
    }
    phase.setValue(0);
    const spring = Animated.spring(phase, {
      ...motion.release, stiffness: 292, damping: 15, toValue: 1, isInteraction: false, useNativeDriver: nativeMotion,
    });
    const timer = setTimeout(() => { cue.current?.(); spring.start(); }, delay);
    return () => { clearTimeout(timer); spring.stop(); };
  }, [active, delay, phase, reduced]);
  return (
    <Animated.View style={[style, {
      opacity: phase.interpolate({ inputRange: [0, 0.5], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [
        { translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
        { rotate: phase.interpolate({ inputRange: [0, 1], outputRange: [`${tilt}deg`, '0deg'] }) },
        { scale: phase.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) },
      ],
    }]}>{children}</Animated.View>
  );
}

export function Wave({ fill, height = 34 }: { fill: string; height?: number }) {
  return (
    <View pointerEvents="none" aria-hidden style={{ position: 'absolute', bottom: -1, left: 0, right: 0, height }}>
      <Svg width="100%" height="100%" viewBox="0 0 390 40" preserveAspectRatio="none">
        <Path d="M0 19 Q70 -9 145 12 T286 21 Q351 3 390 10 V40 H0Z" fill={fill} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  title: { ...bold, fontSize: 22, letterSpacing: -0.7, flexShrink: 1 },
});
