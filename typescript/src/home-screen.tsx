import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { MotionPressable } from './motion';
import { exerciseName, type Exercise } from './exercises';
import { dateForDay, trainingDay, type HomeTrainingHistory } from './history';
import type { WeeklyProgress } from './progression';
import { colors, depth } from './theme';
import type { CareerRank } from './ranking';
import { CareerCard } from './views/rank-results';
import { TrainingCoverage } from './views/training-plan-ui';
import type { Muscle, PlanContext } from './training-plan';

const scoreFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const weekdays = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const spokenDay = new Intl.DateTimeFormat(undefined, { weekday: 'long' });

export function HomeScreen({ draft, career, trainingPlan, onGoal, recap, progressFailed, catalog, onWorkout, onHistory, onProgress, onRetry }: {
  career: CareerRank | null | undefined;
  trainingPlan?: PlanContext;
  onGoal: (muscle: Muscle, target: number) => Promise<void>;
  draft: { name: string; setCount: number } | null;
  recap: { progress: WeeklyProgress; training: HomeTrainingHistory } | null;
  progressFailed: boolean;
  catalog: Exercise[];
  onWorkout: () => void;
  onHistory: (day: string) => void;
  onProgress: (exerciseId: string) => void;
  onRetry: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stack = width < 365 || fontScale > 1.2;
  const gain = recap?.progress.improvements[0];
  const record = recap?.progress.records[0];
  const training = recap?.training;
  const last = training?.latest;
  const trendExercise = gain?.exerciseId ?? record?.exerciseId ?? last?.exerciseId;
  const today = trainingDay(new Date());
  const recordDay = record?.day ?? (record ? trainingDay(new Date(record.completedAt)) : last?.day);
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
      <View style={[styles.tile, styles.welcome]}>
        <View style={styles.tileTop}>
          <Text accessibilityRole="header" style={styles.welcomeTitle}>
            {draft ? 'Pick up where you left off' : 'Ready to train?'}
          </Text>
          <View style={styles.welcomeIcon}>
            <MaterialCommunityIcons name="dumbbell" size={25} color={colors.onPrimaryContainer} accessible={false} />
          </View>
        </View>
        <Text style={styles.welcomeText}>
          {draft
            ? `${draft.name} · ${draft.setCount} ${draft.setCount === 1 ? 'set' : 'sets'} logged`
            : 'See what you lifted last time and give yourself a mark to beat.'}
        </Text>
        <MotionPressable
          accessibilityRole="button"
          onPress={onWorkout}
          style={[styles.start]}
        >
          <Text style={styles.startText}>{draft ? 'Resume workout' : 'Start workout'}</Text>
          <MaterialCommunityIcons name="arrow-right" size={22} color={colors.onPrimary} accessible={false} />
        </MotionPressable>
      </View>

      <CareerCard career={career} onRetry={onRetry} />
      <TrainingCoverage plan={trainingPlan} onGoal={onGoal} />

      <View style={[styles.tile, styles.strength]}>
        <View style={styles.tileTop}>
          <Text accessibilityRole="header" style={[styles.tileTitle, styles.strengthText]}>This week</Text>
          <View style={styles.strengthIcon}>
            <MaterialCommunityIcons name="trending-up" size={23} color={colors.onSecondaryContainer} accessible={false} />
          </View>
        </View>
        {progressFailed ? (
          <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
            <Text style={styles.strengthText}>Retry weekly recap</Text>
          </MotionPressable>
        ) : gain && gain.previous !== null && gain.current !== null ? (
          <>
            <View style={styles.strengthResult}>
              <Text style={[styles.metric, styles.strengthText]}>+{scoreFormat.format(gain.gain)} kg</Text>
              <Text style={[styles.liftLabel, styles.strengthText]}>{exerciseName(gain.exerciseId, catalog)}</Text>
            </View>
            <View style={styles.comparison}>
              <View style={styles.comparisonValue}>
                <Text style={[styles.small, styles.strengthText]}>Last week</Text>
                <Text style={[styles.comparisonNumber, styles.strengthText]}>{scoreFormat.format(gain.previous)} kg</Text>
              </View>
              <MaterialCommunityIcons name="arrow-right" size={17} color={colors.onSecondaryContainer} accessible={false} />
              <View style={styles.comparisonValue}>
                <Text style={[styles.small, styles.strengthText]}>This week</Text>
                <Text style={[styles.comparisonNumber, styles.strengthText]}>{scoreFormat.format(gain.current)} kg</Text>
              </View>
            </View>
            <Text style={[styles.small, styles.strengthText]}>Estimated one-rep max</Text>
          </>
        ) : (
          <Text style={styles.strengthText}>
            {!recap ? 'Loading strength recap…'
              : recap.progress.comparedCount
                ? 'No higher strength estimates this week yet.'
                : 'Train the same lift in two consecutive weeks to see how it changed.'}
          </Text>
        )}
        {trendExercise && !progressFailed && (
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={`View ${exerciseName(trendExercise, catalog)} strength trend`}
            onPress={() => onProgress(trendExercise)}
            style={[styles.trendLink]}
          >
            <Text style={[styles.strengthText, styles.liftLabel]}>View lift trend</Text>
            <MaterialCommunityIcons name="chart-line" size={20} color={colors.onSecondaryContainer} accessible={false} />
          </MotionPressable>
        )}
      </View>

      <View style={[styles.pair, stack && styles.stack]}>
        <MotionPressable
          accessibilityRole={recordDay ? 'button' : undefined}
          accessibilityLabel={recordDay
            ? record ? `View ${exerciseName(record.exerciseId, catalog)} record in History` : 'View last workout in History'
            : undefined}
          disabled={!recordDay}
          onPress={() => { if (recordDay) onHistory(recordDay); }}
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
              <Text style={[styles.small, styles.recordText]}>{record.weightKg} kg × {record.reps} · {record.kind === 'strength' ? 'Strength PR' : 'Weight PR'}</Text>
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
            <Text style={[styles.small, styles.recordText]}>{recap ? 'Your first workout will show here.' : 'Waiting for your recap…'}</Text>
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
          <Text accessibilityRole="header" style={[styles.tileTitle, styles.trainingText]}>Training days</Text>
          {training ? (
            <>
              <Text style={[styles.dayCount, styles.trainingText]}>{trainingCount} this week</Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 15, paddingTop: 5, paddingBottom: 4 },
  tile: { borderRadius: 22, padding: 16, gap: 8, boxShadow: depth.compact },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 7 },
  tileTitle: { fontSize: 17, fontWeight: '800', flexShrink: 1 },
  welcome: { borderRadius: 27, padding: 19, backgroundColor: colors.primaryContainer, boxShadow: depth.raised, gap: 11 },
  welcomeTitle: { color: colors.onPrimaryContainer, fontSize: 31, fontWeight: '800', letterSpacing: -0.8, flexShrink: 1 },
  welcomeText: { color: colors.onPrimaryContainer, fontSize: 15, lineHeight: 21 },
  welcomeIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: colors.primaryContainer, boxShadow: depth.recessed, justifyContent: 'center', alignItems: 'center' },
  start: { minHeight: 50, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderRadius: 25, marginTop: 3, backgroundColor: colors.primary, boxShadow: depth.compact },
  startText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  strength: { backgroundColor: colors.secondaryContainer },
  strengthText: { color: colors.onSecondaryContainer },
  strengthIcon: { width: 35, height: 35, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondaryContainer, boxShadow: depth.recessed },
  strengthResult: { gap: 1 },
  metric: { fontSize: 33, fontWeight: '800', letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  liftLabel: { fontSize: 15, fontWeight: '700' },
  comparison: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 11, borderRadius: 13, backgroundColor: colors.secondaryContainer, boxShadow: depth.recessed },
  comparisonValue: { flexGrow: 1, gap: 1 },
  comparisonNumber: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  small: { fontSize: 13, lineHeight: 18 },
  trendLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.onSecondaryContainer },
  retry: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center' },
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
});
