import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';

import type { Exercise } from '../exercises';
import { dateForDay, largestMuscleShareChange, muscleRanges, muscleSetBreakdown, type MuscleDateRange, type MuscleRange } from '../history';
import { Disclosure, motion, MotionPressable, nativeMotion, ReducedMotion, Reveal } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import { useMuscleSplitViewModel } from '../view-models/use-history-view-model';
import { MuscleDateRangeSheet } from './muscle-date-range-sheet';

type MuscleSplit = ReturnType<typeof muscleSetBreakdown>;

const muscleDateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const muscleYearFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

function setLabel(sets: number) {
  return `${sets.toLocaleString()} ${sets === 1 ? 'set' : 'sets'}`;
}

function arcPath(cx: number, cy: number, radius: number, start: number, end: number) {
  const point = (angle: number) => `${cx + radius * Math.cos(angle)} ${cy + radius * Math.sin(angle)}`;
  return `M ${point(start)} A ${radius} ${radius} 0 ${end - start > Math.PI ? 1 : 0} 1 ${point(end)}`;
}

type ChartGroup = MuscleSplit['breakdown'][number] & { color: string };

const muscleHues = new Map([
  ['chest', 8], ['back', 212], ['shoulders', 280], ['arms', 41],
  ['quads', 151], ['hamstrings', 335], ['glutes', 21], ['calves', 181],
  ['adductors', 85], ['abductors', 245], ['posterior chain', 60], ['core', 109],
]);

function groupShare(percent: number, whole: boolean) {
  if (percent === 0) return '<1%';
  if (percent === 100 && !whole) return '>99%';
  return `${percent}%`;
}

