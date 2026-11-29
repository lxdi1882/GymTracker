import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Disclosure, MotionPressable, Reveal } from '../motion';
import { dateForDay } from '../history';
import { formatPoints, gainLabel } from '../ranking';
import { liftStrengthRank, rankedLoad } from '../strength-rank';
import { colors, depth } from '../theme';
import { loadStrengthProgress } from '../workout-storage';

type Progress = Awaited<ReturnType<typeof loadStrengthProgress>>;

const dateLabel = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function Staircase({ history }: { history: Progress['history'] }) {
  const [day, setDay] = useState<string>();
  if (history.length < 2) return <Text style={styles.caption}>Log ranked lifts on two days to see your PP trend.</Text>;
  const lastIndex = history.length - 1;
  const start = Date.parse(history[0].day);
  const end = Date.parse(history[lastIndex].day);
  const max = history[lastIndex].pp;
  const index = day ? history.findIndex((point) => point.day === day) : -1;
  const selected = index < 0 ? lastIndex : index;
  const point = history[selected];
  const gain = point.pp - (history[selected - 1]?.pp ?? 0);
  const x = (value: string) => 5 + 290 * (Date.parse(value) - start) / (end - start);
  const y = (pp: number) => 67 - 61 * pp / max;
  const path = `M 5 ${y(history[0].pp)} ${history.slice(1).map(({ day, pp }) => `H ${x(day)} V ${y(pp)}`).join(' ')}`;

  return (
    <View>
      <View accessible accessibilityLabel={`Career PP grew from ${formatPoints(history[0].pp)} to ${formatPoints(max)} across ${history.length} ranked days`}>
        <Svg width="100%" height={74} viewBox="0 0 300 74" preserveAspectRatio="none" aria-hidden>
          <Path d={path} fill="none" stroke={colors.secondaryContainer} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={x(point.day)} cy={y(point.pp)} r={4} fill={colors.chartInk} />
        </Svg>
      </View>
      <View style={styles.row}>
        <MotionPressable accessibilityRole="button" accessibilityLabel="Previous ranked day" disabled={selected === 0}
          onPress={() => setDay(history[selected - 1].day)} style={styles.chartButton}>
          <MaterialCommunityIcons name="chevron-left" size={23} color={colors.chartInk} accessible={false} />
        </MotionPressable>
        <Text style={styles.caption} accessibilityLiveRegion="polite">
          {dateLabel.format(dateForDay(point.day))} · {gain > 1e-9 ? gainLabel(gain) : '0 PP gained'}
        </Text>
        <MotionPressable accessibilityRole="button" accessibilityLabel="Next ranked day" disabled={selected === lastIndex}
          onPress={() => setDay(history[selected + 1].day)} style={styles.chartButton}>
          <MaterialCommunityIcons name="chevron-right" size={23} color={colors.chartInk} accessible={false} />
        </MotionPressable>
      </View>
    </View>
  );
}

export function StrengthRankPreview({ exerciseId, exerciseName, revision }: { exerciseId: string; exerciseName: string; revision: number }) {
  const [open, setOpen] = useState(false);
  const [progress, setProgress] = useState<Progress | null>();
  const [attempt, retry] = useState(0);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void loadStrengthProgress().then((value) => {
      if (active) setProgress(value);
    }).catch(() => {
      if (active) setProgress(null);
    });
    return () => { active = false; };
  }, [open, revision, attempt]);

  const estimate = progress?.liftBests[exerciseId];
  const lift = estimate === undefined ? null : liftStrengthRank(exerciseId, estimate);

  return (
    <View style={styles.card}>
      <MotionPressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)} style={styles.row}>
        <View style={styles.heading}>
          <Text style={styles.title}>Strength ranks</Text>
        </View>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={23} color={colors.chartInk} accessible={false} />
      </MotionPressable>
      <Disclosure open={open}>
        <View style={styles.details}>
          {progress ? (
            <Reveal change={progress.pp} style={styles.details}>
              <View style={styles.row}>
                <View style={styles.heading}><Text style={styles.caption}>Career PP</Text><Text style={styles.total}>{formatPoints(progress.pp)}</Text></View>
                <Text style={styles.badge} accessibilityLabel={`Overall rank ${progress.rank}`}>{progress.rank}</Text>
              </View>
              <Staircase history={progress.history} />
              <View style={styles.lift}>
                <Text style={styles.title}>{exerciseName} · {lift?.name ?? 'Unranked'}</Text>
                {lift?.next && lift.nextEstimateKg !== null && (
                  <Text style={styles.caption}>{formatPoints(lift.nextEstimateKg)} kg estimated max for {lift.next.name}</Text>
                )}
                {!lift && rankedLoad(exerciseId) === 'bodyweight-plus-added' && (
                  <Text style={styles.caption}>Include bodyweight when logging this lift to earn a rank.</Text>
                )}
              </View>
              {progress.groups.filter(({ pp }) => pp > 0).map(({ name, pp }) => (
                <View key={name} style={styles.row}>
                  <Text style={styles.caption}>{name}</Text><Text style={styles.title}>{formatPoints(pp)} PP</Text>
                </View>
              ))}
            </Reveal>
          ) : progress === null ? (
            <MotionPressable accessibilityRole="button" onPress={() => retry(attempt + 1)} style={styles.row}>
              <Text style={styles.title}>Retry strength ranks</Text>
            </MotionPressable>
          ) : <Text style={styles.caption}>Loading strength ranks…</Text>}
        </View>
      </Disclosure>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.chartSurface, borderRadius: 25, paddingHorizontal: 15, paddingVertical: 9, boxShadow: depth.compact },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 8 },
  chartButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { flexShrink: 1, gap: 2 },
  title: { color: colors.chartInk, fontSize: 16, fontWeight: '800' },
  caption: { color: colors.chartLine, fontSize: 13, fontWeight: '600' },
  total: { color: colors.chartInk, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  badge: { borderRadius: 30, paddingVertical: 7, paddingHorizontal: 10, color: colors.onSecondaryContainer, backgroundColor: colors.secondaryContainer, fontWeight: '800' },
  details: { gap: 8, paddingTop: 6 },
  lift: { gap: 4, paddingVertical: 7, borderBottomWidth: 1, borderColor: colors.chartGrid },
});
