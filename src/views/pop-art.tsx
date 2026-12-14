import { useContext, useLayoutEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { nativeMotion, ReducedMotion } from '../motion';

const ink = '#272039';
const sparkle = 'M0 -10 Q1 -1 9 0 Q1 1 0 10 Q-1 1 -9 0 Q-1 -1 0 -10';

export function WorkoutSticker({ visible }: { visible: boolean }) {
  const reduced = useContext(ReducedMotion);
  const lift = useRef(new Animated.Value(1)).current;
  useLayoutEffect(() => {
    if (!visible || reduced) {
      lift.setValue(1);
      return;
    }
    lift.setValue(0);
    const spring = Animated.spring(lift, {
      toValue: 1, stiffness: 195, damping: 11, mass: 0.88, delay: 65,
      useNativeDriver: nativeMotion, isInteraction: false,
    });
    spring.start();
    return () => spring.stop();
  }, [lift, reduced, visible]);

  return (
    <Animated.View aria-hidden pointerEvents="none" style={{ width: '38%', maxWidth: 152, aspectRatio: 1.28,
      transform: [
        { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
        { rotate: lift.interpolate({ inputRange: [0, 1], outputRange: ['22deg', '0deg'] }) },
      ] }}>
      <Svg viewBox="0 0 146 114" height="100%" width="100%">
        <Circle cx="75" cy="57" r="46" fill="#FFD672" />
        <Path d="M15 76 C-1 46 158 17 132 51 C109 79 24 93 15 76Z" fill="none" stroke="#FFF9E8" strokeWidth="2" />
        <G transform="rotate(-29 73 57)" stroke={ink} strokeWidth="2.5">
          <Rect x="12" y="51" width="122" height="14" rx="5" fill="#FFF9EB" />
          <Path d="M45 61H100" stroke="#AAA0D2" strokeWidth="4" />
          {[23, 106].map((x, i) => (
            <G key={x} transform={`translate(${x} 0)`}>
              <Rect y="31" width="17" height="54" rx="7" fill="#FF8093" />
              <Rect x={i ? -12 : 12} y="24" width="21" height="68" rx="8" fill="#93516A" />
              <Rect x={i ? -12 : 12} y="24" width="16" height="65" rx="7" fill="#FF8394" />
              <Path d={i ? 'M-7 33v11' : 'M17 33v11'} stroke="#FFDBD4" strokeLinecap="round" strokeWidth="4" />
            </G>
          ))}
        </G>
        <Path d={sparkle} transform="translate(30 24)" fill="#FFFCEE" stroke={ink} strokeWidth="1.5" />
        <Path d={sparkle} transform="translate(123 84) scale(1.25)" fill="#B1F6DA" stroke={ink} strokeWidth="1.5" />
        <Path d={sparkle} transform="translate(86 103) scale(.65)" fill="#FFFCEE" />
      </Svg>
    </Animated.View>
  );
}

const pieces = Array.from({ length: 16 }, (_, index) => {
  const angle = (index / 16) * 2 * Math.PI;
  const reach = index % 2 ? 83 : 121;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach,
    color: ['#FF728D', '#FFBA42', '#61DFBF', '#A693FF', '#FFE87E'][index % 5] };
});

export function MedalBurst() {
  const reduced = useContext(ReducedMotion);
  const progress = useRef(new Animated.Value(0)).current;
  useLayoutEffect(() => {
    if (reduced) return;
    const burst = Animated.timing(progress, {
      toValue: 1, delay: 205, duration: 760, easing: Easing.out(Easing.quad),
      useNativeDriver: nativeMotion, isInteraction: false,
    });
    burst.start();
    return () => burst.stop();
  }, [progress, reduced]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" aria-hidden style={styles.origin}>
      {pieces.map(({ x, y, color }, index) => (
        <Animated.View key={index} style={[styles.piece, {
          backgroundColor: color, borderRadius: index % 2 ? 5 : 1,
          opacity: progress.interpolate({ inputRange: [0, 0.15, 0.62, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: Animated.multiply(progress, x) },
            { translateY: progress.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0, y * 0.84, y + 38] }) },
            { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', index % 2 ? '240deg' : '-310deg'] }) },
          ],
        }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  origin: { position: 'absolute', top: '50%', left: '50%' },
  piece: { position: 'absolute', width: 6, height: 10 },
});
