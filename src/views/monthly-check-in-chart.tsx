import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useRef, useState } from 'react';
import { Animated, I18nManager, StyleSheet, Text, View } from 'react-native';

import { dateForDay } from '../history';
import { motion, MotionPressable, nativeMotion, ReducedMotion, Reveal } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import { useMonthlyWorkoutCheckIns } from '../view-models/use-monthly-workout-check-ins';
import { checkInGroups, type CheckInGroup, type CheckInMetric, type MonthlyCheckIn } from '../workout-check-in';
import { CheckInMetricSwitch } from './check-in-metric-switch';
import type { WorkoutCheckInSummary } from '../workout';

const shortMonth = new Intl.DateTimeFormat(undefined, { month: 'short' });
const fullMonth = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const groupLabels = {
  sleepRating: { low: 'Poor sleep', average: 'Average sleep', high: 'Good sleep' },
  energyRating: { low: 'Low energy', average: 'Average energy', high: 'High energy' },
} as const;

export function MonthlyCheckInChart({ revision, metric, onMetric, onWorkouts }: {
  revision: number;
  metric: CheckInMetric;
  onMetric: (metric: CheckInMetric) => void;
  onWorkouts: (title: string, workouts: WorkoutCheckInSummary[]) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { months, failed, retry } = useMonthlyWorkoutCheckIns(revision);
  const [selectedMonth, setSelectedMonth] = useState<string>();
  const chosenIndex = months?.findIndex(({ month }) => month === selectedMonth) ?? -1;
  const index = chosenIndex >= 0 ? chosenIndex : (months?.length ?? 0) - 1;
  const chosen = months?.[index];
  const chosenData = chosen?.[metric];
  const monthLabel = chosen ? fullMonth.format(dateForDay(chosen.month)) : '';
  const labels = groupLabels[metric];
  const max = Math.max(4, Math.ceil(Math.max(0, ...months?.map((month) => month[metric].total) ?? []) / 4) * 4);

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Last 12 months</Text>
      <Text style={styles.body}>How you rated your workouts each month.</Text>
      <CheckInMetricSwitch metric={metric} onChange={onMetric} label="Monthly rating metric" />
      {failed ? (
        <>
          <Text accessibilityRole="alert" style={styles.body}>Couldn’t load your monthly ratings.</Text>
          <MotionPressable accessibilityRole="button" style={styles.action} pressCorners={[24, 16]} onPress={retry}>
            <Text style={styles.actionText}>Try again</Text>
          </MotionPressable>
        </>
      ) : months && chosenData ? (
        <>
          <View style={styles.legend}>
            {checkInGroups.map((group) => <Legend key={group} text={labels[group]} group={group} />)}
          </View>
          <View style={styles.chart}>
            <View aria-hidden pointerEvents="none" style={styles.axis}>
              {[max, max / 2, 0].map((tick) => <Text key={tick} style={styles.tick}>{tick}</Text>)}
            </View>
            <View style={styles.plot}>
              <View aria-hidden pointerEvents="none" style={styles.lines}>
                <View style={styles.line} /><View style={styles.line} /><View style={styles.line} />
              </View>
              {months.map(({ month, [metric]: data }) => (
                <MonthBar key={month} month={month} data={data} max={max}
                  labels={labels} selected={chosen?.month === month} onPress={() => setSelectedMonth(month)} />
              ))}
            </View>
          </View>
          <View style={styles.monthPicker}>
            <MotionPressable accessibilityRole="button" accessibilityLabel="Previous month" accessibilityState={{ disabled: index === 0 }}
              disabled={index === 0} onPress={() => setSelectedMonth(months[index - 1].month)} style={styles.monthButton} pressCorners={[24, 16]}>
              <MaterialCommunityIcons aria-hidden name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'} size={24}
                color={index === 0 ? colors.outlineVariant : colors.onSurface} />
            </MotionPressable>
            <Text accessibilityRole="header" style={styles.monthTitle}>{monthLabel}</Text>
            <MotionPressable accessibilityRole="button" accessibilityLabel="Next month" accessibilityState={{ disabled: index >= months.length - 1 }}
              disabled={index >= months.length - 1} onPress={() => setSelectedMonth(months[index + 1].month)} style={styles.monthButton} pressCorners={[24, 16]}>
              <MaterialCommunityIcons aria-hidden name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={24}
                color={index >= months.length - 1 ? colors.outlineVariant : colors.onSurface} />
            </MotionPressable>
          </View>
          <Reveal change={`${metric}-${chosen?.month}-${chosenData.total}`} distance={6} springFade style={styles.readout}>
            {chosenData.total ? (
              <>
                <Text style={styles.readoutText}>{chosenData.total} rated {chosenData.total === 1 ? 'workout' : 'workouts'}</Text>
                {checkInGroups.map((group) => {
                  const workouts = chosenData[group];
                  return (
                    <MotionPressable key={group} accessibilityRole="button"
                      accessibilityLabel={`View ${labels[group].toLowerCase()} workouts for ${monthLabel}, ${workouts.length}`}
                      accessibilityState={{ disabled: !workouts.length }} disabled={!workouts.length}
                      onPress={() => onWorkouts(`${monthLabel} · ${labels[group]}`, workouts)}
                      style={styles.ratingRow} pressCorners={[14, 10]}>
                      <View aria-hidden style={[styles.swatch, styles[group]]} />
                      <Text style={styles.ratingLabel}>{labels[group]}</Text>
                      <Text style={styles.count}>{workouts.length}</Text>
                      {!!workouts.length && <MaterialCommunityIcons aria-hidden name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={20} color={colors.onSurfaceVariant} />}
                    </MotionPressable>
                  );
                })}
              </>
            ) : <Text style={styles.readoutText}>No {metric === 'sleepRating' ? 'sleep' : 'energy'} ratings this month.</Text>}
          </Reveal>
        </>
      ) : <Text accessibilityLiveRegion="polite" style={styles.body}>Loading monthly ratings…</Text>}
    </View>
  );
}

