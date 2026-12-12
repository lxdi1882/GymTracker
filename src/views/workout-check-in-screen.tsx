import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useRef, useState } from 'react';
import { Animated, I18nManager, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { dateForDay } from '../history';
import { motion, MotionPressable, nativeMotion, ReducedMotion, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { createThemedStyles, useTheme } from '../theme';
import { checkInMinimum, type CheckInMetric } from '../workout-check-in';
import type { WorkoutCheckInSummary } from '../workout';
import { useWorkoutCheckInTrends } from '../view-models/use-workout-check-in-trends';
import { CheckInEmblem } from './check-in-motion';
import { CheckInMetricSwitch } from './check-in-metric-switch';
import { MonthlyCheckInChart } from './monthly-check-in-chart';

const workoutDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const ratings = {
  sleep: { name: 'Sleep', low: 'Poor sleep', high: 'Good sleep', icon: 'weather-night' },
  energy: { name: 'Energy', low: 'Low energy', high: 'High energy', icon: 'lightning-bolt' },
} as const;
const groups = ['low', 'high'] as const;
type Group = typeof groups[number];
type WorkoutDetailsData = {
  title: string;
  sessions: { workout: WorkoutCheckInSummary; score?: number }[];
  showScores?: boolean;
};

export function WorkoutCheckInScreen({ revision, visible, onWorkout }: {
  revision: number;
  visible: boolean;
  onWorkout: (workout: WorkoutCheckInSummary) => void;
}) {
  const { trends, failed, retry } = useWorkoutCheckInTrends(revision);
  const [metric, setMetric] = useState<CheckInMetric>('sleepRating');
  const [selected, setSelected] = useState<Group>();
  const [details, setDetails] = useState<WorkoutDetailsData>();
  const { colors } = useTheme();
  const styles = useStyles();
  const chart = metric === 'sleepRating' ? 'sleep' : 'energy';
  const labels = ratings[chart];
  const data = trends?.[chart];
  const changeMetric = (next: CheckInMetric) => {
    if (metric !== next) {
      setMetric(next);
      setSelected(undefined);
    }
  };
  const percent = data?.percent ?? null;
  const ready = percent !== null;
  const values = ready && data ? data.averages : { low: data?.low.length ?? 0, high: data?.high.length ?? 0 };
  const reference = ready ? 100 : checkInMinimum;
  const max = ready ? Math.max(125, Math.ceil(Math.max(values.low, values.high) / 20) * 20 + 5)
    : Math.max(reference, values.low, values.high) + 1;
  const selectedCount = data && selected ? data[selected].length : 0;

  return (
    <View style={styles.screen}>
      <CheckInMetricSwitch metric={metric} onChange={changeMetric} label="Comparison metric" />
      {failed ? (
        <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.body}>Couldn’t load your workout comparisons.</Text>
          <MotionPressable accessibilityRole="button" onPress={retry} pressCorners={[24, 16]} style={styles.action}>
            <Text style={styles.actionText}>Try again</Text>
          </MotionPressable>
        </View>
      ) : data ? (
        <>
          <View style={styles.hero}>
            <View style={styles.heroTop}>
              <Text style={styles.period}>LAST 90 DAYS</Text>
              <CheckInEmblem icon={labels.icon} active={visible} idle accent />
            </View>
            <Reveal change={`${metric}-${percent}`} distance={14} springFade>
              {percent === null ? (
                <>
                  <Text accessibilityRole="header" style={styles.heroValue}>Still building your trend</Text>
                  <Text style={styles.heroBody}>Log five comparable workouts in each group to see how your lifts compare.</Text>
                </>
              ) : Math.abs(percent) < 3 ? (
                <>
                  <Text accessibilityRole="header" style={styles.heroValue}>Similar performance</Text>
                  <Text style={styles.heroBody}>Your average estimated strength was close across both rating groups.</Text>
                </>
              ) : (
                <>
                  <Text accessibilityRole="header" style={styles.heroNumber}>{number.format(Math.abs(percent))}%</Text>
                  <Text style={styles.heroBody}>
                    {percent < 0 ? 'Lower' : 'Higher'} estimated strength after {chart === 'sleep' ? 'poor sleep' : 'starting with low energy'}
                  </Text>
                </>
              )}
            </Reveal>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.section}>{ready ? 'Average estimated strength' : 'Comparable workouts'}</Text>
            <Text style={styles.body}>{ready ? 'Compared with your recent best for each lift' : 'Tap a bar to see what counts toward your comparison.'}</Text>
            <View style={styles.chart}>
              <View pointerEvents="none" aria-hidden style={[styles.averageLine, { top: `${100 - 100 * reference / max}%` }]} />
              <View pointerEvents="none" aria-hidden style={[styles.gridLine, { top: '50%' }]} />
              {groups.map((group) => {
                const value = values[group];
                const count = data[group].length;
                return (
                  <ChartBar key={group} value={value} max={max} percent={ready} label={labels[group]}
                    count={count} group={group} selected={selected === group}
                    onSelect={() => setSelected((current) => current === group ? undefined : group)} />
                );
              })}
            </View>
            <View style={styles.captionRow} aria-hidden>
              {groups.map((group) => (
                <View key={group} style={styles.caption}>
                  <Text style={[styles.strong, styles.center]}>{labels[group]}</Text>
                  <Text style={[styles.body, styles.center]}>{data[group].length} {data[group].length === 1 ? 'workout' : 'workouts'}</Text>
                </View>
              ))}
            </View>
            {selected ? (
              <Reveal change={`${metric}-${selected}`} springFade>
                {selectedCount ? (
                  <MotionPressable accessibilityRole="button" accessibilityLabel={`View ${labels[selected].toLowerCase()} workouts`}
                    onPress={() => setDetails({ title: `${labels[selected]} workouts`, sessions: data[selected], showScores: true })} pressCorners={[24, 16]} style={styles.action}>
                    <Text style={styles.actionText}>View {labels[selected].toLowerCase()} workouts</Text>
                    <MaterialCommunityIcons aria-hidden name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={20} color={colors.onPrimary} />
                  </MotionPressable>
                ) : <Text style={styles.body}>No comparable workouts in this group yet.</Text>}
              </Reveal>
            ) : ready && <Text style={styles.body}>Tap a bar to see the workouts behind it.</Text>}
            <View style={styles.reference}>
              <View style={styles.legendLine} />
              <Text style={styles.body}>{ready ? '100% = recent best' : `${checkInMinimum} workouts needed per group`}</Text>
            </View>
          </View>
        </>
      ) : <Text accessibilityLiveRegion="polite" style={styles.body}>Loading workout comparisons…</Text>}
      <MonthlyCheckInChart revision={revision} metric={metric} onMetric={changeMetric}
        onWorkouts={(title, workouts) => setDetails({ title, sessions: workouts.map((workout) => ({ workout })) })} />
      {visible && details && (
        <WorkoutDetails {...details} onClose={() => setDetails(undefined)} onWorkout={onWorkout} />
      )}
    </View>
  );
}

