import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useId, useRef, useState } from 'react';
import { Animated, I18nManager, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { dateForDay } from '../history';
import { motion, MotionPressable, ReducedMotion, Reveal } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { createThemedStyles, useTheme } from '../theme';
import { checkInMinimum, type CheckInMetric, type CheckInTrendPoint, type workoutCheckInTrends } from '../workout-check-in';
import type { WorkoutCheckInSummary } from '../workout';
import { useWorkoutCheckInTrends } from '../view-models/use-workout-check-in-trends';
import { CheckInEmblem } from './check-in-motion';
import { MonthlyCheckInChart } from './monthly-check-in-chart';

const workoutDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const number = new Intl.NumberFormat();
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const plotWidth = 320;
const plotHeight = 84;
const plotInset = 7;
const plotRight = plotWidth - 27;
const comparisons = [
  { key: 'sleep', low: 'Poor sleep', high: 'good sleep', icon: 'weather-night' },
  { key: 'energy', low: 'Low energy', high: 'high energy', icon: 'lightning-bolt' },
] as const;
type Comparison = (typeof comparisons)[number];
type ComparisonResult = ReturnType<typeof workoutCheckInTrends>[Comparison['key']];
type WorkoutDetailsData = { title: string; workouts: WorkoutCheckInSummary[] };

export function WorkoutCheckInScreen({ revision, visible, onWorkout }: {
  revision: number;
  visible: boolean;
  onWorkout: (workout: WorkoutCheckInSummary) => void;
}) {
  const { trends, failed, retry } = useWorkoutCheckInTrends(revision);
  const [metric, setMetric] = useState<CheckInMetric>('sleepRating');
  const [details, setDetails] = useState<WorkoutDetailsData>();
  const styles = useStyles();
  const largest = Math.max(0, ...(trends?.history.flatMap(({ sleep, energy }) => [Math.abs(sleep ?? 0), Math.abs(energy ?? 0)]) ?? []));
  const limit = Math.max(15, Math.ceil(largest / 5) * 5);

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <View style={styles.heading}>
          <View style={styles.headingCopy}>
            <Text accessibilityRole="header" style={styles.title}>How did I lift on rough days?</Text>
            <Text style={styles.body}>Estimated lifting strength · Last 90 days</Text>
          </View>
          <CheckInEmblem icon="weather-night-partly-cloudy" active={visible} idle accent />
        </View>
        {failed ? (
          <>
            <Text accessibilityRole="alert" style={styles.body}>Couldn’t load your lifting comparison.</Text>
            <MotionPressable accessibilityRole="button" onPress={retry} pressCorners={[24, 16]} style={styles.retry}>
              <Text style={styles.strong}>Try again</Text>
            </MotionPressable>
          </>
        ) : trends ? (
          <Reveal change="performance-comparison" distance={8} springFade style={styles.graph}>
            {comparisons.map((comparison) => (
              <ComparisonCard key={comparison.key} comparison={comparison} result={trends[comparison.key]}
                history={trends.history} limit={limit} />
            ))}
          </Reveal>
        ) : <Text accessibilityLiveRegion="polite" style={styles.body}>Loading your lifting comparison…</Text>}
      </View>
      <MonthlyCheckInChart revision={revision} metric={metric} onMetric={setMetric}
        onWorkouts={(title, workouts) => setDetails({ title, workouts })} />
      {visible && details && (
        <WorkoutDetails {...details} onClose={() => setDetails(undefined)} onWorkout={onWorkout} />
      )}
    </View>
  );
}

