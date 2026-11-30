import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import type { Exercise } from '../exercises';
import { dateForDay, largestMuscleShareChange, muscleRanges, muscleRegionBreakdown, muscleSetBreakdown, type MuscleRange } from '../history';
import { Disclosure, MotionPressable, Reveal } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import { useMuscleSplitViewModel } from '../view-models/use-history-view-model';

type MuscleSplit = ReturnType<typeof muscleSetBreakdown>;

const muscleDateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const muscleYearFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

function setLabel(sets: number) {
  return `${sets.toLocaleString()} ${sets === 1 ? 'set' : 'sets'}`;
}

function MuscleDonut({ split }: { split: MuscleSplit }) {
  const { colors } = useTheme();
  const regionColors = {
    Upper: colors.primary,
    Lower: colors.onSecondaryContainer,
    Core: colors.onTertiaryContainer,
    Other: colors.onSurfaceVariant,
  };
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(fontScale, 2);
  const band = Math.ceil(59 * scale) + 12;
  const diameter = Math.max(0, width - 24);
  const height = diameter + band * 2;
  const cx = width / 2;
  const cy = height / 2;
  const strokeWidth = Math.min(38, diameter * 0.12);
  const radius = (diameter - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const regions = muscleRegionBreakdown(split);
  const wholeRing = regions.length === 1;
  const gap = wholeRing ? 0 : Math.min(5, ...regions.map(({ sets }) => sets / split.total * circumference / 3));
  let angle = 55;
  const slices = regions.map(({ name, sets, percent }) => {
    const sweep = sets / split.total * 360;
    const start = angle;
    const midpoint = (start + sweep / 2) * Math.PI / 180;
    angle += sweep;
    return {
      name,
      sets,
      start,
      length: sweep / 360 * circumference,
      share: percent === 0 ? '<1%' : percent === 100 && !wholeRing ? '>99%' : `${percent}%`,
      x: cx + (diameter / 2 + 3) * Math.cos(midpoint),
      y: cy + (diameter / 2 + 3) * Math.sin(midpoint),
    };
  });
  const callouts = [true, false].flatMap((above) => {
    const side = slices.filter(({ y }) => (y < cy) === above).sort((a, b) => a.x - b.x);
    if (!side.length) return [];
    const labelWidth = Math.min(126 * scale, (width - 16 - 8 * (side.length - 1)) / side.length);
    const lineY = above ? Math.ceil(19 * scale) : height - Math.ceil(38 * scale);
    const elbowY = above ? band - 6 : height - band + 6;
    const laneY = lineY + (above ? Math.ceil(36 * scale) + 4 : -Math.ceil(18 * scale) - 4);
    let minX = 8 + labelWidth / 2;
    return side.map((slice, index) => {
      const spacing = labelWidth + 8;
      const maxX = width - 8 - labelWidth / 2 - (side.length - index - 1) * spacing;
      const labelX = Math.max(minX, Math.min(slice.x, maxX));
      minX = labelX + spacing;
      return { ...slice, labelX, labelWidth, lineY, elbowY, laneY };
    });
  });
  const shares = slices.map(({ name, share, sets }) => `${name} ${share}, ${setLabel(sets)}`).join('. ');
  const dialLabel = `${split.total.toLocaleString()} working ${split.total === 1 ? 'set' : 'sets'}. ${shares}.`;

  return (
    <View style={styles.donut} accessible accessibilityRole="image" accessibilityLabel={dialLabel}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      <View style={[styles.donutSpace, { marginVertical: band }]} aria-hidden />
      {diameter > 0 && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            {slices.map(({ name, start, length }) => (
              <Circle key={name} cx={cx} cy={cy} r={radius} stroke={regionColors[name]} strokeWidth={strokeWidth}
                strokeDasharray={wholeRing ? undefined : [length - gap, circumference]}
                rotation={wholeRing ? 0 : start + gap / circumference * 180} origin={`${cx}, ${cy}`} fill="none" />
            ))}
            {callouts.map(({ name, x, y, labelX, labelWidth, elbowY, laneY, lineY }) => {
              const edge = labelX + labelWidth / 2;
              const lane = edge + 4;
              return <Polyline key={name} points={`${x},${y} ${x},${elbowY} ${lane},${laneY} ${lane},${lineY} ${edge},${lineY}`}
                stroke={colors.onPrimaryContainer} strokeWidth={1.5} strokeLinejoin="round" fill="none" />;
            })}
          </Svg>
          <View style={[styles.donutCenter, { top: band, height: diameter, left: strokeWidth + 24, right: strokeWidth + 24 }]}>
            <Text style={styles.donutValue} adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={2}>
              {split.total.toLocaleString()}
            </Text>
            <Text style={styles.donutLabel} maxFontSizeMultiplier={2}>{split.total === 1 ? 'Working set' : 'Working sets'}</Text>
          </View>
          {callouts.map(({ name, labelX, labelWidth, lineY, share, sets }) => (
            <View key={name} style={[styles.donutCallout, { left: labelX - labelWidth / 2, width: labelWidth }]}>
              <Text style={[styles.calloutName, { bottom: height - lineY + 3 }]} maxFontSizeMultiplier={2}>{name}</Text>
              <View style={[styles.calloutRule, { top: lineY - 0.75 }]} />
              <View style={[styles.calloutValues, { top: lineY + 3 }]}>
                <Text style={styles.calloutShare} maxFontSizeMultiplier={2}>{share}</Text>
                <Text style={styles.calloutCount} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={2}>{setLabel(sets)}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function MuscleBreakdown({ groups }: { groups: MuscleSplit['breakdown'] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <View style={styles.breakdown}>
      <Text accessibilityRole="header" style={styles.muscleTitle}>By muscle group</Text>
      {groups.map(({ name, sets, percent, subgroups }) => {
        const open = expanded === name;
        return (
          <View key={name} style={styles.muscleGroupCard}>
            <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: open }}
              accessibilityLabel={`${name}, ${setLabel(sets)}, ${percent}% of working sets`}
              style={[styles.muscleRow, styles.muscleGroup]}
              pressCorners={[16, 8]}
              pressFill={[colors.surface, colors.surfaceHigh]}
              onPress={() => setExpanded((current) => current === name ? null : name)}>
              <Text style={[styles.muscleName, styles.surfaceText]}>{name}</Text>
              <Text style={styles.muscleMeta}>{setLabel(sets)}</Text>
              <Text style={[styles.musclePercent, styles.surfaceText]}>{percent}%</Text>
              <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.primary} accessible={false} />
            </MotionPressable>
            <Disclosure open={open}>
              <View style={styles.subgroupDisclosure}>
                <View style={styles.subgroupDivider} aria-hidden />
                <View style={styles.subgroups}>
                  <Text style={styles.subgroupTitle}>Share of {name}</Text>
                  {subgroups.map((subgroup) => (
                    <View key={subgroup.name} style={styles.subgroup} accessible
                      accessibilityLabel={`${subgroup.name}, ${setLabel(subgroup.sets)}, ${subgroup.percent}% of ${name}`}>
                      <Text style={[styles.muscleMeta, styles.surfaceText, styles.subgroupName]}>{subgroup.name}</Text>
                      <Text style={styles.muscleMeta}>{setLabel(subgroup.sets)}</Text>
                      <Text style={[styles.muscleMeta, styles.surfaceText, styles.subgroupPercent]}>{subgroup.percent}%</Text>
                    </View>
                  ))}
                </View>
              </View>
            </Disclosure>
          </View>
        );
      })}
    </View>
  );
}

type Period = { start: string; today: string; range: MuscleRange; onRange: (range: MuscleRange) => void };

export function MuscleSplitCard({ split, period, error = false, onRetry }: {
  split?: MuscleSplit;
  period?: Period;
  error?: boolean;
  onRetry?: () => void;
}) {
  const { colors } = useTheme();
  const muscleColors = [
    colors.primary, colors.secondaryContainer, colors.tertiaryContainer, colors.chartGrid,
    colors.error, colors.onSecondaryContainer, colors.outline,
  ];
  const styles = useStyles();
  const [expanded, setExpanded] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const rangeLabel = muscleRanges.find(({ id }) => id === period?.range)?.label;
  const format = period && period.start.slice(0, 4) !== period.today.slice(0, 4) ? muscleYearFormat : muscleDateFormat;
  const setCount = split ? `${split.total} working ${split.total === 1 ? 'set' : 'sets'}` : 'Working sets';
  const visible = expanded ? split?.breakdown ?? [] : split?.breakdown.slice(0, 3) ?? [];

  return (
    <View style={styles.muscleCard}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.muscleTitle}>{period ? 'Set distribution' : 'Muscle split'}</Text>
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
            </View>
          </Disclosure>
          <Text style={styles.muscleMeta}>{period.range === 'today' ? format.format(dateForDay(period.today))
            : `${format.format(dateForDay(period.start))} – ${format.format(dateForDay(period.today))}`}</Text>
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
              <Reveal change={period.range} distance={12} style={styles.chartReveal}>
                <MuscleDonut split={split} />
              </Reveal>
              <MuscleBreakdown key={period.range} groups={split.breakdown} />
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

function TrainingSummary({ split, comparison, range }: {
  split: MuscleSplit;
  comparison: { data?: string; error: boolean; retry: () => void };
  range: MuscleRange;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [first, second] = split.breakdown;
  const even = split.breakdown.length > 1 && split.breakdown.every(({ sets }) => sets === first.sets);
  const top = split.breakdown.length > 2 && second ? [first, second] : [first];
  const percent = Math.round(top.reduce((total, item) => total + item.sets, 0) / split.total * 100);
  const concentration = even ? `Your sets were evenly split across ${split.breakdown.length} muscle groups.`
    : `${top.map(({ name }) => name).join(' and ')} accounted for ${percent}% of your working sets.`;
  const rangeLabel = muscleRanges.find(({ id }) => id === range)?.label;

  return (
    <Reveal change={range} distance={8} style={styles.report}>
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
  const { range, onRange, start, today, result, comparison } = useMuscleSplitViewModel(revision);
  const split = result.data && muscleSetBreakdown(result.data, catalog);
  const baseline = comparison.data && muscleSetBreakdown(comparison.data, catalog);
  const change = split && baseline && largestMuscleShareChange(split, baseline);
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
      <MuscleSplitCard split={split} period={{ start, today, range, onRange }} error={result.error} onRetry={result.retry} />
      {!!split?.total && <TrainingSummary split={split} comparison={{ ...comparison, data: changeText }} range={range} />}
    </>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  report: { gap: 8, borderRadius: 22, padding: 14, backgroundColor: colors.secondaryContainer, boxShadow: depth.compact },
  reportHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reportTitle: { color: colors.onSecondaryContainer, fontSize: 18, fontWeight: '800', flexShrink: 1 },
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
  muscleTitle: { color: colors.onPrimaryContainer, fontSize: 17, fontWeight: '800' },
  muscleMeta: { color: colors.onSurfaceVariant, fontSize: 13 },
  chartReveal: { marginVertical: 8 },
  donut: { width: '100%', maxWidth: 380, alignSelf: 'center', direction: 'ltr' },
  donutSpace: { marginHorizontal: 12, aspectRatio: 1 },
  donutCenter: { position: 'absolute', justifyContent: 'center', alignItems: 'center', gap: 4 },
  donutValue: { color: colors.onPrimaryContainer, fontSize: 44, fontWeight: '900', fontVariant: ['tabular-nums'] },
  donutLabel: { color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  donutCallout: { position: 'absolute', top: 0, bottom: 0 },
  calloutRule: { position: 'absolute', width: '100%', height: 1.5, backgroundColor: colors.onPrimaryContainer },
  calloutName: { position: 'absolute', width: '100%', color: colors.onPrimaryContainer, fontSize: 13, fontWeight: '700', textAlign: 'center', includeFontPadding: false },
  calloutValues: { position: 'absolute', width: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline', columnGap: 6, rowGap: 1 },
  calloutShare: { color: colors.onPrimaryContainer, fontSize: 15, fontWeight: '900', includeFontPadding: false, fontVariant: ['tabular-nums'] },
  calloutCount: { maxWidth: '100%', color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '700', includeFontPadding: false, fontVariant: ['tabular-nums'] },
  muscleTrack: { height: 10, flexDirection: 'row', marginVertical: 3, borderRadius: 5, overflow: 'hidden' },
  breakdown: { gap: 8 },
  muscleGroupCard: { borderRadius: 16, backgroundColor: colors.surface, boxShadow: depth.compact },
  muscleGroup: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8 },
  surfaceText: { color: colors.onSurface },
  subgroupDisclosure: { gap: 8, paddingHorizontal: 8, paddingBottom: 8 },
  subgroupDivider: { marginHorizontal: 4, height: StyleSheet.hairlineWidth, backgroundColor: colors.outlineVariant },
  subgroups: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed },
  subgroupTitle: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '700' },
  subgroup: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 },
  subgroupName: { flexGrow: 1, flexShrink: 1 },
  subgroupPercent: { minWidth: 42, textAlign: 'right', fontVariant: ['tabular-nums'] },
  muscleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  muscleDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: colors.outline },
  muscleName: { flexGrow: 1, flexShrink: 1, color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '700' },
  musclePercent: { minWidth: 42, textAlign: 'right', color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  muscleMore: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
}));
