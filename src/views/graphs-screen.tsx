import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { Bounce, bold, coral, ink, mango, mint, paper, Stamp } from './rhythm';
import { dateForDay } from '../history';
import { MotionPressable } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import type { Profile } from '../training-profile';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const axisWeight = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export function GraphsScreen({ onExercises, onBodyweight, onCheckIn }: { onExercises: () => void; onBodyweight: () => void; onCheckIn: () => void }) {
  const { colors, pop } = useTheme();
  const styles = useStyles();
  const choices = [
    { label: 'Exercises', icon: 'dumbbell', onPress: onExercises },
    { label: 'Bodyweight', icon: 'scale-bathroom', onPress: onBodyweight },
    { label: 'Sleep & Energy', icon: 'weather-night-partly-cloudy', onPress: onCheckIn },
  ] as const;

  if (pop) return (
    <View style={styles.choices}>
      {choices.map(({ label, icon, onPress }, i) => (
        <Bounce key={label} delay={70 * i} tilt={i % 2 ? 3 : -3}>
          <MotionPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
            style={[styles.graphRoute, { backgroundColor: [mint, mango, coral][i] }]}>
            <View style={styles.graphCopy}>
              <Stamp icon={icon} color={paper} size={46} turn={i === 0 ? -26 : 0} />
              <Text style={styles.graphTitle}>{label}</Text>
            </View>
            <MaterialCommunityIcons name="arrow-top-right" size={28} color={ink} accessible={false} />
          </MotionPressable>
        </Bounce>
      ))}
    </View>
  );

  return (
    <View style={styles.choices}>
      {choices.map(({ label, icon, onPress }) => (
        <MotionPressable key={label} accessibilityRole="button" accessibilityLabel={label}
          onPress={onPress} pressCorners={[20, 14]} style={styles.choice}>
          <MaterialCommunityIcons name={icon} size={22} color={colors.primary} accessible={false} />
          <Text style={styles.choiceLabel}>{label}</Text>
          <MaterialCommunityIcons name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={21}
            color={colors.onSurfaceVariant} accessible={false} />
        </MotionPressable>
      ))}
    </View>
  );
}

export function BodyweightGraphScreen({ profile, failed, onRetry }: {
  profile?: Profile;
  failed: boolean;
  onRetry: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      {profile ? <BodyweightHistory weighIns={profile.weighIns} /> : failed ? (
        <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
          <Text style={styles.body}>Couldn’t load weigh-ins. Tap to retry.</Text>
        </MotionPressable>
      ) : <Text style={styles.body} accessibilityState={{ busy: true }}>Loading weigh-ins…</Text>}
    </View>
  );
}

function BodyweightHistory({ weighIns }: Pick<Profile, 'weighIns'>) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const points = [...weighIns].sort((left, right) => left.day.localeCompare(right.day)).slice(-26);
  if (!points.length) return <Text style={styles.body}>Save your bodyweight in Edit profile to start tracking it.</Text>;
  const first = points[0];
  const latest = points[points.length - 1];
  const latestDate = shortDate.format(dateForDay(latest.day));
  const summary = (
    <View style={styles.spread}>
      <Text style={styles.latestWeight}>{formatWeight(latest.kg, unit)}</Text>
      <Text style={styles.body}>Latest weigh-in · {latestDate}</Text>
    </View>
  );
  if (points.length === 1) return (
    <View style={styles.field}>
      {summary}
      <Text style={styles.body}>Your trend appears after a weigh-in on another day.</Text>
    </View>
  );

  const timestamps = points.map(({ day }) => Date.parse(day));
  const start = timestamps[0];
  const end = timestamps[timestamps.length - 1];
  const low = Math.min(...points.map(({ kg }) => kg));
  const high = Math.max(...points.map(({ kg }) => kg));
  const padding = Math.max(0.5, (high - low) * 0.12);
  const min = Math.max(0, low - padding);
  const max = high + padding;
  const left = 65;
  const right = 309;
  const top = 12;
  const bottom = 98;
  const marks = points.map(({ day, kg }, index) => ({
    day,
    x: left + (right - left) * (end > start ? (timestamps[index] - start) / (end - start) : index / (points.length - 1)),
    y: bottom - (bottom - top) * (kg - min) / (max - min),
  }));
  const trend = marks.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  return (
    <View style={styles.field}>
      {summary}
      <View style={styles.chart} accessible accessibilityLabel={`Bodyweight history. ${points.map(({ day, kg }) => `${shortDate.format(dateForDay(day))}, ${formatWeight(kg, unit)}`).join('. ')}`}>
        <Svg viewBox="0 0 320 110" width="100%" height={110} aria-hidden>
          {[max, (min + max) / 2, min].map((kg, index) => {
            const y = top + (bottom - top) * index / 2;
            return (
              <G key={index}>
                <Line x1={left} x2={right} y1={y} y2={y} stroke={colors.outlineVariant} />
                <SvgText x={left - 8} y={y + 4} textAnchor="end" fontSize={12} fill={colors.onSurfaceVariant}>
                  {formatWeight(kg, unit, axisWeight)}
                </SvgText>
              </G>
            );
          })}
          <Path d={trend} stroke={colors.primary} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
          {marks.map(({ day, x, y }) => <Circle key={day} cx={x} cy={y} r={day === latest.day ? 4.5 : 3} fill={colors.primary} />)}
        </Svg>
      </View>
      <View style={styles.spread} aria-hidden>
        <Text style={styles.body}>{shortDate.format(dateForDay(first.day))}</Text>
        <Text style={styles.body}>{latestDate}</Text>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ display, colors, depth }) => StyleSheet.create({
  choices: { gap: 10 },
  graphRoute: { backgroundColor: mint, padding: 22, borderRadius: 31, flexDirection: 'row', justifyContent: 'space-between' },
  graphCopy: { flex: 1, alignItems: 'flex-start', gap: 22 },
  graphTitle: { ...bold, color: ink, fontSize: 27, letterSpacing: -1 },
  choice: { flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: 12, paddingHorizontal: 16,
    paddingVertical: 8, borderRadius: 18, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  choiceLabel: { flex: 1, color: colors.onSurface, fontSize: 16, fontWeight: '700', ...display },
  card: { padding: 14, borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  body: { color: colors.onSurfaceVariant, fontSize: 14 },
  retry: { minHeight: 48, justifyContent: 'center' },
  field: { gap: 8 },
  spread: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  latestWeight: { color: colors.onSurface, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'], ...display },
  chart: { borderRadius: 20, backgroundColor: colors.surface, boxShadow: depth.recessed, padding: 8 },
}));
