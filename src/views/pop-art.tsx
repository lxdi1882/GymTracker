import { useContext, useLayoutEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { nativeMotion, ReducedMotion } from '../motion';

const pieces = Array.from({ length: 16 }, (_, index) => {
  const angle = (index / 16) * 2 * Math.PI;
  const reach = index % 2 ? 83 : 121;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach,
    color: ['#FF728D', '#FFBA42', '#61DFBF', '#F9FFF5', '#FFE87E'][index % 5] };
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