function MuscleDonut({ groups, total }: { groups: ChartGroup[]; total: number }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(fontScale, 2);
  const diameter = Math.max(0, Math.min(320, width - 20));
  const labelGap = 4;
  const leaderGap = 14;
  const columns = Math.max(1, Math.floor((width + labelGap) / (57 * scale + labelGap)));
  const labelHeight = Math.ceil(46 * scale);
  const centerX = width / 2;
  const strokeWidth = diameter * 0.14;
  const radius = (diameter - strokeWidth) / 2 - 2;
  const outerRadius = Math.max(0, radius + strokeWidth / 2);
  const wholeRing = groups.length === 1;
  let angle = -Math.PI * 0.6;
  const slices = groups.map((group) => {
    const sweep = group.sets / total * 2 * Math.PI;
    const start = angle;
    angle += sweep;
    const midpoint = wholeRing ? -Math.PI / 2 : start + sweep / 2;
    return {
      ...group, start, end: angle, sweep,
      anchorX: Math.cos(midpoint) * outerRadius,
      anchorY: Math.sin(midpoint) * outerRadius,
      share: groupShare(group.percent, wholeRing),
    };
  });
  const above = slices.filter((slice) => slice.anchorY < 0);
  const below = slices.filter((slice) => slice.anchorY >= 0);
  const topHeight = above.length ? Math.ceil(above.length / columns) * labelHeight + leaderGap : 0;
  const bottomHeight = below.length ? Math.ceil(below.length / columns) * labelHeight + leaderGap : 0;
  const height = topHeight + diameter + bottomHeight;
  const centerY = topHeight + diameter / 2;
  const labels = [above, below].flatMap((side, index) => {
    const isAbove = index === 0;
    const railY = isAbove ? topHeight - 2 : topHeight + diameter + 2;
    const rows = Math.ceil(side.length / columns);
    const labelCount = Math.ceil(side.length / Math.max(1, rows));
    const labelWidth = Math.min(140 * scale, (width - labelGap * (labelCount - 1)) / Math.max(1, labelCount));
    const slotWidth = labelWidth + labelGap;
    const sorted = side.sort((a, b) => a.anchorX - b.anchorX);
    return sorted.map((slice, i) => {
      const column = Math.floor(i / rows);
      const row = i % rows;
      const x = centerX + (column - (labelCount - 1) / 2) * slotWidth;
      const labelTop = isAbove ? topHeight - leaderGap - (row + 1) * labelHeight
        : topHeight + diameter + leaderGap + row * labelHeight;
      const edgeY = isAbove ? labelTop + labelHeight : labelTop;
      const anchorX = centerX + slice.anchorX;
      return {
        ...slice, x, labelWidth, labelTop,
        points: `${anchorX},${centerY + slice.anchorY} ${anchorX},${railY} ${x},${edgeY}`,
      };
    });
  });
  const shares = slices.map(({ name, share }) => `${name} ${share}`).join('. ');

  return (
    <View style={[styles.donut, { height }]} accessible accessibilityRole="image"
      accessibilityLabel={`${setLabel(total)} total. ${shares}.`}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {radius > 0 && (
        <View style={StyleSheet.absoluteFill} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width={width} height={height}>
            {slices.map(({ name, start, end, sweep, color }) => {
              if (wholeRing) return <Circle key={name} cx={centerX} cy={centerY} r={radius} stroke={color}
                strokeWidth={strokeWidth} fill="none" />;
              const gap = Math.min(2 / radius, sweep / 6);
              return <Path key={name} d={arcPath(centerX, centerY, radius, start + gap, end - gap)}
                stroke={color} strokeWidth={strokeWidth} fill="none" />;
            })}
            {labels.map(({ name, points, color }) =>
              <Polyline key={name} points={points} stroke={color} strokeWidth={1.2} strokeLinejoin="round" fill="none" />)}
          </Svg>
          <View style={[styles.donutCenter, {
            left: centerX - radius + strokeWidth / 2,
            right: centerX - radius + strokeWidth / 2,
            top: centerY - radius, bottom: centerY - radius,
          }]}>
            <Text style={[styles.donutValue, { fontSize: Math.min(42, diameter * 0.23) }]}
              adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.5}>{total.toLocaleString()}</Text>
            <Text style={styles.donutLabel} maxFontSizeMultiplier={1.5}>{total === 1 ? 'Working set' : 'Working sets'}</Text>
          </View>
          {labels.map(({ name, share, x, labelTop, labelWidth }) => (
            <View key={name} style={[styles.sliceLabel, {
              left: x - labelWidth / 2, top: labelTop, width: labelWidth, height: labelHeight,
            }]}>
              <Text style={[styles.sliceName, labelWidth < 68 && styles.sliceNameCompact]}
                numberOfLines={2} maxFontSizeMultiplier={2}>{name}</Text>
              <Text style={styles.sliceShare} maxFontSizeMultiplier={2}>{share}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function MuscleGroupToggle({ open, label, onPress, children }: {
  open: boolean; label: string; onPress: () => void; children: ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const rotation = useRef(new Animated.Value(open ? 1 : 0)).current;
  useLayoutEffect(() => {
    if (reduced) {
      rotation.setValue(open ? 1 : 0);
      return;
    }
    const animation = Animated.spring(rotation, {
      ...motion.press, toValue: open ? 1 : 0, overshootClamping: true,
      useNativeDriver: nativeMotion, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [open, reduced, rotation]);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} aria-expanded={open}
      onPress={onPress} style={({ pressed }) => [
        styles.muscleRow, styles.muscleGroup, open && styles.muscleGroupOpen, pressed && styles.muscleGroupPressed,
      ]}>
      {children}
      <Animated.View aria-hidden style={{ transform: [{
        rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }),
      }] }}>
        <MaterialCommunityIcons name="chevron-down" size={20} color={colors.primary} accessible={false} />
      </Animated.View>
    </Pressable>
  );
}

function MuscleBreakdown({ groups, chartColors }: {
  groups: MuscleSplit['breakdown']; chartColors: ReadonlyMap<string, string>;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <View style={styles.breakdown}>
      <Text accessibilityRole="header" style={styles.muscleTitle}>By muscle group</Text>
      {groups.map(({ name, sets, percent, subgroups }) => {
        const color = chartColors.get(name.toLowerCase()) ?? colors.outline;
        const hasDetails = subgroups.some((subgroup) => subgroup.name.toLowerCase() !== name.toLowerCase());
        const open = expanded === name;
        const share = groupShare(percent, groups.length === 1);
        const label = `${name}, ${setLabel(sets)}, ${share} of working sets`;
        const row = (
          <>
            <View style={[styles.muscleDot, { backgroundColor: color }]} aria-hidden />
            <Text style={[styles.muscleName, styles.surfaceText]}>{name}</Text>
            <Text style={styles.muscleMeta}>{setLabel(sets)}</Text>
            <Text style={[styles.musclePercent, styles.surfaceText]}>{share}</Text>
          </>
        );
        return (
          <View key={name} style={styles.muscleGroupCard}>
            <View style={styles.muscleGroupClip}>
              {hasDetails ? (
                <>
                  <MuscleGroupToggle open={open} label={label} onPress={() => setExpanded(open ? null : name)}>
                    {row}
                  </MuscleGroupToggle>
                  <Disclosure open={open} spring>
                    <View style={styles.subgroupDisclosure}>
                      <View style={styles.subgroups}>
                        <Text style={styles.subgroupTitle}>Share of {name}</Text>
                        {subgroups.map((subgroup) => (
                          <View key={subgroup.name} style={styles.subgroup} accessible
                            accessibilityLabel={`${subgroup.name}, ${setLabel(subgroup.sets)}, ${subgroup.percent}% of ${name}`}>
                            {name.toLowerCase() === 'legs' && (
                              <View style={[styles.muscleDot, {
                                backgroundColor: chartColors.get(subgroup.name.toLowerCase()) ?? colors.outline,
                              }]} aria-hidden />
                            )}
                            <Text style={[styles.muscleMeta, styles.surfaceText, styles.subgroupName]}>{subgroup.name}</Text>
                            <Text style={styles.muscleMeta}>{setLabel(subgroup.sets)}</Text>
                            <Text style={[styles.muscleMeta, styles.surfaceText, styles.subgroupPercent]}>{subgroup.percent}%</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </Disclosure>
                </>
              ) : (
                <View style={[styles.muscleRow, styles.muscleGroup]} accessible accessibilityLabel={label}>
                  {row}
                  <View style={styles.noDisclosure} aria-hidden />
                </View>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

type Period = MuscleDateRange & {
  today: string; range: MuscleRange | 'custom'; onRange: (range: MuscleRange | MuscleDateRange) => void;
  chart?: MuscleSplit;
};

export function MuscleSplitCard({ split, period, error = false, onRetry }: {
  split?: MuscleSplit;
  period?: Period;
  error?: boolean;
  onRetry?: () => void;
}) {
  const { colors, pop } = useTheme();
  const muscleColors = [
    colors.primary, colors.secondaryContainer, colors.tertiaryContainer, colors.chartGrid,
    colors.error, colors.onSecondaryContainer, colors.outline,
  ];
  const styles = useStyles();
  const [expanded, setExpanded] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [editingDates, setEditingDates] = useState(false);
  const rangeLabel = period?.range === 'custom' ? 'Custom' : muscleRanges.find(({ id }) => id === period?.range)?.label;
  const periodKey = period ? `${period.range}/${period.start}/${period.end}` : '';
  const format = period && (period.start.slice(0, 4) !== period.today.slice(0, 4)
    || period.end.slice(0, 4) !== period.today.slice(0, 4)) ? muscleYearFormat : muscleDateFormat;
  const setCount = split ? `${split.total} working ${split.total === 1 ? 'set' : 'sets'}` : 'Working sets';
  const visible = expanded ? split?.breakdown ?? [] : split?.breakdown.slice(0, 3) ?? [];
  const darkTheme = colors.statusBar === 'light';
  const chartGroups = period?.chart ? period.chart.breakdown.map((group, index) => {
    const baseHue = muscleHues.get(group.name.toLowerCase()) ?? (260 + index * 137.5) % 360;
    const hue = pop && baseHue > 219 && baseHue < 330 ? (baseHue < 260 ? 167 : 355) : baseHue;
    return { ...group, color: `hsl(${hue}, 72%, ${darkTheme ? 70 : 32}%)` };
  }) : [];
  const chartColors = new Map(chartGroups.map(({ name, color }) => [name.toLowerCase(), color]));

  return (
    <View style={styles.muscleCard}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.muscleTitle}>{period ? 'Share of working sets' : 'Muscle split'}</Text>
        {period ? (
          <MotionPressable accessibilityRole="button" accessibilityLabel={`Muscle split range, ${rangeLabel}`}
            accessibilityState={{ expanded: choosing }} style={styles.muscleFilter}
            pressCorners={[24, 12]} onPress={() => setChoosing((open) => !open)}>
            <Text style={styles.accent}>{rangeLabel}</Text>
            <MaterialCommunityIcons name={choosing ? 'chevron-up' : 'chevron-down'} size={19} color={colors.primary} accessible={false} />
          </MotionPressable>
        ) : <Text style={styles.muscleMeta}>{setCount}</Text>}
      </View>
      {period && (
        <>
          <Disclosure open={choosing}>
            <View style={styles.muscleMenu}>
              {muscleRanges.map(({ id, label }) => (
                <MotionPressable key={id} accessibilityRole="button" accessibilityLabel={`Show muscle split for ${label}`}
                  accessibilityState={{ selected: id === period.range }}
                  style={[styles.muscleOption, id === period.range && styles.muscleOptionSelected]}
                  pressCorners={[id === period.range ? 24 : 12, 8]} onPress={() => {
                    setChoosing(false);
                    if (id !== period.range) { setExpanded(false); period.onRange(id); }
                  }}>
                  <Text style={styles.accent}>{label}</Text>
                  {id === period.range && <MaterialCommunityIcons name="check" size={19} color={colors.primary} accessible={false} />}
                </MotionPressable>
              ))}
              <MotionPressable accessibilityRole="button" accessibilityState={{ selected: period.range === 'custom' }}
                style={[styles.muscleOption, period.range === 'custom' && styles.muscleOptionSelected]}
                pressCorners={[period.range === 'custom' ? 24 : 12, 8]} onPress={() => {
                  setChoosing(false);
                  setEditingDates(true);
                }}>
                <Text style={styles.accent}>Custom range…</Text>
                <MaterialCommunityIcons name={period.range === 'custom' ? 'check' : 'calendar-range-outline'}
                  size={19} color={colors.primary} accessible={false} />
              </MotionPressable>
            </View>
          </Disclosure>
          <Text style={styles.muscleMeta} accessibilityLiveRegion="polite">{period.start === period.end ? format.format(dateForDay(period.end))
            : `${format.format(dateForDay(period.start))} – ${format.format(dateForDay(period.end))}`}</Text>
          {editingDates && <MuscleDateRangeSheet today={period.today} initial={period.range === 'custom' ? period : undefined}
            onClose={() => setEditingDates(false)} onApply={(range) => {
              setEditingDates(false);
              period.onRange(range);
            }} />}
        </>
      )}
      {!split ? error ? (
        <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.status}>
          <Text style={styles.accent}>Couldn’t load muscle split. Tap to retry.</Text>
        </MotionPressable>
      ) : (
        <View accessibilityLiveRegion="polite" style={styles.status}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muscleMeta}>Loading muscle split…</Text>
        </View>
      )
        : !split.total ? <Text style={styles.muscleMeta}>No working sets in this period.</Text>
        : (
          period ? (
            <View style={styles.muscleResults}>
              <Reveal change={periodKey} distance={12} springFade style={styles.chartReveal}>
                <MuscleDonut groups={chartGroups} total={split.total} />
              </Reveal>
              <MuscleBreakdown key={periodKey} groups={split.breakdown} chartColors={chartColors} />
            </View>
          ) : (
            <Reveal change="day" distance={6} style={styles.muscleResults}>
              <View style={styles.muscleTrack} aria-hidden accessibilityElementsHidden>
                {split.breakdown.map(({ name, sets }, index) => (
                  <View key={name} style={{ flex: sets, backgroundColor: muscleColors[index % muscleColors.length] }} />
                ))}
              </View>
              {visible.map(({ name, sets, percent }, index) => (
                <View key={name} style={styles.muscleRow}>
                  <View style={[styles.muscleDot, { backgroundColor: muscleColors[index % muscleColors.length] }]} aria-hidden />
                  <Text style={styles.muscleName}>{name}</Text>
                  <Text style={styles.muscleMeta}>{setLabel(sets)}</Text>
                  <Text style={styles.musclePercent}>{percent}%</Text>
                </View>
              ))}
              {split.breakdown.length > 3 && (
                <MotionPressable accessibilityRole="button" accessibilityState={{ expanded }} style={styles.muscleMore}
                  onPress={() => setExpanded((open) => !open)}>
                  <Text style={styles.accent}>{expanded ? 'Show fewer muscles' : `Show ${split.breakdown.length - 3} more`}</Text>
                  <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} color={colors.primary} size={21} accessible={false} />
                </MotionPressable>
              )}
            </Reveal>
          )
        )}
    </View>
  );
}

function TrainingSummary({ split, comparison, range, periodKey }: {
  split: MuscleSplit;
  comparison: { data?: string; error: boolean; retry: () => void };
  range: Period['range'];
  periodKey: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [first, second] = split.breakdown;
  const even = split.breakdown.length > 1 && split.breakdown.every(({ sets }) => sets === first.sets);
  const top = split.breakdown.length > 2 && second ? [first, second] : [first];
  const percent = Math.round(top.reduce((total, item) => total + item.sets, 0) / split.total * 100);
  const concentration = even ? `Your sets were evenly split across ${split.breakdown.length} muscle groups.`
    : `${top.map(({ name }) => name).join(' and ')} accounted for ${percent}% of your working sets.`;
  const rangeLabel = range === 'custom' ? 'Custom range' : muscleRanges.find(({ id }) => id === range)?.label;

  return (
    <Reveal change={periodKey} distance={8} style={styles.report}>
      <View style={styles.reportHeading}>
        <MaterialCommunityIcons name="chart-box-outline" size={22} color={colors.onSecondaryContainer} accessible={false} />
        <Text accessibilityRole="header" style={styles.reportTitle}>Training summary</Text>
      </View>
      <Text style={styles.reportMeta}>{range === 'today' ? rangeLabel : `${rangeLabel} vs. the preceding period`}</Text>
      <Text style={styles.reportText}>{concentration}</Text>
      {range !== 'today' && (
        <>
          {comparison.error ? (
            <MotionPressable accessibilityRole="button" onPress={comparison.retry} style={styles.status}>
              <Text style={styles.accent}>Retry comparison</Text>
            </MotionPressable>
          ) : comparison.data ? (
            <Text style={styles.reportText}>{comparison.data}</Text>
          ) : (
            <View accessibilityLiveRegion="polite" style={styles.reportHeading}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.reportMeta}>Loading comparison…</Text>
            </View>
          )}
        </>
      )}
    </Reveal>
  );
}

export function MuscleSplitScreen({ catalog, revision }: { catalog: Exercise[]; revision: number }) {
  const { range, onRange, start, end, today, result, comparison } = useMuscleSplitViewModel(revision);
  const split = result.data && muscleSetBreakdown(result.data, catalog);
  const chart = result.data && muscleSetBreakdown(result.data, catalog, { splitLegs: true });
  const baseline = comparison.data && muscleSetBreakdown(comparison.data, catalog, { splitLegs: true });
  const change = chart && baseline && largestMuscleShareChange(chart, baseline);
  let changeText: string | undefined;
  if (baseline && !baseline.total) changeText = 'No working sets in the preceding period.';
  else if (change) {
    const amount = Math.abs(change.points);
    changeText = amount
      ? `${change.name} had the biggest shift, ${change.points > 0 ? 'up' : 'down'} ${amount} percentage ${amount === 1 ? 'point' : 'points'}.`
      : 'Your muscle-group shares were about the same.';
  }

  return (
    <>
      <MuscleSplitCard split={split} period={{ start, end, today, range, onRange, chart }} error={result.error} onRetry={result.retry} />
      {!!chart?.total && <TrainingSummary split={chart} comparison={{ ...comparison, data: changeText }}
        range={range} periodKey={`${range}/${start}/${end}`} />}
    </>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth }) => StyleSheet.create({
  report: { gap: 8, borderRadius: 22, padding: 14, backgroundColor: colors.secondaryContainer, boxShadow: depth.compact },
  reportHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reportTitle: { color: colors.onSecondaryContainer, fontSize: 18, fontWeight: '800', flexShrink: 1, ...display },
  reportText: { color: colors.onSecondaryContainer, fontSize: 14, lineHeight: 20 },
  reportMeta: { color: colors.onSecondaryContainer, fontSize: 13, fontWeight: '700' },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  accent: { color: colors.primary, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  status: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  muscleCard: { gap: 7, borderRadius: 22, padding: 13, backgroundColor: colors.primaryContainer, boxShadow: depth.compact },
  muscleFilter: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, paddingHorizontal: 12, backgroundColor: colors.surface },
  muscleMenu: { backgroundColor: colors.surface, padding: 4, gap: 2, borderRadius: 16, boxShadow: depth.recessed },
  muscleOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  muscleOptionSelected: { backgroundColor: colors.primaryContainer },
  muscleResults: { gap: 7 },
  muscleTitle: { color: colors.onPrimaryContainer, fontSize: 17, fontWeight: '800', ...display },
  muscleMeta: { color: colors.onSurfaceVariant, fontSize: 13 },
  chartReveal: { marginVertical: 8 },
  donut: { width: '100%', maxWidth: 480, alignSelf: 'center', ...(Platform.OS !== 'web' && { direction: 'ltr' as const }) },
  donutCenter: { position: 'absolute', justifyContent: 'center', alignItems: 'center', gap: 2 },
  donutValue: { color: colors.onPrimaryContainer, fontWeight: '900', fontVariant: ['tabular-nums'] },
  donutLabel: { color: colors.onPrimaryContainer, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  sliceLabel: { position: 'absolute', justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primaryContainer },
  sliceName: { color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '800', includeFontPadding: false, textAlign: 'center' },
  sliceNameCompact: { fontSize: 11 },
  sliceShare: { color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '600', includeFontPadding: false, fontVariant: ['tabular-nums'] },
  muscleTrack: { height: 10, flexDirection: 'row', marginVertical: 3, borderRadius: 5, overflow: 'hidden' },
  breakdown: { gap: 8 },
  muscleGroupCard: { borderRadius: 16, backgroundColor: colors.surface, boxShadow: depth.compact },
  muscleGroupClip: { borderRadius: 16, overflow: 'hidden' },
  muscleGroup: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8 },
  muscleGroupOpen: { backgroundColor: colors.surfaceHigh },
  muscleGroupPressed: { backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  noDisclosure: { width: 20 },
  surfaceText: { color: colors.onSurface },
  subgroupDisclosure: { paddingHorizontal: 12, paddingBottom: 12, backgroundColor: colors.surfaceHigh },
  subgroups: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed },
  subgroupTitle: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '700' },
  subgroup: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  subgroupName: { flexGrow: 1, flexShrink: 1 },
  subgroupPercent: { minWidth: 42, textAlign: 'right', fontVariant: ['tabular-nums'] },
  muscleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  muscleDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: colors.outline },
  muscleName: { flexGrow: 1, flexShrink: 1, color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '700' },
  musclePercent: { minWidth: 42, textAlign: 'right', color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  muscleMore: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
}));
