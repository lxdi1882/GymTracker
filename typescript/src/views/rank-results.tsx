import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseName, type Exercise } from '../exercises';
import { MotionSheet } from '../motion-sheet';
import { MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { formatPoints, gainLabel, recordsLabel, type SessionGrade, type TrainingLevel } from '../ranking';
import { colors, depth } from '../theme';
import type { finishRankedWorkout } from '../workout-storage';
import { formatSessionMinutes, workingVolume } from '../workout';

const gradeNotes: Record<SessionGrade, string> = {
  C: 'Baseline, warm-up, or a lighter session.',
  B: 'You held your usual strength.',
  A: 'You beat last session’s strength.',
  'A+': 'You set a baseline or matched a previous mark.',
  S: 'New all-time record.',
  SS: 'You beat an established strength record by at least 2.5%.',
  'SS+': 'You beat an established strength record by at least 5%.',
};

function LevelProgress({ training, newTrainingDay }: {
  training: TrainingLevel;
  newTrainingDay?: boolean;
}) {
  const { level, days, daysToNext } = training;
  return (
    <View style={styles.level}>
      <View style={styles.metaLine}>
        <Text style={styles.strong}>Training Level {level}</Text>
        {newTrainingDay && <Text style={styles.positive}>+1 training day</Text>}
      </View>
      <View style={styles.track} accessibilityRole="progressbar"
        accessibilityLabel={`Training Level ${level}, ${daysToNext} training ${daysToNext === 1 ? 'day' : 'days'} to next level`}
        accessibilityValue={{ min: 0, max: days + daysToNext, now: days }}>
        {Array.from({ length: days + daysToNext }, (_, index) => (
          <View key={index} style={[styles.trackTick, index < days && styles.trackFilled]} />
        ))}
      </View>
      <Text style={styles.meta}>{daysToNext} training {daysToNext === 1 ? 'day' : 'days'} to Level {level + 1}</Text>
    </View>
  );
}

function ResultMedal({ children, label, bigWin }: {
  children: ReactNode;
  label: string;
  bigWin: boolean;
}) {
  const reduced = useContext(ReducedMotion);
  const value = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useLayoutEffect(() => {
    if (reduced) {
      value.setValue(1);
      return;
    }
    const entrance = Animated.spring(value, {
      toValue: 1,
      ...(bigWin ? { stiffness: 240, damping: 14, mass: 0.9 } : motion.spatial),
      delay: 125,
      useNativeDriver: nativeMotion,
      isInteraction: false,
    });
    entrance.start();
    return () => entrance.stop();
  }, [bigWin, reduced, value]);

  return (
    <Animated.View style={[styles.medal, bigWin && styles.medalWin, {
      opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1], extrapolate: 'clamp' }),
      transform: [
        { scale: value.interpolate({ inputRange: [0, 1], outputRange: [bigWin ? 0.58 : 0.78, 1] }) },
        { rotate: value.interpolate({ inputRange: [0, 1], outputRange: [bigWin ? '-12deg' : '-4deg', '0deg'] }) },
      ],
    }]} accessible accessibilityLabel={label}>
      {children}
    </Animated.View>
  );
}

const volumeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const formatVolume = (value: number) => volumeFormat.format(value);
const volumeDelay = 330;
const volumeDuration = 1550;
const ppDelay = volumeDelay + volumeDuration + 260;
const ppDuration = 1150;
const countEasing = Easing.bezier(0.25, 0.55, 0.4, 1);

