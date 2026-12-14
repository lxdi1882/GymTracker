import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { baseExerciseId, exerciseLoad, exerciseName, machineLabel, supportsPinLevel, type Exercise } from '../exercises';
import { dateForDay } from '../history';
import { liftRangeStart, supportsRepChart, type LiftChartTarget, type LiftMetric, type LiftPerformancePoint, type LiftRange } from '../progression';
import { useWeightUnit } from '../weight-unit-context';
import { displayWeight, formatWeight } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { useLiftTrend } from '../view-models/use-lift-trend';
import { MachineOptions } from './machine-options';
import { describePersonalTarget, describeWorkingSet, type LiftHistory } from '../ranking/workout-results';

const plotHeight = 155;
const viewBoxWidth = 320;
const viewBoxHeight = 137;

const scoreFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const metrics = [
  { id: 'strength', label: 'Strength', description: 'Estimated strength' },
  { id: 'weight', label: 'Top weight', description: 'Heaviest working set' },
] as const;
const repsMetric = { id: 'reps', label: 'Reps', description: 'Most reps in one set' } as const;
const bodyweightMetrics = [repsMetric, ...metrics];
const pinMetric = { id: 'pin', label: 'Pin score', description: 'Pin level adjusted for reps' } as const;
const metricLabels: Record<LiftMetric, string> = { strength: 'Estimated strength', weight: 'Top weight', reps: 'Best reps per workout', pin: 'Rep-adjusted pin score' };
const ranges = [
  { id: 'month', label: '1M', description: 'Last 30 days' },
  { id: 'quarter', label: '3M', description: 'Last 90 days' },
  { id: 'all', label: 'All', description: 'All time' },
] as const;