function ComparisonCard({ comparison, result, history, limit }: {
  comparison: Comparison;
  result: ComparisonResult;
  history: CheckInTrendPoint[];
  limit: number;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { percent } = result;
  const tint = comparison.key === 'sleep' ? colors.primary : colors.onSecondaryContainer;
  const resultLabel = percent === null ? 'More workouts needed'
    : percent === 0 ? 'No difference'
      : `${number.format(Math.abs(percent))}% ${percent < 0 ? 'lower' : 'higher'}`;
  const samples = `${result.low.length} ${comparison.low.toLowerCase()} · ${result.high.length} ${comparison.high}`;
  return (
    <View style={styles.result}>
      <View style={styles.metric}>
        <MaterialCommunityIcons aria-hidden name={comparison.icon} color={tint} size={19} />
        <Text style={styles.metricName}>{comparison.low}</Text>
      </View>
      <Text style={[styles.resultValue, percent === null && styles.waiting]}>{resultLabel}</Text>
      <Text style={styles.comparison}>Compared with {comparison.high}</Text>
      <Text style={styles.body}>{samples}{percent === null ? ` · need ${checkInMinimum} each` : ' workouts'}</Text>
      {percent !== null && <TrendLine history={history} comparison={comparison} limit={limit} tint={tint} />}
    </View>
  );
}

function TrendLine({ history, comparison, limit, tint }: {
  history: CheckInTrendPoint[];
  comparison: Comparison;
  limit: number;
  tint: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduced = useContext(ReducedMotion);
  const gradient = `trend-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  const [width, setWidth] = useState(0);
  const sweep = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const midpoint = plotHeight / 2;
  const points = history.map((sample, index) => {
    const value = sample[comparison.key];
    if (value === null) return null;
    return {
      x: plotInset + index / (history.length - 1) * (plotRight - plotInset),
      y: midpoint - value / limit * (midpoint - plotInset),
    };
  });
  const segments: NonNullable<typeof points[number]>[][] = [];
  let segment: NonNullable<typeof points[number]>[] = [];
  for (const point of points) {
    if (point) segment.push(point);
    else {
      if (segment.length > 1) segments.push(segment);
      segment = [];
    }
  }
  if (segment.length > 1) segments.push(segment);

  useEffect(() => {
    if (reduced) { sweep.setValue(1); return; }
    if (width <= 0) return;
    const animation = Animated.spring(sweep, {
      ...motion.spatial, toValue: 1, overshootClamping: true, isInteraction: false, useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [reduced, sweep, width]);

  if (!segments.length) return null;

  const first = history[0];
  const last = history[history.length - 1];
  const endpoint = points[points.length - 1];
  return (
    <View style={styles.trend} accessible accessibilityLabel={`${comparison.low} rolling 90-day comparison, ${shortDate.format(first.through)} to ${shortDate.format(last.through)}. 0 percent means no difference.`}>
      <View style={styles.plot} aria-hidden onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
        <Svg width="100%" height={plotHeight} viewBox={`0 0 ${plotWidth} ${plotHeight}`} preserveAspectRatio="none">
          <Line x1={plotInset} x2={plotRight} y1={midpoint} y2={midpoint}
            stroke={colors.outline} strokeWidth={1} strokeDasharray="3 4" />
          <SvgText x={plotWidth - 2} y={midpoint + 3.5} textAnchor="end"
            fill={colors.onSurfaceVariant} fontSize={11}>0%</SvgText>
        </Svg>
        {width > 0 && (
          <Animated.View pointerEvents="none" style={[styles.plotReveal, {
            width: sweep.interpolate({ inputRange: [0, 1], outputRange: [0, width], extrapolate: 'clamp' }),
          }]}>
            <Svg width={width} height={plotHeight} viewBox={`0 0 ${plotWidth} ${plotHeight}`} preserveAspectRatio="none">
              <Defs>
                <LinearGradient id={gradient} x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor={tint} stopOpacity={0.24} />
                  <Stop offset="100%" stopColor={tint} stopOpacity={0.07} />
                </LinearGradient>
              </Defs>
              {segments.map((line) => {
                const { x: startX, y: startY } = line[0];
                const endX = line[line.length - 1].x;
                const path = `M ${startX} ${startY} ${line.slice(1).map(({ x, y }) => `L ${x} ${y}`).join(' ')}`;
                return (
                  <G key={startX}>
                    <Path d={`${path} L ${endX} ${midpoint} L ${startX} ${midpoint} Z`} fill={`url(#${gradient})`} />
                    <Path d={path} fill="none" stroke={tint} strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" />
                  </G>
                );
              })}
              {endpoint && <Circle cx={endpoint.x} cy={endpoint.y} r={4} fill={tint} />}
            </Svg>
          </Animated.View>
        )}
      </View>
      <View style={styles.trendLabels} aria-hidden>
        <Text style={styles.trendCaption}>{shortDate.format(first.through)}</Text>
        <Text style={styles.trendCaption}>{shortDate.format(last.through)}</Text>
      </View>
    </View>
  );
}

