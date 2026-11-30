import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { MotionPressable } from './motion';
import type { WorkoutHeatmapFullColorSets } from './app-preferences';
import { exerciseName, type Exercise } from './exercises';
import { dateForDay, trainingDay, type HomeTrainingHistory } from './history';
import type { WeeklyProgress } from './progression';
import { useWeightUnit } from './weight-unit-context';
import { formatWeight } from './weight-units';
import { createThemedStyles, useTheme } from './theme';
import type { TrainingLevel } from './ranking';
import { defaultProfile, type Profile, type ProfileAction } from './training-profile';
import { WeeklyCheckIn } from './views/profile-screen';
import { HomeProfile } from './views/home-profile';
import type { WeeklyWorkouts } from './weekly-workouts';
import { MuscleHeatmapCard } from './views/muscle-heatmap-card';
import { TrainingCoverage } from './views/training-plan-ui';
import type { PlanContext } from './training-plan';
import { useHomeMuscleHeatmap } from './view-models/use-history-view-model';

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const weekdays = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const spokenDay = new Intl.DateTimeFormat(undefined, { weekday: 'long' });

export function HomeScreen({ draft, profile, trainingLevel, weeklyWorkouts, onProfile, onProfileChange, trainingPlan, trainingPlanFailed, recap, progressFailed, catalog, historyRevision, workoutHeatmapFullColorSets, onWorkout, onHistory, onGraphs, onMuscleGoals, onMuscleSplit, onRetry }: {
  profile?: Profile;
  weeklyWorkouts?: WeeklyWorkouts;
  trainingLevel?: TrainingLevel;
  onProfile: () => void;
  onProfileChange: (action: ProfileAction) => Promise<void>;
  trainingPlan?: PlanContext;
  trainingPlanFailed: boolean;
  draft: { name: string; setCount: number } | null;
  recap: { progress: WeeklyProgress; training: HomeTrainingHistory } | null;
  progressFailed: boolean;
  catalog: Exercise[];
  historyRevision: number;
  workoutHeatmapFullColorSets: WorkoutHeatmapFullColorSets;
  onWorkout: () => void;
  onHistory: (day: string) => void;
  onGraphs: () => void;
  onMuscleGoals: () => void;
  onMuscleSplit: () => void;
  onRetry: () => void;
}) {
  const { colors } = useTheme();
  const unit = useWeightUnit();
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const heatmap = useHomeMuscleHeatmap(historyRevision);
  const stack = width < 345 || fontScale > 1.2;
  const record = recap?.progress.records[0];
  const training = recap?.training;
  const last = training?.latest;
  const today = trainingDay(new Date());
  const recordDay = record?.day ?? (record ? trainingDay(new Date(record.completedAt)) : last?.day);
  const canRetry = progressFailed && !recordDay;
  const trainingCount = training?.trainingDays.length ?? 0;
  const week = training ? Array.from({ length: 7 }, (_, index) => {
    const date = dateForDay(training.weekStart);
    date.setDate(date.getDate() + index);
    const key = trainingDay(date);
    return { key, date, trained: training.trainingDays.includes(key) };
  }) : [];
  const trainedLabels = week.filter(({ trained }) => trained).map(({ date }) => spokenDay.format(date));

  return (
    <View style={styles.grid}>
      <HomeProfile profile={profile ?? defaultProfile} training={trainingLevel} weeklyWorkouts={weeklyWorkouts} onOpen={onProfile} />

      <MotionPressable accessibilityRole="button" accessibilityLabel={draft ? `Resume workout, ${draft.name}` : 'Start workout'} onPress={onWorkout} style={styles.start}>
        <View style={styles.startIcon}>
          <MaterialCommunityIcons name="dumbbell" size={23} color={colors.onPrimaryContainer} accessible={false} />
        </View>
        <View style={styles.startCopy}>
          <Text style={styles.startText}>{draft ? 'Resume workout' : 'Start workout'}</Text>
          {draft && (
            <Text style={styles.startContext}>
              {draft.name} · {draft.setCount} {draft.setCount === 1 ? 'set' : 'sets'} logged
            </Text>
          )}
        </View>
        <MaterialCommunityIcons name="arrow-right" size={22} color={colors.onPrimary} accessible={false} />
      </MotionPressable>
      <MotionPressable accessibilityRole="button" accessibilityLabel="Graphs" onPress={onGraphs} style={styles.muscleLink}>
        <View style={styles.muscleIcon}>
          <MaterialCommunityIcons name="chart-line" size={22} color={colors.primary} accessible={false} />
        </View>
        <View style={styles.startCopy}>
          <Text style={styles.muscleTitle}>Graphs</Text>
          <Text style={styles.muscleSubtitle}>Track progress by exercise</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.primary} accessible={false} />
      </MotionPressable>
      {profile && <WeeklyCheckIn profile={profile} onChange={onProfileChange} />}

      <TrainingCoverage plan={trainingPlan} failed={trainingPlanFailed} onOpen={onMuscleGoals} />
      <MotionPressable accessibilityRole="button" onPress={onMuscleSplit} style={styles.muscleLink}>
        <View style={styles.muscleIcon}>
          <MaterialCommunityIcons name="chart-donut" size={22} color={colors.primary} accessible={false} />
        </View>
        <View style={styles.startCopy}>
          <Text style={styles.muscleTitle}>Muscle split</Text>
          <Text style={styles.muscleSubtitle}>Working sets by muscle</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.primary} accessible={false} />
      </MotionPressable>

      <View style={[styles.pair, stack && styles.stack]}>
        <MotionPressable
          accessibilityRole={recordDay || canRetry ? 'button' : undefined}
          accessibilityLabel={recordDay
            ? record ? `View ${exerciseName(record.exerciseId, catalog)} record in History` : 'View last workout in History'
            : canRetry ? 'Retry workout history' : undefined}
          disabled={!recordDay && !canRetry}
          onPress={recordDay ? () => onHistory(recordDay) : onRetry}
          style={[
            styles.tile, styles.smallTile, styles.record,
            stack && styles.fullWidth,
          ]}
        >
          <View style={styles.tileTop}>
            <MaterialCommunityIcons name={record ? 'trophy-outline' : 'history'} size={23} color={colors.onTertiaryContainer} accessible={false} />
            {recordDay && <MaterialCommunityIcons name="arrow-top-right" size={17} color={colors.onTertiaryContainer} accessible={false} />}
          </View>
          <Text accessibilityRole="header" style={[styles.tileTitle, styles.recordText]}>{record ? 'Recent PR' : 'Last workout'}</Text>
          {record ? (
            <>
              <Text style={[styles.liftLabel, styles.recordText]}>{exerciseName(record.exerciseId, catalog)}</Text>
              <Text style={[styles.small, styles.recordText]}>{formatWeight(record.weightKg, unit)} × {record.reps} · {record.kind === 'strength' ? 'Strength PR' : 'Weight PR'}</Text>
            </>
          ) : last ? (
            <>
              <Text style={[styles.liftLabel, styles.recordText]}>{dateFormat.format(dateForDay(last.day))}</Text>
              <Text style={[styles.small, styles.recordText]}>
                {last.exerciseId ? `${exerciseName(last.exerciseId, catalog)} · ` : ''}
                {last.totalSets} {last.totalSets === 1 ? 'set' : 'sets'}
              </Text>
            </>
          ) : (
            <Text style={[styles.small, styles.recordText]}>{canRetry ? 'Tap to retry' : recap ? 'Your first workout will show here.' : 'Loading…'}</Text>
          )}
        </MotionPressable>

        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={training
            ? `Open History. ${trainingCount} training ${trainingCount === 1 ? 'day' : 'days'} this week${trainedLabels.length ? `: ${trainedLabels.join(', ')}` : ''}`
            : 'Open workout calendar'}
          onPress={() => onHistory(training?.trainingDays.at(-1) ?? today)}
          style={[
            styles.tile, styles.smallTile, styles.training,
            stack && styles.fullWidth,
          ]}
        >
          <View style={styles.tileTop}>
            <MaterialCommunityIcons name="calendar-week-outline" size={23} color={colors.onSurface} accessible={false} />
            <MaterialCommunityIcons name="arrow-top-right" size={17} color={colors.onSurface} accessible={false} />
          </View>
          <Text accessibilityRole="header" style={[styles.tileTitle, styles.trainingText]}>Calendar</Text>
          {training ? (
            <>
              <Text style={[styles.dayCount, styles.trainingText]}>{trainingCount} training {trainingCount === 1 ? 'day' : 'days'} this week</Text>
              <View style={styles.days} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {week.map(({ key, date, trained }) => (
                  <View key={key} style={styles.day}>
                    <View style={[styles.dayMarker, trained && styles.dayTrained]} />
                    <Text style={styles.dayLabel} numberOfLines={1}>{weekdays.format(date)}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : <Text style={[styles.small, styles.trainingText]}>Open calendar</Text>}
        </MotionPressable>
      </View>
      <MuscleHeatmapCard title="Muscle heatmap" compact catalog={catalog} counts={heatmap.result.data}
        weekly={heatmap.range === 'week'} fullColorSets={workoutHeatmapFullColorSets}
        empty={heatmap.result.error ? 'Couldn’t load working sets.'
          : !heatmap.result.data ? 'Loading working sets…'
            : heatmap.range === 'week' ? 'No working sets logged this week.' : 'No working sets logged today.'}
        controls={(
          <>
            <View style={styles.heatmapRanges}>
              {([['week', 'This week'], ['today', 'Today']] as const).map(([value, label]) => (
                <MotionPressable key={value} accessibilityRole="button" accessibilityState={{ selected: heatmap.range === value }}
                  onPress={() => heatmap.setRange(value)} style={[styles.heatmapRange, heatmap.range === value && styles.heatmapRangeSelected]}>
                  <Text style={styles.heatmapRangeLabel}>{label}</Text>
                </MotionPressable>
              ))}
            </View>
            {heatmap.result.error && (
              <MotionPressable accessibilityRole="button" onPress={heatmap.result.retry} style={styles.heatmapRange}>
                <Text style={styles.heatmapRangeLabel}>Retry heatmap</Text>
              </MotionPressable>
            )}
          </>
        )} />
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  grid: { gap: 15, paddingTop: 5, paddingBottom: 4 },
  tile: { borderRadius: 22, padding: 16, gap: 8, boxShadow: depth.compact },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 7 },
  tileTitle: { fontSize: 17, fontWeight: '800', flexShrink: 1 },
  start: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 29, backgroundColor: colors.primary, boxShadow: depth.compact },
  startIcon: { width: 41, height: 41, borderRadius: 21, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' },
  startCopy: { flex: 1, gap: 3 },
  startText: { color: colors.onPrimary, fontSize: 17, fontWeight: '800' },
  startContext: { color: colors.onPrimary, fontSize: 13 },
  liftLabel: { fontSize: 15, fontWeight: '700' },
  small: { fontSize: 13, lineHeight: 18 },
  muscleLink: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13,
    paddingVertical: 9, borderRadius: 25, backgroundColor: colors.primaryContainer, boxShadow: depth.compact },
  muscleIcon: { width: 41, height: 41, borderRadius: 21, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  muscleTitle: { color: colors.onPrimaryContainer, fontSize: 16, fontWeight: '800' },
  muscleSubtitle: { color: colors.onPrimaryContainer, fontSize: 13 },
  pair: { flexDirection: 'row', alignItems: 'stretch', gap: 13 },
  stack: { flexDirection: 'column' },
  smallTile: { flex: 1, minWidth: 0, padding: 13 },
  fullWidth: { flex: 0 },
  record: { backgroundColor: colors.tertiaryContainer },
  recordText: { color: colors.onTertiaryContainer },
  training: { backgroundColor: colors.surfaceHigh },
  trainingText: { color: colors.onSurface },
  dayCount: { fontSize: 14, fontWeight: '700' },
  days: { flexDirection: 'row', gap: 3, paddingTop: 2 },
  day: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  dayMarker: { width: '100%', height: 8, borderRadius: 4, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed },
  dayTrained: { backgroundColor: colors.primary, boxShadow: depth.compact },
  dayLabel: { color: colors.onSurfaceVariant, fontSize: 11, fontWeight: '600' },
  heatmapRanges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heatmapRange: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 16, backgroundColor: colors.surfaceHigh, alignSelf: 'flex-start' },
  heatmapRangeSelected: { backgroundColor: colors.primaryContainer },
  heatmapRangeLabel: { color: colors.onPrimaryContainer, fontSize: 13, fontWeight: '800' },
}));