function PerformanceChart({ points, selected, metric, onSelect }: {
  points: LiftPerformancePoint[];
  selected: LiftPerformancePoint;
  metric: LiftMetric;
  onSelect: (id: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [width, setWidth] = useState(0);
  const [pressedId, setPressedId] = useState<string>();
  const values = points.map(({ value }) => value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const increment = Math.max(1, Math.ceil((high - low) / 2));
  const min = Math.floor(Math.max(0, low - increment * 0.15));
  const upper = Math.max(min + 2 * increment, Math.ceil(high + increment * 0.15));
  const count = metric === 'reps';
  const max = count ? upper + (upper - min) % 2 : upper;
  const axisUnit = metric === 'reps' ? 'reps' : unit === 'lb' ? 'pounds' : 'kilograms';
  const chartLabel = metric === 'pin' ? 'Pin score by workout date' : `Lift performance in ${axisUnit}, ordered by workout date`;
  const first = new Date(points[0].completedAt).getTime();
  const last = new Date(points[points.length - 1].completedAt).getTime();
  const left = 43;
  const right = 310;
  const top = 12;
  const bottom = 123;

  const dots = points.map((point, index) => {
    const position = last > first
      ? (new Date(point.completedAt).getTime() - first) / (last - first)
      : index / Math.max(points.length - 1, 1);
    return {
      id: point.id,
      x: points.length > 1 ? left + position * (right - left) : (left + right) / 2,
      y: bottom - (point.value - min) / (max - min) * (bottom - top),
    };
  });

  const line = dots.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const area = `${line} L${dots[dots.length - 1].x} ${bottom} L${dots[0].x} ${bottom} Z`;
  const chosen = dots.find(({ id }) => id === selected.id);
  const scale = Math.min(width / viewBoxWidth, plotHeight / viewBoxHeight);
  const insetX = (width - viewBoxWidth * scale) / 2;
  const insetY = (plotHeight - viewBoxHeight * scale) / 2;

  return (
    <View style={styles.plot}>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <Svg width="100%" height={plotHeight} viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`} aria-label={chartLabel}>
          {[max, (max + min) / 2, min].map((value, index) => {
            const y = top + index * (bottom - top) / 2;
            return (
              <G key={index}>
                <Line x1={left} x2={right} y1={y} y2={y} stroke={colors.chartGrid} strokeWidth={1} />
                <SvgText x={left - 8} y={y + 4} textAnchor="end" fontSize={12} fill={colors.chartInk}>
                  {scoreFormat.format(count || metric === 'pin' ? value : displayWeight(value, unit))}
                </SvgText>
              </G>
            );
          })}
          {dots.length > 1 && (
            <>
              <Path d={area} fill={colors.chartLine} opacity={0.16} />
              <Path d={line} stroke={colors.chartLine} strokeWidth={2.7} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            </>
          )}
          {!width && chosen && <Line x1={chosen.x} x2={chosen.x} y1={top} y2={bottom} stroke={colors.chartLine} strokeDasharray="3 4" opacity={0.6} />}
          {dots.filter(({ id }) => id === pressedId).map(({ id, x, y }) => (
            <Circle key={id} cx={x} cy={y} r={11} fill={colors.chartLine} opacity={0.45} />
          ))}
          {dots.map(({ id, x, y }) => (
            <Circle key={id} cx={x} cy={y} r={!width && id === selected.id ? 5.6 : dots.length > 30 ? 1.5 : 2.9}
              fill={!width && id === selected.id ? colors.chartAccent : colors.chartLine} />
          ))}
          {dots.map(({ id, x }, index) => {
            const start = index === 0 ? left - 6 : (dots[index - 1].x + x) / 2;
            const end = index === dots.length - 1 ? right + 6 : (x + dots[index + 1].x) / 2;
            return <Rect key={id} x={start} y={0} width={Math.max(1, end - start)} height={viewBoxHeight}
              fill="transparent" onPressIn={() => setPressedId(id)} onPressOut={() => setPressedId(undefined)} onPress={() => onSelect(id)} />;
          })}
        </Svg>
        {width > 0 && chosen && (
          <ChartCursor
            x={insetX + chosen.x * scale}
            y={insetY + chosen.y * scale}
            top={insetY + top * scale}
            height={(bottom - top) * scale}
            radius={5.6 * scale}
          />
        )}
      </View>
      <View style={styles.axisDates}>
        <Text style={styles.chartSmall}>{dateFormat.format(dateForDay(points[0].day))}</Text>
        {points.length > 1 && <Text style={styles.chartSmall}>{dateFormat.format(dateForDay(points[points.length - 1].day))}</Text>}
      </View>
    </View>
  );
}

function ChartCursor({ x, y, top, height, radius }: {
  x: number;
  y: number;
  top: number;
  height: number;
  radius: number;
}) {
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const position = useRef(new Animated.ValueXY({ x, y })).current;

  useLayoutEffect(() => {
    if (reduced) {
      position.setValue({ x, y });
      return;
    }
    const spring = Animated.spring(position, {
      toValue: { x, y },
      ...motion.release,
      useNativeDriver: nativeMotion,
      isInteraction: false,
    });
    spring.start();
    return () => spring.stop();
  }, [position, reduced, x, y]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.cursorLine, { top, height, transform: [{ translateX: position.x }] }]} />
      <Animated.View style={[styles.cursorDot, {
        left: -radius, top: -radius, width: radius * 2, height: radius * 2,
        borderRadius: radius, transform: position.getTranslateTransform(),
      }]} />
    </View>
  );
}

function FilterGroup<T extends string>({ options, value, onChange, label }: {
  options: readonly { id: T; label: string; description: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.filters} accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map((option) => (
        <MotionPressable
          key={option.id}
          accessibilityRole="tab"
          accessibilityLabel={option.description}
          accessibilityState={{ selected: value === option.id }}
          onPress={() => onChange(option.id)}
          style={[styles.filterButton, value === option.id && styles.filterActive]}
        >
          <Text style={styles.filterText}>{option.label}</Text>
        </MotionPressable>
      ))}
    </View>
  );
}

export function ProgressScreen({ catalog, exerciseId, liftHistories, target, pinMode, revision, onChooseExercise, onChooseMachine, onHistory }: {
  catalog: Exercise[];
  exerciseId: string;
  liftHistories?: LiftHistory[];
  target?: LiftChartTarget;
  pinMode: boolean;
  revision: number;
  onChooseExercise: () => void;
  onChooseMachine: (id: string) => void;
  onHistory: (day: string, workoutId: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const [metricChoice, setMetricChoice] = useState<{ exerciseId: string; metric: LiftMetric }>();
  const activeMachine = catalog.find(({ id }) => id === exerciseId);
  const supportsPins = supportsPinLevel(exerciseId, activeMachine);
  const metric = metricChoice?.exerciseId === exerciseId ? metricChoice.metric
    : target?.metric ?? (pinMode ? 'pin' : supportsPins ? 'weight' : supportsRepChart(exerciseId) ? 'reps' : 'strength');
  const [range, setRange] = useState<LiftRange>(() => {
    const start = liftRangeStart(new Date(), 'quarter');
    return start && target && target.completedAt < start ? 'all' : 'quarter';
  });
  const base = baseExerciseId(exerciseId);
  const name = exerciseName(base, catalog);
  const liftHistory = liftHistories?.find(({ exerciseId: id }) => id === exerciseId);
  const tracked = new Set(liftHistories?.map(({ exerciseId: id }) => id));
  const machines = catalog.filter(({ id }) => baseExerciseId(id) === base && (tracked.has(id) || id === exerciseId));
  const [openGroup, setOpenGroup] = useState<string>();
  const machineOpen = openGroup === base;

  return (
    <>
      <MotionPressable
        accessibilityRole="button"
        pressCorners={[24, 16]}
        accessibilityLabel={`Choose exercise for graph, current exercise ${name}`}
        disabled={!catalog.length}
        onPress={onChooseExercise}
        style={[styles.picker]}
      >
        <View style={styles.titleGroup}>
          <Text style={styles.muted}>Exercise</Text>
          <Text style={styles.exercise}>{name || 'No exercises'}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-down" size={23} color={colors.onPrimaryContainer} accessible={false} />
      </MotionPressable>
      {activeMachine && (machines.length > 1 ? (
        <View style={styles.machineGroup}>
          <MotionPressable accessibilityRole="button" accessibilityLabel={`Choose machine, current machine ${machineLabel(activeMachine)}`}
            accessibilityState={{ expanded: machineOpen }} pressCorners={[24, 16]} style={styles.machineToggle}
            onPress={() => setOpenGroup(machineOpen ? undefined : base)}>
            <Text style={styles.machineName}>{machineLabel(activeMachine)}</Text>
            <MaterialCommunityIcons name={machineOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.primary} accessible={false} />
          </MotionPressable>
          {machineOpen && (
            <Reveal change={base} distance={5}>
              <MachineOptions machines={machines} selected={exerciseId} onSelect={(id) => {
                setOpenGroup(undefined);
                onChooseMachine(id);
              }} />
            </Reveal>
          )}
        </View>
      ) : exerciseId !== base && (
        <Text style={styles.muted}>{machineLabel(activeMachine)}</Text>
      ))}
      {liftHistory && (metric === 'pin') === (liftHistory.pinLevel !== undefined) && (
        <View style={styles.milestone}>
          <Text accessibilityRole="header" style={styles.recentTitle}>Next personal best</Text>
          <Text style={styles.milestoneTarget}>{describePersonalTarget(liftHistory, unit)}</Text>
          <Text style={styles.muted}>Best so far · {describeWorkingSet(liftHistory.exerciseId, {
            weightKg: liftHistory.weightKg, pinLevel: liftHistory.pinLevel,
            reps: liftHistory.weightKg || liftHistory.pinLevel !== undefined ? liftHistory.reps : liftHistory.bestReps,
          }, unit)}</Text>
        </View>
      )}
      {exerciseId && (
        <TrendPanel key={exerciseId} exerciseId={exerciseId} supportsPins={supportsPins} metric={metric} range={range} focusId={target?.workoutId} revision={revision}
          onMetric={(metric) => setMetricChoice({ exerciseId, metric })} onRange={setRange} onHistory={onHistory} />
      )}
    </>
  );
}

function TrendPanel({ exerciseId, supportsPins, metric, range, focusId, revision, onMetric, onRange, onHistory }: {
  exerciseId: string;
  supportsPins: boolean;
  metric: LiftMetric;
  range: LiftRange;
  focusId?: string;
  revision: number;
  onMetric: (metric: LiftMetric) => void;
  onRange: (range: LiftRange) => void;
  onHistory: (day: string, workoutId: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const trend = useLiftTrend(exerciseId, metric, range, focusId, revision);
  const { points, records, selected, displayMetric, displayRange } = trend;
  const reps = displayMetric === 'reps';
  const pin = displayMetric === 'pin';
  const repsOnly = exerciseLoad(exerciseId) === 'reps-only';
  const measures = supportsPins || records?.bestRepsByPin ? [...metrics, pinMetric]
    : supportsRepChart(exerciseId) ? bodyweightMetrics : metrics;
  const pins = Object.keys(records?.bestRepsByPin ?? {}).map(Number).sort((a, b) => a - b);
  const highestPin = pins.at(-1);
  const [recordPin, setRecordPin] = useState<{ pointId?: string; level: number }>();
  const selectedPin = recordPin && recordPin.pointId === selected?.id && pins.includes(recordPin.level)
    ? recordPin.level : selected?.pinLevel ?? highestPin;
  const pinIndex = selectedPin === undefined ? -1 : pins.indexOf(selectedPin);
  const first = points?.[0];
  const last = points?.at(-1);
  const change = first && last ? last.value - first.value : 0;
  const delta = reps ? change : Math.round((pin ? change : displayWeight(change, unit)) * 10) / 10;
  const formatSet = (point: LiftPerformancePoint) => (pin || supportsRepChart(exerciseId))
    ? describeWorkingSet(exerciseId, point, unit) : `${formatWeight(point.weightKg, unit)} × ${point.reps}`;
  const focus = selected ? points?.indexOf(selected) ?? -1 : -1;
  const choosePoint = (index: number) => {
    const point = points?.[index];
    if (point) trend.select(point.id);
  };

  return (
    <>
      <View style={styles.chartCard} accessibilityState={{ busy: trend.pending }}>
        <View style={styles.chartHeader}>
          <View style={styles.titleGroup} accessibilityLiveRegion="polite">
            <Text style={styles.chartLabel}>{metricLabels[displayMetric]}</Text>
            {selected && (
              <Reveal change={`${displayMetric}:${selected.id}`} distance={5}>
                <Text style={styles.value}>{reps ? `${scoreFormat.format(selected.value)} ${selected.value === 1 ? 'rep' : 'reps'}`
                  : pin ? scoreFormat.format(selected.value) : formatWeight(selected.value, unit, scoreFormat)}</Text>
              </Reveal>
            )}
          </View>
          {points && points.length > 1 && (
            <View style={[styles.trendBadge, delta < 0 && styles.downBadge]}>
              <Text style={[styles.trendText, delta < 0 && styles.downText]}>
                {delta > 0 ? '+' : ''}{scoreFormat.format(delta || 0)} {pin ? (Math.abs(delta) === 1 ? 'point' : 'points') : reps ? 'reps' : unit}
              </Text>
            </View>
          )}
        </View>
        {trend.failed ? (
          <MotionPressable accessibilityRole="button" onPress={trend.retry} style={styles.chartStatus}>
            <Text style={styles.chartLabel}>Couldn’t load progression. Tap to retry.</Text>
          </MotionPressable>
        ) : !points ? (
          <View style={[styles.chartStatus, styles.chartPending]}><ActivityIndicator color={colors.chartInk} /><Text style={styles.chartLabel}>Loading progression…</Text></View>
        ) : selected ? (
          <>
            <Reveal change={`${displayMetric}:${displayRange}`}>
              <PerformanceChart key={`${displayMetric}:${displayRange}`} points={points} selected={selected} metric={displayMetric} onSelect={trend.select} />
            </Reveal>
            <View style={styles.chartFoot}>
              <MotionPressable accessibilityRole="button"
                accessibilityLabel={`Open workout from ${dateFormat.format(dateForDay(selected.day))} in History`}
                onPress={() => onHistory(selected.day, selected.id)} style={styles.selectedSet}>
                <Text style={styles.chartLabel}>{dateFormat.format(dateForDay(selected.day))} · {formatSet(selected)}</Text>
                <MaterialCommunityIcons name="arrow-top-right" size={15} color={colors.chartInk} accessible={false} />
              </MotionPressable>
              <View style={styles.pointSteps}>
                {([-1, 1] as const).map((step) => {
                  const disabled = !points[focus + step];
                  return (
                    <MotionPressable key={step} accessibilityRole="button"
                      accessibilityLabel={step < 0 ? 'Previous workout on chart' : 'Next workout on chart'}
                      accessibilityState={{ disabled }} disabled={disabled}
                      onPress={() => choosePoint(focus + step)}
                      style={[styles.pointStep, disabled && styles.disabled]}
                    >
                      <MaterialCommunityIcons name={step < 0 ? 'chevron-left' : 'chevron-right'} size={22} color={colors.chartInk} accessible={false} />
                    </MotionPressable>
                  );
                })}
              </View>
            </View>
            {points.length > 1 && (
              <Text style={styles.chartSmall}>
                First to latest in this range · {trend.sessionCount} sessions
                {trend.sessionCount !== undefined && trend.sessionCount > points.length ? ` · ${points.length} plotted` : ''}
              </Text>
            )}
          </>
        ) : (
          <View style={styles.chartStatus}>
            <Text style={styles.chartLabel}>
              {pin ? 'No pin-level working sets in this range.' : reps ? 'No working sets in this range.' : displayMetric === 'strength'
                ? 'No weighted working sets of 1–10 reps in this range.' : 'No weighted working sets in this range.'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.controls}>
        {!repsOnly && <FilterGroup options={measures} value={metric} onChange={onMetric} label="Measure" />}
        <FilterGroup options={ranges} value={range} onChange={onRange} label="Date range" />
      </View>

      {pin && records && (
        <View style={styles.records}>
          <View style={[styles.record, styles.bestRecord]}>
            <Text style={[styles.recordLabel, styles.bestText]}>Highest pin</Text>
            <Text style={[styles.recordValue, styles.bestText]}>{highestPin ? `Pin ${highestPin}` : '—'}</Text>
          </View>
          <View style={styles.record}>
            <Text style={styles.recordLabel}>{selectedPin ? `Best reps at Pin ${selectedPin}` : 'Best reps at a pin'}</Text>
            <Text style={styles.recordValue} accessibilityLiveRegion="polite">
              {selectedPin === undefined ? '—' : records.bestRepsByPin?.[selectedPin]}
            </Text>
            {pins.length > 1 && (
              <View style={styles.pointSteps}>
                {([-1, 1] as const).map((step) => {
                  const level = pins[pinIndex + step];
                  return (
                    <MotionPressable key={step} accessibilityRole="button"
                      accessibilityLabel={step < 0 ? 'Show best reps at previous pin' : 'Show best reps at next pin'}
                      disabled={level === undefined} style={[styles.pointStep, level === undefined && styles.disabled]}
                      onPress={() => setRecordPin({ pointId: selected?.id, level })}>
                      <MaterialCommunityIcons name={step < 0 ? 'chevron-left' : 'chevron-right'} size={22} color={colors.onSurface} accessible={false} />
                    </MotionPressable>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      )}
      {!reps && !pin && (records ? (
        <View style={styles.records}>
          <View style={[styles.record, styles.bestRecord]}>
            <Text style={[styles.recordLabel, styles.bestText]}>Best estimate</Text>
            <Text style={[styles.recordValue, styles.bestText]}>{records.bestEstimate === null ? '—' : formatWeight(records.bestEstimate, unit, scoreFormat)}</Text>
          </View>
          <View style={styles.record}>
            <Text style={styles.recordLabel}>Heaviest set</Text>
            <Text style={styles.recordValue}>{records.heaviestWeight === null ? '—' : formatWeight(records.heaviestWeight, unit, scoreFormat)}</Text>
          </View>
        </View>
      ) : records === null && <Text style={styles.muted}>Records are temporarily unavailable.</Text>)}

      {!!points?.length && (
        <View style={styles.recent}>
          <Text accessibilityRole="header" style={styles.recentTitle}>Recent sets</Text>
          {points.slice(-2).reverse().map((point) => (
            <MotionPressable
              key={point.id}
              accessibilityRole="button"
              accessibilityState={{ selected: point.id === selected?.id }}
              onPress={() => trend.select(point.id)}
              style={[styles.recentRow, point.id === selected?.id && styles.recentSelected]}
            >
              <Text style={styles.muted}>{dateFormat.format(dateForDay(point.day))}</Text>
              <Text style={styles.set}>{formatSet(point)}</Text>
            </MotionPressable>
          ))}
        </View>
      )}
    </>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth }) => StyleSheet.create({
  machineGroup: { gap: 8 },
  machineToggle: { minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 14, borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  machineName: { color: colors.primary, fontWeight: '800', fontSize: 15, flexShrink: 1 },
  milestone: { paddingHorizontal: 16, paddingVertical: 12, gap: 4, borderRadius: 20, backgroundColor: colors.surfaceHigh },
  milestoneTarget: { color: colors.primary, fontSize: 16, fontWeight: '800' },
  picker: { minHeight: 56, paddingHorizontal: 15, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderRadius: 18, backgroundColor: colors.primaryContainer, boxShadow: depth.compact },
  titleGroup: { flexShrink: 1, gap: 2 },
  exercise: { color: colors.onPrimaryContainer, fontSize: 20, fontWeight: '800', ...display },
  disabled: { opacity: 0.4 },
  chartCard: { borderRadius: 24, padding: 14, gap: 6, backgroundColor: colors.chartSurface, boxShadow: depth.raised },
  chartHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 7 },
  chartLabel: { color: colors.chartInk, fontSize: 14, flexShrink: 1 },
  value: { color: colors.chartInk, fontSize: 35, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'], ...display },
  trendBadge: { borderRadius: 18, backgroundColor: colors.secondaryContainer, paddingHorizontal: 8, paddingVertical: 5 },
  trendText: { color: colors.onSecondaryContainer, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  downBadge: { backgroundColor: colors.tertiaryContainer },
  downText: { color: colors.onTertiaryContainer },
  plot: { gap: 0 },
  cursorLine: { position: 'absolute', left: 0, width: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderColor: colors.chartLine, opacity: 0.65 },
  cursorDot: { position: 'absolute', backgroundColor: colors.chartAccent },
  axisDates: { flexDirection: 'row', justifyContent: 'space-between', gap: 7, paddingStart: 41, paddingEnd: 6 },
  chartSmall: { color: colors.chartInk, fontSize: 12 },
  chartFoot: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.chartGrid, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, marginTop: 4 },
  selectedSet: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pointSteps: { flexDirection: 'row', alignItems: 'center' },
  pointStep: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  chartStatus: { minHeight: 155, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chartPending: { minHeight: 242 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  filters: { flexDirection: 'row', flexShrink: 1, flexWrap: 'wrap', borderRadius: 15, padding: 3, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  filterButton: { minWidth: 48, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  filterActive: { backgroundColor: colors.primaryContainer, boxShadow: depth.compact },
  filterText: { color: colors.onSurface, fontSize: 13, fontWeight: '700' },
  records: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  record: { flex: 1, minWidth: 120, gap: 3, borderRadius: 17, padding: 13, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  bestRecord: { backgroundColor: colors.tertiaryContainer, boxShadow: depth.compact },
  recordLabel: { color: colors.onSurfaceVariant, fontSize: 13 },
  recordValue: { color: colors.onSurface, fontSize: 21, fontWeight: '800', fontVariant: ['tabular-nums'], ...display },
  bestText: { color: colors.onTertiaryContainer },
  muted: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  recent: { gap: 6 },
  recentTitle: { color: colors.onSurface, fontSize: 17, fontWeight: '800', ...display },
  recentRow: { minHeight: 48, paddingHorizontal: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, borderRadius: 12 },
  recentSelected: { backgroundColor: colors.surfaceHigh },
  set: { color: colors.onSurface, fontSize: 15, fontWeight: '700' },
}));
