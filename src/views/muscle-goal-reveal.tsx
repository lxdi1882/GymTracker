import { useContext, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Animated, StyleSheet, Text, View, useWindowDimensions, type ScrollView } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ReducedMotion, motion, nativeMotion } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import { muscleName, type MuscleGoalGain } from '../training-plan';
import { useRecapSound } from '../recap-audio';
import { hitPitch } from '../recap-rhythm';
import { SectionTitle, coral } from './rhythm';
import { revealScrollAnchor } from './scroll-view-anchor';

const AnimatedPath = Animated.createAnimatedComponent(Path);
// Material 3 Expressive default and fast spatial springs, converted to damping coefficients.
export const sweepSpring = { stiffness: 380, damping: 31.2, mass: 1 };
const landingSpring = { stiffness: 800, damping: 33.9, mass: 1 };
const ringStagger = 228;
const ringFillDuration = 280;
const recapScrollLeadIn = 320;

function makeRing() {
  const segments = 128;
  const points = Array.from({ length: segments + 1 }, (_, step) => {
    const angle = step * 2 * Math.PI / segments;
    const radius = 27 + 1.15 * Math.sin(angle * 8);
    return { x: 32 + radius * Math.sin(angle), y: 32 - radius * Math.cos(angle) };
  });
  let length = 0;
  for (let index = 1; index < points.length; index++) {
    length += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
  }
  const path = `M${points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' L')}`;
  return { path, length };
}

const ring = makeRing();
const ringDash = [ring.length, ring.length];
const offset = (days: number, target: number) => ring.length * (1 - Math.min(days / target, 1));

