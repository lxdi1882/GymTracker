import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import type { Exercise } from '../exercises';
import { dateForDay, largestMuscleShareChange, muscleRanges, muscleSetBreakdown, type MuscleRange } from '../history';
import { Disclosure, MotionPressable, Reveal } from '../motion';
import { colors, depth } from '../theme';
import { useMuscleSplitViewModel } from '../view-models/use-history-view-model';

type MuscleSplit = ReturnType<typeof muscleSetBreakdown>;
const muscleColors = [
  colors.primary, colors.secondaryContainer, colors.tertiaryContainer, colors.chartGrid,
  colors.error, colors.onSecondaryContainer, colors.outline,
];

const muscleDateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const muscleYearFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

const donutRadius = 83;
const donutLength = 2 * Math.PI * donutRadius;

function MuscleDonut({ split }: { split: MuscleSplit }) {
  const [top] = split.breakdown;
  let offset = 0;
  return (
    <View style={styles.donut} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
        <Circle cx={100} cy={100} r={donutRadius} stroke={muscleColors[0]} strokeWidth={24} fill="none" />
        <G rotation={-90} origin="100, 100">
          {split.breakdown.map(({ name, sets }, index) => {
            const start = offset;
            const length = sets / split.total * donutLength;
            offset += length;
            if (index === 0) return null;
            return <Circle key={name} cx={100} cy={100} r={donutRadius} stroke={muscleColors[index % muscleColors.length]}
              strokeWidth={24} strokeDasharray={[length, donutLength]} strokeDashoffset={-start} fill="none" />;
          })}
        </G>
      </Svg>
      <Text style={styles.donutValue} maxFontSizeMultiplier={1.25}>{top.percent}%</Text>
      <Text style={styles.donutLabel} numberOfLines={2} maxFontSizeMultiplier={1.25}>{top.name}</Text>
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
  const [expanded, setExpanded] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const rangeLabel = muscleRanges.find(({ id }) => id === period?.range)?.label;
  const format = period && period.start.slice(0, 4) !== period.today.slice(0, 4) ? muscleYearFormat : muscleDateFormat;
  const setCount = split ? `${split.total} working ${split.total === 1 ? 'set' : 'sets'}` : 'Working sets';
  const visible = period || expanded ? split?.breakdown ?? [] : split?.breakdown.slice(0, 3) ?? [];

  return (
    <View style={styles.muscleCard}>
      <View style={styles.heading}>
        <Text accessibilityRole={period ? undefined : 'header'} style={styles.muscleTitle}>{period ? setCount : 'Muscle split'}</Text>
        {period ? (
          <MotionPressable accessibilityRole="button" accessibilityLabel={`Muscle split range, ${rangeLabel}`}
            accessibilityState={{ expanded: choosing }} style={styles.muscleFilter} onPress={() => setChoosing(!choosing)}>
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
                  style={[styles.muscleOption, id === period.range && styles.muscleOptionSelected]} onPress={() => {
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
          <Reveal change={period?.range ?? 'day'} distance={6} style={styles.muscleResults}>
            {period ? <MuscleDonut split={split} /> : (
              <View style={styles.muscleTrack} aria-hidden accessibilityElementsHidden>
                {split.breakdown.map(({ name, sets }, index) => (
                  <View key={name} style={{ flex: sets, backgroundColor: muscleColors[index % muscleColors.length] }} />
                ))}
              </View>
            )}
            {visible.map(({ name, sets, percent, subgroups }, index) => (
              <View key={name} style={period ? styles.muscleGroup : undefined}>
                <View style={styles.muscleRow}>
                  <View style={[styles.muscleDot, { backgroundColor: muscleColors[index % muscleColors.length] }]} aria-hidden />
                  <Text style={styles.muscleName}>{name}</Text>
                  <Text style={styles.muscleMeta}>{sets} {sets === 1 ? 'set' : 'sets'}</Text>
                  <Text style={styles.musclePercent}>{percent}%</Text>
                </View>
                {period && subgroups.map((subgroup) => (
                  <View key={subgroup.name} style={styles.subgroup} accessible
                    accessibilityLabel={`${subgroup.name}, ${subgroup.sets} ${subgroup.sets === 1 ? 'set' : 'sets'}, ${subgroup.percent}% of ${name}`}>
                    <Text style={[styles.muscleMeta, styles.subgroupName]}>{subgroup.name}</Text>
                    <Text style={styles.muscleMeta}>{subgroup.sets} {subgroup.sets === 1 ? 'set' : 'sets'}</Text>
                    <Text style={[styles.muscleMeta, styles.subgroupPercent]}>{subgroup.percent}%</Text>
                  </View>
                ))}
              </View>
            ))}
            {period && <Text style={styles.muscleMeta}>Subgroup percentages show each share of its parent group.</Text>}
            {!period && split.breakdown.length > 3 && (
              <MotionPressable accessibilityRole="button" accessibilityState={{ expanded }} style={styles.muscleMore}
                onPress={() => setExpanded((open) => !open)}>
                <Text style={styles.accent}>{expanded ? 'Show fewer muscles' : `Show ${split.breakdown.length - 3} more`}</Text>
                <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} color={colors.primary} size={21} accessible={false} />
              </MotionPressable>
            )}
          </Reveal>
        )}
    </View>
  );
}

function TrainingSummary({ split, previous, comparison, range }: {
  split: MuscleSplit;
  previous: { start: string; end: string };
  comparison: { data?: string; error: boolean; retry: () => void };
  range: MuscleRange;
}) {
  const [first, second] = split.breakdown;
  const even = split.breakdown.length > 1 && split.breakdown.every(({ sets }) => sets === first.sets);
  const top = split.breakdown.length > 2 && second ? [first, second] : [first];
  const percent = Math.round(top.reduce((total, item) => total + item.sets, 0) / split.total * 100);
  const concentration = even ? `Your sets were evenly split across ${split.breakdown.length} muscle groups.`
    : `${top.map(({ name }) => name).join(' and ')} accounted for ${percent}% of your working sets.`;
  const format = previous.start.slice(0, 4) === previous.end.slice(0, 4) && range !== 'year' ? muscleDateFormat : muscleYearFormat;
  const baseline = `${format.format(dateForDay(previous.start))} – ${format.format(dateForDay(previous.end))}`;

  return (
    <Reveal change={range} distance={8} style={styles.report}>
      <View style={styles.reportHeading}>
        <MaterialCommunityIcons name="chart-box-outline" size={22} color={colors.onSecondaryContainer} accessible={false} />
        <Text accessibilityRole="header" style={styles.reportTitle}>Training summary</Text>
      </View>
      <Text style={styles.reportText}>{concentration}</Text>
      {range !== 'today' && (
        <>
          <Text style={styles.reportMeta}>Compared with {baseline}</Text>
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
  const { range, onRange, start, today, result, previous, comparison } = useMuscleSplitViewModel(revision);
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
      {!!split?.total && <TrainingSummary split={split} previous={previous} comparison={{ ...comparison, data: changeText }} range={range} />}
    </>
  );
}

const styles = StyleSheet.create({
  report: { gap: 8, borderRadius: 22, padding: 14, backgroundColor: colors.secondaryContainer, boxShadow: depth.compact },
  reportHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reportTitle: { color: colors.onSecondaryContainer, fontSize: 18, fontWeight: '800', flexShrink: 1 },
  reportText: { color: colors.onSecondaryContainer, fontSize: 14, lineHeight: 20 },
  reportMeta: { color: colors.onSecondaryContainer, fontSize: 13, fontWeight: '700' },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  accent: { color: colors.primary, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  status: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  muscleCard: { gap: 7, borderRadius: 22, padding: 13, backgroundColor: colors.primaryContainer, boxShadow: depth.compact },
  muscleFilter: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 9, borderRadius: 22, backgroundColor: colors.surface },
  muscleMenu: { backgroundColor: colors.surface, padding: 4, gap: 2, borderRadius: 16, boxShadow: depth.recessed },
  muscleOption: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, borderRadius: 14 },
  muscleOptionSelected: { backgroundColor: colors.primaryContainer },
  muscleResults: { gap: 7 },
  muscleTitle: { color: colors.onPrimaryContainer, fontSize: 17, fontWeight: '800' },
  muscleMeta: { color: colors.onSurfaceVariant, fontSize: 13 },
  donut: { width: '100%', maxWidth: 204, aspectRatio: 1, alignSelf: 'center', justifyContent: 'center',
    alignItems: 'center', marginVertical: 8, paddingHorizontal: 45, gap: 2 },
  donutValue: { color: colors.onPrimaryContainer, fontSize: 36, fontWeight: '900', fontVariant: ['tabular-nums'] },
  donutLabel: { color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  muscleTrack: { height: 10, flexDirection: 'row', marginVertical: 3, borderRadius: 5, overflow: 'hidden' },
  muscleGroup: { paddingVertical: 4, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
  subgroup: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 7, paddingStart: 16 },
  subgroupName: { flexGrow: 1, flexShrink: 1 },
  subgroupPercent: { minWidth: 42, textAlign: 'right', fontVariant: ['tabular-nums'] },
  muscleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  muscleDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: colors.outline },
  muscleName: { flexGrow: 1, color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '700' },
  musclePercent: { minWidth: 42, textAlign: 'right', color: colors.onPrimaryContainer, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  muscleMore: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
});