function ChartBar({ value, max, percent, label, count, group, selected, onSelect }: {
  value: number;
  max: number;
  percent: boolean;
  label: string;
  count: number;
  group: Group;
  selected: boolean;
  onSelect: () => void;
}) {
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const target = value / max;
  const fraction = useRef(new Animated.Value(reduced ? target : 0)).current;
  useEffect(() => {
    if (reduced) { fraction.setValue(target); return; }
    const animation = Animated.spring(fraction, {
      ...motion.spatial, toValue: target, useNativeDriver: nativeMotion, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [fraction, reduced, target]);

  return (
    <MotionPressable accessibilityRole="button" accessibilityState={{ selected }}
      accessibilityLabel={`${label}, ${count} ${count === 1 ? 'workout' : 'workouts'}${percent ? `, ${number.format(value)} percent of recent best` : ''}`}
      onPress={onSelect} pressCorners={[20, 14]} style={[styles.column, selected && styles.selectedColumn]}>
      <Animated.View aria-hidden style={[styles.bar, group === 'low' ? styles.lowBar : styles.highBar, {
        transform: [{ scaleY: fraction.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolateLeft: 'clamp' }) }],
      }]} />
      <View pointerEvents="none" aria-hidden style={[styles.barValue, selected && styles.selectedColumn, { bottom: `${target * 100}%` }]}>
        <Text style={styles.strong}>{number.format(value)}{percent ? '%' : ''}</Text>
      </View>
    </MotionPressable>
  );
}

function WorkoutDetails({ title, sessions, showScores, onWorkout, onClose }: WorkoutDetailsData & {
  onWorkout: (workout: WorkoutCheckInSummary) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <MotionSheet onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={styles.selectionCopy}>
              <Text accessibilityRole="header" style={styles.section}>{title}</Text>
              <Text style={styles.body}>{sessions.length} {sessions.length === 1 ? 'workout' : 'workouts'}{showScores ? ' · % of recent best' : ''}</Text>
            </View>
            <MotionPressable accessibilityRole="button" accessibilityLabel="Close workout details"
              onPress={() => dismiss()} pressCorners={[24, 16]} style={styles.close}>
              <MaterialCommunityIcons aria-hidden name="close" size={23} color={colors.onSurface} />
            </MotionPressable>
          </View>
          <ScrollView contentContainerStyle={styles.workouts}>
            {sessions.map(({ workout, score }) => (
              <MotionPressable key={workout.id} accessibilityRole="button" onPress={() => dismiss(() => { onClose(); onWorkout(workout); })}
                pressCorners={[16, 12]} style={styles.workout}>
                <View style={styles.selectionCopy}>
                  <Text style={styles.strong}>{workout.routineName || 'Workout'}</Text>
                  <Text style={styles.body}>{workoutDate.format(workout.localTrainingDay ? dateForDay(workout.localTrainingDay) : new Date(workout.completedAt))}{workout.lightDay ? ' · Light Day' : ''}</Text>
                </View>
                {score !== undefined && <Text style={styles.strong}>{number.format(score * 100)}%</Text>}
                <MaterialCommunityIcons aria-hidden name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={20} color={colors.onSurfaceVariant} />
              </MotionPressable>
            ))}
          </ScrollView>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  screen: { gap: 12 },
  hero: { backgroundColor: colors.primaryContainer, borderRadius: 28, padding: 17, gap: 2 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  period: { color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
  heroNumber: { color: colors.onPrimaryContainer, fontSize: 55, fontWeight: '900', fontVariant: ['tabular-nums'] },
  heroValue: { color: colors.onPrimaryContainer, fontSize: 26, fontWeight: '900' },
  heroBody: { color: colors.onPrimaryContainer, fontSize: 16, fontWeight: '700' },
  card: { backgroundColor: colors.surfaceContainer, borderRadius: 28, padding: 14, gap: 7 },
  section: { color: colors.onSurface, fontWeight: '900', fontSize: 19 },
  strong: { color: colors.onSurface, fontWeight: '800', fontSize: 14 },
  body: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  chart: { height: 150, flexDirection: 'row', gap: 10, marginTop: 14, borderBottomColor: colors.outlineVariant, borderBottomWidth: 1 },
  averageLine: { position: 'absolute', start: 0, end: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.onSurfaceVariant },
  gridLine: { position: 'absolute', start: 0, end: 0, height: 1, backgroundColor: colors.outlineVariant },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  selectedColumn: { backgroundColor: colors.surfaceHigh },
  bar: { position: 'absolute', bottom: 0, height: '100%', width: '58%', borderTopStartRadius: 18, borderTopEndRadius: 18, transformOrigin: 'center bottom' },
  lowBar: { backgroundColor: colors.secondaryContainer },
  highBar: { backgroundColor: colors.primary },
  barValue: { backgroundColor: colors.surfaceContainer, borderRadius: 8, paddingHorizontal: 4, paddingBottom: 4, alignItems: 'center' },
  captionRow: { flexDirection: 'row', gap: 10 },
  caption: { flex: 1, alignItems: 'center' },
  center: { textAlign: 'center' },
  reference: { flexDirection: 'row', gap: 6, alignItems: 'center', marginVertical: 3 },
  legendLine: { width: 18, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.onSurfaceVariant },
  selectionCopy: { flex: 1, gap: 2 },
  action: { flexDirection: 'row', gap: 4, minHeight: 48, paddingHorizontal: 14, alignSelf: 'flex-start', borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center' },
  actionText: { color: colors.onPrimary, fontWeight: '800' },
  sheet: { flex: 1, padding: 14, gap: 8 },
  sheetHeader: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  close: { backgroundColor: colors.surfaceHigh, width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  workouts: { gap: 4 },
  workout: { borderRadius: 16, backgroundColor: colors.surfaceHigh, minHeight: 54, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 8 },
}));