function ResultNumber({ from = 0, to, delay, duration, format, unit, label, style }: {
  from?: number;
  to: number;
  delay: number;
  duration: number;
  format: (value: number) => string;
  unit?: string;
  label: string;
  style: StyleProp<TextStyle>;
}) {
  const reduced = useContext(ReducedMotion);
  const animating = !reduced && Number.isFinite(to) && format(from) !== format(to);
  const [value, setValue] = useState(from);
  const count = useRef(new Animated.Value(from)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useLayoutEffect(() => {
    if (!animating) return;
    count.setValue(from);
    const subscription = count.addListener(({ value: next }) => setValue(next));
    const animation = Animated.timing(count, {
      toValue: to, delay, duration, easing: countEasing, useNativeDriver: false, isInteraction: false,
    });
    const land = Animated.sequence([
      Animated.spring(scale, {
        toValue: 1.07, ...motion.press, overshootClamping: true,
        useNativeDriver: nativeMotion, isInteraction: false,
      }),
      Animated.spring(scale, {
        toValue: 1, ...motion.release, useNativeDriver: nativeMotion, isInteraction: false,
      }),
    ]);
    animation.start(({ finished }) => {
      if (!finished) return;
      setValue(to);
      land.start();
    });
    return () => {
      count.removeListener(subscription);
      animation.stop();
      land.stop();
      scale.setValue(1);
    };
  }, [animating, count, delay, duration, from, scale, to]);

  const suffix = unit ? ` ${unit}` : '';
  return (
    <Animated.Text style={[style, { transform: [{ scale }] }]}
      accessibilityLabel={`${label}, ${format(to)}${suffix}`}>
      {format(animating ? value : to)}{suffix}
    </Animated.Text>
  );
}

function CareerGain({ gain }: { gain: number }) {
  const reduced = useContext(ReducedMotion);
  const visible = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useLayoutEffect(() => {
    if (reduced) {
      visible.setValue(1);
      return;
    }
    const reveal = Animated.timing(visible, {
      toValue: 1, delay: ppDelay - 90, duration: 190, easing: motion.enter,
      useNativeDriver: nativeMotion, isInteraction: false,
    });
    reveal.start();
    return () => reveal.stop();
  }, [reduced, visible]);

  return (
    <Animated.View style={[styles.gainPill, { opacity: visible }]}>
      <Text style={styles.gainLabel}>{gainLabel(gain)}</Text>
    </Animated.View>
  );
}

export function SessionResults({ result, catalog, onClose, onHistory }: {
  result: Awaited<ReturnType<typeof finishRankedWorkout>>;
  catalog: Exercise[];
  onClose: () => void;
  onHistory: () => void;
}) {
  const duration = result.workout.durationSeconds;
  const time = duration < 60 ? '<1 min' : formatSessionMinutes(duration * 1000);
  const volume = workingVolume(result.workout.exercises);
  const { before, pp: totalPp, gains, promotions } = result.muscleProgress;
  const ppGain = gains.reduce((total, gain) => total + gain.pp, 0);
  const promoted = new Map(promotions.map(({ exerciseId, rank }) => [exerciseId, rank]));
  const bigWin = result.grade === 'SS' || result.grade === 'SS+';
  const wins = result.lifts.filter((lift) => promoted.has(lift.exerciseId) || recordsLabel(lift) || lift.lastSession === 'better');
  return (
    <MotionSheet expanded onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.resultBody}>
            <View style={styles.sessionHero}>
              <View style={styles.sessionHeading}>
                <View style={styles.sessionHeadingText}>
                  <Text accessibilityRole="header" style={styles.sessionTitle}>Session cleared</Text>
                  <Text style={styles.sessionCaption}>{gradeNotes[result.grade]}</Text>
                </View>
                <ResultMedal bigWin={bigWin} label={`Session grade ${result.grade.replaceAll('+', ' plus')}`}>
                  <Text style={[styles.grade, bigWin && styles.gradeWin]}>{result.grade}</Text>
                </ResultMedal>
              </View>
              <View style={styles.volumeRow}>
                <View style={styles.resultText}>
                  <Text style={styles.volumeLabel}>Volume lifted</Text>
                  <ResultNumber to={volume} delay={volumeDelay} duration={volumeDuration} format={formatVolume}
                    label="Volume lifted" unit="kg" style={styles.volumeValue} />
                </View>
                <View style={styles.volumeIcon}>
                  <MaterialCommunityIcons name="dumbbell" size={24} color={colors.chartInk} accessible={false} />
                </View>
              </View>
            </View>
            <View style={[styles.ppRow, ppGain > 0 && styles.ppRowGain]}>
              <View style={[styles.ppIcon, ppGain > 0 && styles.ppIconGain]}>
                <MaterialCommunityIcons name="trophy-outline" size={23} accessible={false}
                  color={ppGain > 0 ? colors.onSecondaryContainer : colors.primary} />
              </View>
              <View style={styles.resultText}>
                <Text style={styles.ppLabel}>Career PP</Text>
                <ResultNumber from={before} to={totalPp} delay={ppDelay} duration={ppDuration}
                  format={formatPoints} label="Total Career PP" style={styles.ppValue} />
              </View>
              {ppGain > 0 && <CareerGain gain={ppGain} />}
            </View>
            {gains.length > 0 && (
              <Reveal change={totalPp} distance={6} style={styles.winList}>
                {gains.map(({ name, pp }) => (
                  <View key={name} style={styles.winRow}>
                    <Text style={styles.strong}>{name}</Text>
                    <Text style={styles.positive}>{gainLabel(pp)}</Text>
                  </View>
                ))}
              </Reveal>
            )}
            <View style={[styles.statGrid, styles.sessionStats]}>
              <Stat label="Duration" value={time} />
              <Stat label={result.lifts.length === 1 ? 'Lift' : 'Lifts'} value={String(result.lifts.length)} />
              <Stat label={result.workingSets === 1 ? 'Working set' : 'Working sets'} value={String(result.workingSets)} />
            </View>
            {wins.length > 0 && (
              <View style={styles.winList}>
                <Text accessibilityRole="header" style={styles.strong}>Lift highlights</Text>
                {wins.map((lift) => {
                  const record = recordsLabel(lift);
                  const rank = promoted.get(lift.exerciseId);
                  const label = record ?? (lift.lastSession === 'better' ? 'Beat last session' : null);
                  return (
                    <View key={lift.exerciseId} style={styles.winRow}>
                      <View style={styles.liftName}>
                        <Text style={styles.strong}>{exerciseName(lift.exerciseId, catalog)}</Text>
                        {label && <Text style={styles.meta}>{label}</Text>}
                        {lift.strengthPR && lift.bestSet && (
                          <Text style={styles.meta}>{lift.bestSet.weightKg} kg × {lift.bestSet.reps} · score {formatPoints(lift.score ?? 0)}</Text>
                        )}
                        {lift.weightPR && (!lift.strengthPR || lift.weightPR !== lift.bestSet) && (
                          <Text style={styles.meta}>{lift.weightPR.weightKg} kg × {lift.weightPR.reps} · heaviest set</Text>
                        )}
                      </View>
                      {rank && <Text style={styles.positive}>Reached {rank}</Text>}
                    </View>
                  );
                })}
              </View>
            )}
            <View style={styles.levelCard}>
              <LevelProgress training={result.training} newTrainingDay={result.newTrainingDay} />
            </View>
          </ScrollView>
          <View style={styles.footer}>
            <MotionPressable accessibilityRole="button" onPress={() => dismiss(onHistory)} style={[styles.footerButton, styles.secondaryButton]}>
              <Text style={styles.secondaryLabel}>View workout</Text>
            </MotionPressable>
            <MotionPressable accessibilityRole="button" onPress={() => dismiss()} style={[styles.footerButton, styles.primaryButton]}>
              <Text style={styles.primaryLabel}>Done</Text>
            </MotionPressable>
          </View>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      {label && <Text style={styles.meta}>{label}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, paddingTop: 14, paddingHorizontal: 16 },
  resultBody: { gap: 12, paddingBottom: 10 },
  sessionHero: { borderRadius: 32, backgroundColor: colors.chartSurface, padding: 17, gap: 16, boxShadow: depth.compact },
  sessionHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  sessionHeadingText: { flexGrow: 1, flexBasis: '54%', gap: 5 },
  sessionTitle: { color: colors.chartInk, fontSize: 29, fontWeight: '900' },
  sessionCaption: { color: colors.chartInk, fontSize: 14 },
  volumeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.chartGrid, paddingTop: 13 },
  resultText: { flex: 1, gap: 3 },
  volumeLabel: { color: colors.chartLine, fontSize: 13, fontWeight: '700' },
  volumeValue: { color: colors.chartInk, fontSize: 33, fontWeight: '900', fontVariant: ['tabular-nums'], transformOrigin: 'left center' },
  volumeIcon: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.chartGrid, alignItems: 'center', justifyContent: 'center' },
  ppRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 28, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  ppRowGain: { backgroundColor: colors.secondaryContainer, boxShadow: depth.compact },
  ppIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  ppIconGain: { backgroundColor: colors.surface },
  ppLabel: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '700' },
  ppValue: { color: colors.onSurface, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'], transformOrigin: 'left center' },
  gainPill: { maxWidth: '100%', borderRadius: 100, paddingHorizontal: 11, paddingVertical: 7, backgroundColor: colors.onSecondaryContainer },
  gainLabel: { color: colors.secondaryContainer, fontSize: 14, fontWeight: '800' },
  winList: { paddingHorizontal: 6, paddingVertical: 3, gap: 10 },
  medal: { minWidth: 86, minHeight: 86, borderRadius: 100, borderWidth: 2, borderColor: colors.chartLine, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  medalWin: { backgroundColor: colors.tertiaryContainer },
  grade: { color: colors.onPrimaryContainer, fontSize: 50, fontWeight: '900', textAlign: 'center' },
  gradeWin: { color: colors.onTertiaryContainer },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sessionStats: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineVariant, paddingBottom: 5 },
  stat: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 3, padding: 10 },
  statValue: { color: colors.onSurface, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  levelCard: { backgroundColor: colors.surfaceHigh, borderRadius: 16, padding: 13, gap: 5, boxShadow: depth.recessed },
  level: { gap: 5 },
  track: { flexDirection: 'row', gap: 3, minWidth: 64 },
  trackTick: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.outlineVariant },
  trackFilled: { backgroundColor: colors.primary },
  metaLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  meta: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  strong: { color: colors.onSurface, fontSize: 14, fontWeight: '700' },
  positive: { color: colors.onSecondaryContainer, fontSize: 14, fontWeight: '800' },
  liftName: { flexShrink: 1 },
  winRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 },
  footerButton: { flexGrow: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 26, paddingVertical: 9, paddingHorizontal: 12 },
  primaryButton: { backgroundColor: colors.primary },
  primaryLabel: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  secondaryButton: { backgroundColor: colors.primaryContainer },
  secondaryLabel: { color: colors.onPrimaryContainer, fontSize: 16, fontWeight: '800' },
});