function WorkoutDetails({ title, workouts, onWorkout, onClose }: WorkoutDetailsData & {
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
              <Text style={styles.body}>{workouts.length} {workouts.length === 1 ? 'workout' : 'workouts'}</Text>
            </View>
            <MotionPressable accessibilityRole="button" accessibilityLabel="Close workout details"
              onPress={() => dismiss()} pressCorners={[24, 16]} style={styles.close}>
              <MaterialCommunityIcons aria-hidden name="close" size={23} color={colors.onSurface} />
            </MotionPressable>
          </View>
          <ScrollView contentContainerStyle={styles.workouts}>
            {workouts.map((workout) => (
              <MotionPressable key={workout.id} accessibilityRole="button" onPress={() => dismiss(() => { onClose(); onWorkout(workout); })}
                pressCorners={[16, 12]} style={styles.workout}>
                <View style={styles.selectionCopy}>
                  <Text style={styles.strong}>{workout.routineName || 'Workout'}</Text>
                  <Text style={styles.body}>{workoutDate.format(workout.localTrainingDay ? dateForDay(workout.localTrainingDay) : new Date(workout.completedAt))}{workout.lightDay ? ' · Light Day' : ''}</Text>
                </View>
                <MaterialCommunityIcons aria-hidden name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={20} color={colors.onSurfaceVariant} />
              </MotionPressable>
            ))}
          </ScrollView>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ display, colors }) => StyleSheet.create({
  screen: { gap: 12 },
  card: { backgroundColor: colors.surfaceContainer, borderRadius: 28, padding: 15, gap: 14 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  headingCopy: { flex: 1, gap: 4 },
  title: { color: colors.onSurface, fontSize: 21, fontWeight: '900', ...display },
  section: { color: colors.onSurface, fontSize: 19, fontWeight: '900' },
  strong: { color: colors.onSurface, fontSize: 14, fontWeight: '800' },
  body: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  retry: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center', borderRadius: 24, paddingHorizontal: 14, backgroundColor: colors.surfaceHigh },
  graph: { gap: 8 },
  result: { backgroundColor: colors.surfaceHigh, borderRadius: 22, padding: 12, gap: 3 },
  trend: { gap: 2, marginTop: 8 },
  trendLabels: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 5 },
  trendCaption: { color: colors.onSurfaceVariant, fontSize: 11, fontWeight: '600' },
  plot: { direction: 'ltr', height: plotHeight },
  plotReveal: { position: 'absolute', top: 0, left: 0, overflow: 'hidden' },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricName: { color: colors.onSurface, fontSize: 15, fontWeight: '800' },
  resultValue: { color: colors.onSurface, fontSize: 29, fontWeight: '900', fontVariant: ['tabular-nums'], ...display },
  waiting: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '700' },
  comparison: { color: colors.onSurface, fontSize: 13, fontWeight: '700' },
  selectionCopy: { flex: 1, gap: 2 },
  sheet: { flex: 1, padding: 14, gap: 8 },
  sheetHeader: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  close: { backgroundColor: colors.surfaceHigh, width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  workouts: { gap: 4 },
  workout: { borderRadius: 16, backgroundColor: colors.surfaceHigh, minHeight: 54, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 8 },
}));
