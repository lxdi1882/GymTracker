import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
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

const glint = 'M0 -13 Q1 -2 11 0 Q2 2 0 13 Q-2 2 -11 0 Q-1 -2 0 -13';
const star = 'M110 61 Q119 45 129 61 L146 91 L180 98 Q198 101 185 116 L162 140 L165 171 Q167 190 149 182 L119 168 L88 182 Q71 189 73 171 L77 139 L53 115 Q40 101 59 98 L93 91Z';

// The bar, gloves, face and shoes are original vector paths sized as one illustration.
export function StarLifter({ victory = false }: { victory?: boolean }) {
  return (
    <Svg viewBox="0 0 240 226" width="100%" height="100%" aria-hidden>
      <Ellipse cx="122" cy="211" rx="78" ry="8" fill={ink} opacity=".14" />
      <G fill={paper}>
        <Path d={glint} transform="translate(28 141) scale(1.2)" />
        <Path d={glint} transform="translate(206 91) scale(.84)" />
        <Path d={glint} transform="translate(61 20) scale(.65)" />
        <Path d={glint} transform="translate(198 169)" />
      </G>
      <G stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <Path d="M91 169 Q94 189 83 198 M144 167 Q145 189 160 196" strokeWidth="10" fill="none" />
        <Path d="M88 186 Q95 188 93 203 L90 211 H49 Q44 192 70 193 L75 183Z M150 185 Q141 190 147 210 H190 Q194 193 167 192 L163 182Z" fill={paper} />
        <Path d="M50 204 H91 M149 204 H189 M74 192 L70 197 M166 192 L170 197" strokeWidth="3" />
        <Path d="M70 112 Q44 89 75 62 M168 110 Q196 80 158 50" strokeWidth="10" fill="none" />
        <G transform="rotate(-9 119 51)">
          <Rect x="10" y="41" width="216" height="11" rx="5" fill={paper} />
          {[23, 182].map(x => (
            <G key={x} transform={`translate(${x} 0)`}>
              <Rect x="0" y="23" width="33" height="49" rx="8" fill={marine} />
              <Rect x={x === 23 ? 12 : -1} y="15" width="21" height="63" rx="8" fill={mint} />
              <Path d={x === 23 ? 'M31 21 V70' : 'M17 20 V70'} stroke={ink} opacity=".24" />
              <Path d={x === 23 ? 'M18 24 V37' : 'M5 24 V37'} stroke={paper} />
            </G>
          ))}
          {[64, 143].map(x => (
            <G key={x} transform={`translate(${x} 0)`}>
              <Rect y="36" width="30" height="25" rx="10" fill={paper} />
              <Path d="M10 37 V44 M19 37 V44" strokeWidth="2.7" />
            </G>
          ))}
        </G>
        <Path d={star} fill="#F79D3F" />
        <Path d={star} fill={mango} transform="translate(-2 -5)" />
        <Path d="M61 102 L78 99 M113 68 L117 61" stroke="#FFF0A2" strokeWidth="5" />
        <Ellipse cx="86" cy="130" rx="10" ry="5" stroke="none" fill={coral} />
        <Ellipse cx="148" cy="130" rx="10" ry="5" stroke="none" fill={coral} />
        {victory ? <Path d="M93 118 Q98 106 103 118 M132 118 Q137 106 142 118" fill="none" /> :
          <Path d="M97 111 V120 M136 111 V120" strokeWidth="8" />}
        <Path d="M106 129 Q117 133 128 129 Q126 147 117 147 Q108 147 106 129Z" fill={ink} />
        <Path d="M111 140 Q117 135 123 140 Q117 150 111 140" fill={coral} stroke="none" />
        <Path d="M14 103 L26 109 M17 91 L30 97 M212 119 L225 109 M213 131 L231 128" strokeWidth="4" />
      </G>
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  title: { ...bold, fontSize: 22, letterSpacing: -0.7, flexShrink: 1 },
});
