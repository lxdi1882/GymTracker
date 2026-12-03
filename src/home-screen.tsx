import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';

import { MotionPressable, Reveal } from './motion';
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
import { trainingCoverageStatus } from './views/training-plan-ui';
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
  const heatmap = useHomeMuscleHeatmap(historyRevision);
  const record = recap?.progress.records[0];
  const training = recap?.training;
  const last = training?.latest;
  const lastName = last?.routineName || (last?.exerciseId ? exerciseName(last.exerciseId, catalog) : 'Workout');
  const today = trainingDay(new Date());
  const recordDay = record && (record.day ?? trainingDay(new Date(record.completedAt)));
  const canRetry = progressFailed && !last;
  const trainingCount = training?.trainingDays.length ?? 0;
  const calendarSummary = weeklyWorkouts
    ? `${weeklyWorkouts.thisWeek} of ${weeklyWorkouts.goal} training days this week`
    : training ? `${trainingCount} training ${trainingCount === 1 ? 'day' : 'days'} this week` : 'Open calendar';
  const week = training ? Array.from({ length: 7 }, (_, index) => {
    const date = dateForDay(training.weekStart);
    date.setDate(date.getDate() + index);
    const key = trainingDay(date);
    return { key, date, trained: training.trainingDays.includes(key) };
  }) : [];
  const trainedLabels = week.filter(({ trained }) => trained).map(({ date }) => spokenDay.format(date));

  return (
    <View style={styles.grid}>
      <HomeProfile profile={profile ?? defaultProfile} training={trainingLevel}
        streak={weeklyWorkouts?.streak} onOpen={onProfile} compact />

      <Reveal change={draft ? 'resume' : 'start'} distance={16}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={draft ? `Resume workout, ${draft.name}` : 'Start workout'}
          accessibilityHint={draft ? `${draft.setCount} ${draft.setCount === 1 ? 'set' : 'sets'} logged` : undefined}
          onPress={onWorkout} style={styles.start} pressCorners={[28, 16]}>
          <MaterialCommunityIcons name="dumbbell" size={25} color={colors.onPrimary} accessible={false} />
          <View style={styles.copy}>
            <Text style={styles.startText}>{draft ? 'Resume workout' : 'Start workout'}</Text>
            {draft && (
              <Text style={styles.startContext}>
                {draft.name} · {draft.setCount} {draft.setCount === 1 ? 'set' : 'sets'} logged
              </Text>
            )}
          </View>
          <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'} size={22}
            color={colors.onPrimary} accessible={false} />
        </MotionPressable>
      </Reveal>

      <View style={styles.lastWorkout}>
        <MotionPressable accessibilityRole={last || canRetry ? 'button' : undefined}
          accessibilityLabel={last ? `View last workout in History. ${lastName}, ${dateFormat.format(dateForDay(last.day))}, ${last.totalSets} ${last.totalSets === 1 ? 'set' : 'sets'}`
            : canRetry ? 'Retry workout history' : undefined}
          disabled={!last && !canRetry} onPress={last ? () => onHistory(last.day) : onRetry} style={styles.lastRow}>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Last workout</Text>
            {last ? (
              <>
                <Text style={styles.lastName}>{lastName}</Text>
                <Text style={styles.detail}>
                  {dateFormat.format(dateForDay(last.day))} · {last.totalSets} {last.totalSets === 1 ? 'set' : 'sets'}
                </Text>
              </>
            ) : (
              <Text style={styles.detail}>{canRetry ? 'Couldn’t load workouts. Tap to retry.' : recap ? 'Your first workout will show here.' : 'Loading…'}</Text>
            )}
          </View>
          {(last || canRetry) && <RowChevron />}
        </MotionPressable>
        {record && recordDay && (
          <>
            <View style={styles.divider} />
            <HomeShortcut icon="trophy-outline" title="Recent PR"
              description={`${exerciseName(record.exerciseId, catalog)} · ${formatWeight(record.weightKg, unit)} × ${record.reps} · ${record.kind === 'strength' ? 'Strength PR' : 'Weight PR'}`}
              onPress={() => onHistory(recordDay)} />
          </>
        )}
      </View>

      <MotionPressable accessibilityRole="button"
        accessibilityLabel={`Open workout calendar. ${calendarSummary}${trainedLabels.length ? `. Trained on ${trainedLabels.join(', ')}` : ''}`}
        onPress={() => onHistory(training?.trainingDays.at(-1) ?? today)} style={styles.calendar}>
        <View style={styles.calendarRow}>
          <MaterialCommunityIcons name="calendar-week-outline" size={22} color={colors.primary} accessible={false} />
          <View style={styles.copy}>
            <Text style={styles.rowTitle}>Calendar</Text>
            <Text style={styles.detail}>{calendarSummary}</Text>
          </View>
          <RowChevron />
        </View>
        {!!week.length && (
          <View style={styles.days} accessible={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {week.map(({ key, date, trained }) => (
              <View key={key} style={styles.day}>
                <View style={styles.dayMarker}>
                  {trained ? (
                    <View style={styles.dayTrained}>
                      <MaterialCommunityIcons name="check" size={13} color={colors.onPrimary} accessible={false} />
                    </View>
                  ) : <View style={styles.dayUntrained} />}
                </View>
                <Text style={[styles.dayLabel, trained && styles.dayLabelTrained]}>{weekdays.format(date)}</Text>
              </View>
            ))}
          </View>
        )}
      </MotionPressable>

      {profile && <WeeklyCheckIn profile={profile} onChange={onProfileChange} />}

      <View style={styles.shortcuts}>
        <HomeShortcut icon="chart-line" title="Graphs" onPress={onGraphs} />
        <View style={styles.divider} />
        <HomeShortcut icon="target" title="Weekly muscle goals"
          description={trainingCoverageStatus(trainingPlan, trainingPlanFailed)} onPress={onMuscleGoals} />
        <View style={styles.divider} />
        <HomeShortcut icon="chart-donut" title="Muscle split" onPress={onMuscleSplit} />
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
                  onPress={() => heatmap.setRange(value)} pressCorners={[24, 16]} style={[styles.heatmapRange, heatmap.range === value && styles.heatmapRangeSelected]}>
                  <Text style={[styles.heatmapRangeLabel, heatmap.range === value && styles.heatmapRangeLabelSelected]}>{label}</Text>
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

function RowChevron() {
  const { colors } = useTheme();
  return <MaterialCommunityIcons name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={22}
    color={colors.onSurfaceVariant} accessible={false} />;
}

function HomeShortcut({ icon, title, description, onPress }: {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  description?: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={description ? `${title}. ${description}` : title}
      onPress={onPress} style={styles.shortcut}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.primary} accessible={false} />
      <View style={styles.copy}>
        <Text style={styles.rowTitle}>{title}</Text>
        {description && <Text style={styles.detail}>{description}</Text>}
      </View>
      <RowChevron />
    </MotionPressable>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  grid: { gap: 14, paddingTop: 5, paddingBottom: 4 },
  start: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16,
    paddingVertical: 10, borderRadius: 28, backgroundColor: colors.primary, boxShadow: depth.raised },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  startText: { color: colors.onPrimary, fontSize: 18, fontWeight: '800' },
  startContext: { color: colors.onPrimary, fontSize: 13 },
  lastWorkout: { borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  lastRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  sectionTitle: { color: colors.onSurface, fontSize: 18, fontWeight: '800' },
  lastName: { color: colors.onSurface, fontSize: 16, fontWeight: '700', marginTop: 2 },
  detail: { color: colors.onSurfaceVariant, fontSize: 13 },
  calendar: { minHeight: 48, gap: 7, paddingVertical: 7, paddingHorizontal: 12 },
  calendarRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  days: { flexDirection: 'row', gap: 4, paddingStart: 34, paddingEnd: 34 },
  day: { flex: 1, minWidth: 0, alignItems: 'center', gap: 3 },
  dayMarker: { height: 18, alignItems: 'center', justifyContent: 'center' },
  dayTrained: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center' },
  dayUntrained: { width: 8, height: 8, borderRadius: 4, borderWidth: 1, borderColor: colors.outline },
  dayLabel: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600' },
  dayLabelTrained: { color: colors.onSurface, fontWeight: '800' },
  shortcuts: { borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed, paddingVertical: 3 },
  shortcut: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9 },
  rowTitle: { color: colors.onSurface, fontSize: 16, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.outlineVariant, marginHorizontal: 16 },
  heatmapRanges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heatmapRange: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 24, backgroundColor: colors.surfaceHigh, alignSelf: 'flex-start' },
  heatmapRangeSelected: { backgroundColor: colors.primaryContainer, boxShadow: depth.recessed },
  heatmapRangeLabel: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '800' },
  heatmapRangeLabelSelected: { color: colors.onPrimaryContainer },
}));