export function MuscleGoalRing({ before, count, target, fontScale, achieved, sweep, size: baseSize = 64, children }: {
  before: number;
  count: number;
  target: number;
  fontScale: number;
  achieved: boolean;
  sweep?: Animated.Value;
  size?: number;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const size = baseSize + 24 * Math.max(0, fontScale - 1);
  const digitScale = baseSize / 64 * fontScale;
  const digitSize = { fontSize: 15 * digitScale, lineHeight: 20 * digitScale };

  return (
    <View style={[styles.ring, { width: size, height: size }]} aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 64 64" style={StyleSheet.absoluteFill}>
        <Path d={ring.path} stroke={colors.outlineVariant} strokeWidth={4.5} fill="none" />
        {count > 0 && (
          <AnimatedPath d={ring.path} fill="none" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round"
            stroke={achieved ? colors.onSecondaryContainer : colors.primary}
            strokeOpacity={sweep && before === 0
              ? sweep.interpolate({ inputRange: [0, 0.08], outputRange: [0, 1], extrapolate: 'clamp' })
              : 1}
            strokeDasharray={ringDash}
            strokeDashoffset={sweep
              ? sweep.interpolate({ inputRange: [0, 1], outputRange: [offset(before, target), offset(count, target)], extrapolate: 'clamp' })
              : offset(count, target)} />
        )}
      </Svg>
      <View style={styles.count}>
        {children ?? <Text allowFontScaling={false} style={[styles.digit, digitSize]}>{count}</Text>}
        <Text allowFontScaling={false} style={[styles.digit, digitSize, styles.target]}>{baseSize > 64 ? ' / ' : '/'}{target}</Text>
      </View>
    </View>
  );
}

function GoalRing({ gain, index, active, last, fontScale, card, getScrollView, onAdvance }: {
  gain: MuscleGoalGain;
  index: number;
  active: boolean;
  last: boolean;
  fontScale: number;
  card: RefObject<ComponentRef<typeof View> | null>;
  getScrollView: () => ComponentRef<typeof ScrollView> | null;
  onAdvance: (index: number) => void;
}) {
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const play = useRecapSound();
  const { pop, colors } = useTheme();
  const [landed, setLanded] = useState(false);
  const sweep = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const tile = useRef<ComponentRef<typeof View>>(null);
  const { muscle, before, after, target } = gain;
  const goalMet = before < target && after >= target;
  const size = 64 + 24 * Math.max(0, fontScale - 1);
  const digitHeight = 20 * fontScale;

  useLayoutEffect(() => {
    if (reduced || !active) return;
    let current = true;
    let fill: Animated.CompositeAnimation | undefined;
    let soundTimer: ReturnType<typeof setTimeout> | undefined;
    let advanceTimer: ReturnType<typeof setTimeout> | undefined;
    const land = Animated.spring(pulse, {
      toValue: 1, ...landingSpring, restDisplacementThreshold: 0.005, restSpeedThreshold: 0.04,
      useNativeDriver: nativeMotion, isInteraction: false,
    });
    const startFill = (scrolled: boolean) => {
      const delay = index === 0 ? (scrolled ? recapScrollLeadIn : 220) : scrolled ? 90 : 0;
      soundTimer = setTimeout(() => play('glide', 0.9 + 0.05 * (index % 4)), delay);
      fill = Animated.timing(sweep, {
        toValue: 1, delay, duration: ringFillDuration, easing: motion.enter,
        useNativeDriver: false, isInteraction: false,
      });
      fill.start(({ finished }) => {
        if (!finished) return;
        if (goalMet) play('goal');
        else play('beat', hitPitch(index + 2), 0.67);
        setLanded(true);
        land.start(({ finished: settled }) => {
          if (settled && last) onAdvance(index + 1);
        });
      });
      if (!last) advanceTimer = setTimeout(() => onAdvance(index + 1), delay + ringStagger);
    };
    const scroll = getScrollView();
    const anchor = index === 0 ? card.current : tile.current;
    if (scroll && anchor) {
      revealScrollAnchor(scroll, anchor, {
        animated: true, isCurrent: () => current, onReady: startFill,
      });
    } else startFill(false);
    return () => {
      current = false;
      clearTimeout(soundTimer);
      clearTimeout(advanceTimer);
      fill?.stop();
      land.stop();
    };
  }, [active, card, getScrollView, goalMet, play, index, last, onAdvance, pulse, reduced, sweep]);

  const showGain = landed || reduced;
  const achieved = showGain && after >= target;
  const digitSize = { fontSize: 15 * fontScale, lineHeight: digitHeight };
  const delta = after - before;
  const added = `+${delta} ${delta === 1 ? 'day' : 'days'}`;
  const scale = reduced ? 1 : pulse.interpolate({
    inputRange: [0, 0.48, 1], outputRange: [1, goalMet ? 1.13 : 1.08, 1], extrapolate: 'clamp',
  });

  return (
    <View ref={tile} collapsable={false} style={[styles.tile,
        pop && { backgroundColor: [colors.tertiaryContainer, colors.primaryContainer, colors.secondaryContainer][index % 3] },
        { minWidth: Math.max(size + 12, 80 * fontScale) }]} accessible
      accessibilityLabel={`${muscleName[muscle]}, ${showGain ? after : before} of ${target} days this week.${showGain
        ? ` ${delta} ${delta === 1 ? 'day' : 'days'} added${goalMet ? '. Goal met' : ''}.` : ''}`}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <MuscleGoalRing before={before} count={after} target={target} fontScale={fontScale}
          achieved={achieved} sweep={reduced ? undefined : sweep}>
          {!reduced && (
            <View style={{ height: digitHeight, overflow: 'hidden' }}>
              <Animated.View style={{ transform: [{ translateY: sweep.interpolate({
                inputRange: [0, 0.5, 1], outputRange: [0, 0, -digitHeight], extrapolate: 'clamp',
              }) }] }}>
                <Text allowFontScaling={false} style={[styles.digit, digitSize]}>{before}</Text>
                <Text allowFontScaling={false} style={[styles.digit, digitSize]}>{after}</Text>
              </Animated.View>
            </View>
          )}
        </MuscleGoalRing>
      </Animated.View>
      <Text style={styles.name}>{muscleName[muscle]}</Text>
      <Animated.View style={[styles.pill, goalMet && styles.pillMet, {
        opacity: reduced ? 1 : pulse.interpolate({ inputRange: [0, 0.85], outputRange: [0, 1], extrapolate: 'clamp' }),
      }]}>
        <Text style={[styles.gain, goalMet && styles.gainMet]}>{goalMet ? 'Goal met' : added}</Text>
      </Animated.View>
    </View>
  );
}

export function MuscleGoalReveal({ gains, ready, getScrollView, onComplete }: {
  gains: MuscleGoalGain[];
  ready: boolean;
  getScrollView: () => ComponentRef<typeof ScrollView> | null;
  onComplete: (complete: boolean) => void;
}) {
  const styles = useStyles();
  const { pop } = useTheme();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [index, setIndex] = useState(0);
  const { fontScale } = useWindowDimensions();

  useLayoutEffect(() => {
    if (index === gains.length) onComplete(true);
  }, [gains.length, index, onComplete]);

  return (
    <View ref={card} collapsable={false} style={styles.card}>
      {pop ? <SectionTitle color={coral} icon="bullseye-arrow">Weekly muscle goals</SectionTitle>
        : <Text accessibilityRole="header" style={styles.title}>Weekly muscle goals</Text>}
      <View style={styles.grid}>
        {gains.map((gain, position) => (
          <GoalRing key={gain.muscle} gain={gain} index={position} active={ready && position <= index}
            last={position === gains.length - 1} fontScale={Math.min(2, fontScale)}
            card={card} getScrollView={getScrollView} onAdvance={setIndex} />
        ))}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ pop, colors, display }) => StyleSheet.create({
  card: { padding: pop ? 0 : 12, gap: 12, borderRadius: 28, backgroundColor: pop ? undefined : colors.surfaceHigh },
  title: { paddingHorizontal: 4, color: colors.onSurface, fontSize: 17, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '30%', flexGrow: pop ? 1 : 0, alignItems: 'center', gap: 4, paddingVertical: pop ? 13 : 6, paddingHorizontal: 4, borderRadius: pop ? 29 : 20, backgroundColor: colors.surface },
  ring: { alignItems: 'center', justifyContent: 'center' },
  count: { flexDirection: 'row', alignItems: 'center' },
  digit: { color: colors.onSurface, fontWeight: '900', fontVariant: ['tabular-nums'], includeFontPadding: false, textAlign: 'center' },
  target: { color: colors.onSurfaceVariant, fontWeight: '700' },
  name: { color: colors.onSurface, fontSize: 14, fontWeight: '700', ...display, textAlign: 'center' },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 100, backgroundColor: pop ? colors.surface : colors.primaryContainer },
  pillMet: { backgroundColor: colors.secondaryContainer },
  gain: { color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  gainMet: { color: colors.onSecondaryContainer },
}));
