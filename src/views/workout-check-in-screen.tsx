import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';

import { Disclosure, MotionPressable, Reveal } from '../motion';
import { createThemedStyles, useTheme } from '../theme';
import { checkInMinimum, type workoutCheckInTrends } from '../workout-check-in';
import type { Workout } from '../workout';
import { useWorkoutCheckInTrends } from '../view-models/use-workout-check-in-trends';
import { CheckInEmblem } from './check-in-motion';

const workoutDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export function WorkoutCheckInScreen({ revision, visible, onWorkout }: {
  revision: number;
  visible: boolean;
  onWorkout: (workout: Workout) => void;
}) {
  const { trends, failed, retry } = useWorkoutCheckInTrends(revision);
  const styles = useStyles();
  return (
    <View style={styles.screen}>
      <View style={styles.intro}>
        <CheckInEmblem icon="weather-night-partly-cloudy" active={visible} idle />
        <View style={styles.introText}>
          <Text accessibilityRole="header" style={styles.title}>How you showed up</Text>
          <Text style={styles.body}>See how your estimated strength compares on low and high rated days.</Text>
        </View>
      </View>
      {failed ? (
        <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.body}>Couldn’t load your workout comparisons.</Text>
          <MotionPressable accessibilityRole="button" onPress={retry} pressCorners={[24, 16]} style={styles.group}>
            <Text style={styles.strong}>Try again</Text>
          </MotionPressable>
        </View>
      ) : trends ? (
        <Reveal change="check-in-results" springFade style={styles.screen}>
          <Comparison title="Sleep" data={trends.sleep} onWorkout={onWorkout} />
          <Comparison title="Energy" data={trends.energy} onWorkout={onWorkout} />
          <Text style={styles.body}>Based on rated workouts from the last 90 days. Each lift is compared with your own recent best.</Text>
        </Reveal>
      ) : <Text accessibilityLiveRegion="polite" style={styles.body}>Loading workout comparisons…</Text>}
    </View>
  );
}

function Comparison({ title, data, onWorkout }: {
  title: string;
  data: ReturnType<typeof workoutCheckInTrends>['sleep'];
  onWorkout: (workout: Workout) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState<'low' | 'high'>();
  const { percent } = data;
  const difference = percent == null ? 'Waiting for more workouts'
    : Math.abs(percent) < 3 ? 'Similar performance'
      : `${Math.abs(percent)}% ${percent < 0 ? 'lower' : 'higher'} on low days`;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.strong}>{title}</Text>
      <Text style={styles.difference}>{difference}</Text>
      {(['low', 'high'] as const).map((group) => {
        const count = data[group].length;
        const remaining = Math.max(0, checkInMinimum - count);
        const label = group === 'low' ? 'Low ratings' : 'High ratings';
        return (
          <View key={group}>
            <MotionPressable accessibilityRole="button"
              accessibilityLabel={`${title}, ${label}, ${count} ${count === 1 ? 'workout' : 'workouts'}${remaining ? `, ${remaining} more needed` : ''}`}
              accessibilityState={{ expanded: open === group, disabled: count === 0 }}
              disabled={count === 0} onPress={() => setOpen(open === group ? undefined : group)}
              pressCorners={[16, 12]} style={[styles.group, open === group && styles.groupOpen]}>
              <View style={styles.introText}>
                <Text style={styles.strong}>{label} · {count} {count === 1 ? 'workout' : 'workouts'}</Text>
                {remaining > 0 && <Text style={styles.body}>{remaining} more needed</Text>}
              </View>
              {count > 0 && <MaterialCommunityIcons aria-hidden name={open === group ? 'chevron-up' : 'chevron-down'} size={22} color={colors.onSurfaceVariant} />}
            </MotionPressable>
            <Disclosure open={open === group} spring>
              <View style={styles.workouts}>
                {data[group].map(({ workout }) => (
                  <MotionPressable key={workout.id} accessibilityRole="button" onPress={() => onWorkout(workout)} style={styles.workout}>
                    <View style={styles.introText}>
                      <Text style={styles.strong}>{workout.routineName || 'Workout'}</Text>
                      <Text style={styles.body}>{workoutDate.format(new Date(workout.completedAt))}</Text>
                    </View>
                    <MaterialCommunityIcons aria-hidden name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={22} color={colors.onSurfaceVariant} />
                  </MotionPressable>
                ))}
              </View>
            </Disclosure>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  screen: { gap: 14 },
  intro: { backgroundColor: colors.surfaceHigh, borderRadius: 28, padding: 16, gap: 14, flexDirection: 'row', alignItems: 'center' },
  introText: { flex: 1, gap: 3 },
  title: { color: colors.onSurface, fontSize: 22, fontWeight: '900' },
  card: { backgroundColor: colors.surfaceContainer, borderRadius: 28, padding: 14, gap: 6 },
  strong: { color: colors.onSurface, fontWeight: '800', fontSize: 15 },
  difference: { color: colors.primary, fontSize: 22, fontWeight: '900', marginBottom: 4 },
  body: { color: colors.onSurfaceVariant, fontSize: 14, lineHeight: 20 },
  group: { backgroundColor: colors.surfaceHigh, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupOpen: { backgroundColor: colors.primaryContainer },
  workouts: { paddingHorizontal: 6 },
  workout: { paddingHorizontal: 8, paddingVertical: 8, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
}));
