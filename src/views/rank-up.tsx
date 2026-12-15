import { useContext, useLayoutEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { exerciseName, type Exercise } from '../exercises';
import { MotionPressable, ReducedMotion, nativeMotion } from '../motion';
import type { BadgeChange } from '../ranking/workout-results';
import { useRecapAudio } from '../recap-audio';
import { RankCrest, rankNight } from './rank-crest';
import { bold, mango, medium, mint, paper } from './rhythm';

export function RankUp({ badge, catalog, onFinish, onSkip, muted }: {
  badge: BadgeChange; catalog: Exercise[]; onFinish: () => void; onSkip: () => void; muted: boolean;
}) {
  const time = useRef(new Animated.Value(0)).current;
  const { play, stop } = useRecapAudio(muted, true);
  const reduced = useContext(ReducedMotion);
  useLayoutEffect(() => {
    if (reduced) return;
    const start = setTimeout(() => {
      play('promotion');
      sequence.start(({ finished }) => { if (finished) onFinish(); });
    }, 170);
    const sequence = Animated.timing(time, { toValue: 2050, duration: 2050, easing: Easing.linear,
      isInteraction: false, useNativeDriver: nativeMotion });
    return () => { clearTimeout(start); sequence.stop(); };
  }, [reduced, play, time, onFinish]);
  const curve = (inputRange: number[], outputRange: number[]) => time.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  return <SafeAreaView style={s.stage}>
    <View style={s.center}>
      <Text style={s.lift}>{exerciseName(badge.exerciseId, catalog)}</Text>
      <Animated.Text style={[s.title, { opacity: curve([0, 240], [0, 1]) }]}>{badge.previous ? 'Rank up!' : 'First placement'}</Animated.Text>
      <View style={s.art}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: curve([0, 480, 530, 1000], [0, 1, 1, 0]),
          transform: [{ scale: curve([0, 480, 530, 1000], [1.65, 0.42, 0.65, 1.6]) }] }]}>
          <Svg width="100%" height="100%" viewBox="0 0 300 176">
            <Circle cx={150} cy={88} r={77} stroke={mint} strokeWidth={4} fill="none" />
            <Circle cx={150} cy={88} r={69} stroke={paper} strokeWidth={1} fill="none" />
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: curve([465, 500, 1110], [0, 1, 0]),
          transform: [{ scale: curve([470, 740, 1110], [0.35, 1.12, 1.45]) }] }]}>
          <Svg width="100%" height="100%" viewBox="0 0 300 176">
            {Array.from({ length: 24 }, (_, i) =>
              <Path key={i} transform={`rotate(${15 * i} 150 88)`} d={i % 2 ? 'M147 17 150 -19 153 17Z' : 'M149 32 150 0 152 32Z'}
                fill={i % 2 ? mango : mint} />)}
          </Svg>
        </Animated.View>
        <Animated.View style={{ opacity: curve([0, 250, 490], [0, 0.56, 1]), transform: [
          { scale: curve([0, 440, 490, 570, 700, 880, 1200, 2050], [0.4, 0.54, 0.45, 1.19, 0.96, 1.04, 1, 1.06]) },
          { rotate: time.interpolate({ inputRange: [0, 460, 590, 840], outputRange: ['-12deg', '-5deg', '3deg', '0deg'], extrapolate: 'clamp' }) },
        ] }}>
          <RankCrest index={badge.index} />
        </Animated.View>
      </View>
      <Animated.View style={[s.copy, { opacity: curve([490, 650], [0, 1]),
        transform: [{ translateY: curve([490, 650, 800], [26, -5, 0]) }] }]}>
        {badge.previous && <Text style={s.lift}>{badge.previous} →</Text>}
        <Text style={s.rank}>{badge.name}</Text>
      </Animated.View>
    </View>
    <MotionPressable accessibilityRole="button" onPress={() => { stop(); onSkip(); }} style={s.skip}>
      <Text style={s.lift}>Skip to recap</Text>
    </MotionPressable>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  stage: { flex: 1, backgroundColor: rankNight, paddingHorizontal: 16, alignItems: 'center' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8, width: '100%' },
  art: { width: '95%', maxWidth: 420, marginVertical: 12 },
  lift: { ...medium, color: mint, fontSize: 18, textAlign: 'center' },
  title: { ...bold, fontSize: 38, color: paper, letterSpacing: -1.2, textAlign: 'center' },
  copy: { alignItems: 'center' },
  rank: { ...bold, fontSize: 40, color: mango, letterSpacing: -1, textAlign: 'center' },
  skip: { minHeight: 56, paddingHorizontal: 24, marginBottom: 12, justifyContent: 'center' },
});