function Legend({ text, group }: { text: string; group: CheckInGroup }) {
  const styles = useStyles();
  return (
    <View style={styles.legendItem}>
      <View aria-hidden style={[styles.swatch, styles[group]]} />
      <Text style={styles.body}>{text}</Text>
    </View>
  );
}

function MonthBar({ month, data, max, labels, selected, onPress }: {
  month: string;
  data: MonthlyCheckIn;
  max: number;
  labels: Record<CheckInGroup, string>;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const target = data.total / max;
  const fraction = useRef(new Animated.Value(reduced ? target : 0)).current;
  useEffect(() => {
    if (reduced) { fraction.setValue(target); return; }
    const animation = Animated.spring(fraction, {
      ...motion.spatial, toValue: target, useNativeDriver: nativeMotion, isInteraction: false, overshootClamping: true,
    });
    animation.start();
    return () => animation.stop();
  }, [fraction, reduced, target]);

  const date = dateForDay(month);
  const counts = data.total ? checkInGroups.map((group) => `${labels[group]}, ${data[group].length}`).join(', ') : 'no ratings';
  return (
    <MotionPressable accessibilityRole="button" accessibilityState={{ selected }}
      accessibilityLabel={`${fullMonth.format(date)}, ${counts}`}
      style={[styles.column, selected && styles.columnSelected]} onPress={onPress} pressCorners={[8, 5]}>
      <View aria-hidden style={styles.barSpace}>
        {data.total ? (
          <Animated.View style={[styles.stack, { transform: [{ scaleY: fraction }] }]}>
            {(['high', 'average', 'low'] as const).map((group) => data[group].length > 0 && (
              <View key={group} style={[styles[group], { flex: data[group].length }]} />
            ))}
          </Animated.View>
        ) : <View style={styles.emptyMark} />}
      </View>
      <Text aria-hidden numberOfLines={1} style={[styles.monthTick, selected && styles.selectedTick]}>{shortMonth.format(date)}</Text>
    </MotionPressable>
  );
}

const chartHeight = 104;
const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  card: { backgroundColor: colors.surfaceContainer, borderRadius: 28, padding: 14, gap: 9 },
  title: { color: colors.onSurface, fontWeight: '900', fontSize: 19 },
  body: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 11, height: 11, borderRadius: 3 },
  low: { backgroundColor: colors.primary },
  average: { backgroundColor: colors.outlineVariant },
  high: { backgroundColor: colors.onSecondaryContainer },
  chart: { flexDirection: 'row', gap: 3, marginTop: 5 },
  axis: { height: chartHeight, justifyContent: 'space-between', minWidth: 18, alignItems: 'flex-end' },
  tick: { color: colors.onSurfaceVariant, fontSize: 10, fontVariant: ['tabular-nums'] },
  plot: { flex: 1, flexDirection: 'row' },
  lines: { position: 'absolute', start: 0, end: 0, top: 0, height: chartHeight, justifyContent: 'space-between' },
  line: { height: StyleSheet.hairlineWidth, backgroundColor: colors.outlineVariant },
  column: { flex: 1, minWidth: 0, alignItems: 'stretch' },
  columnSelected: { backgroundColor: colors.surfaceHigh },
  barSpace: { height: chartHeight, alignItems: 'center', justifyContent: 'flex-end' },
  stack: { position: 'absolute', bottom: 0, height: '100%', width: '68%', overflow: 'hidden', borderTopStartRadius: 5, borderTopEndRadius: 5, transformOrigin: 'center bottom' },
  emptyMark: { height: 2, width: '55%', borderRadius: 1, backgroundColor: colors.outlineVariant },
  monthTick: { color: colors.onSurfaceVariant, fontSize: 9, textAlign: 'center', paddingVertical: 4 },
  selectedTick: { color: colors.onSurface, fontWeight: '900' },
  monthPicker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  monthTitle: { flex: 1, textAlign: 'center', color: colors.onSurface, fontSize: 15, fontWeight: '800' },
  monthButton: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surfaceHigh },
  readout: { borderRadius: 20, backgroundColor: colors.surfaceHigh, padding: 12, gap: 4 },
  ratingRow: { minHeight: 48, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surfaceContainer },
  ratingLabel: { flex: 1, color: colors.onSurface, fontSize: 14, fontWeight: '700' },
  count: { color: colors.onSurface, fontWeight: '900', fontSize: 18, fontVariant: ['tabular-nums'] },
  readoutText: { color: colors.onSurfaceVariant, fontSize: 14 },
  action: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, minHeight: 48, paddingHorizontal: 14, borderRadius: 24, backgroundColor: colors.primary, marginTop: 4 },
  actionText: { color: colors.onPrimary, fontWeight: '800' },
}));
