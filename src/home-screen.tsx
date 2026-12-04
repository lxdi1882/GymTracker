import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps, ComponentRef } from 'react';
import { I18nManager, Image, StyleSheet, Text, useWindowDimensions, View, type ScrollView } from 'react-native';

import { MotionPressable, Reveal } from './motion';
import type { WorkoutHeatmapFullColorSets } from './app-preferences';
import { exerciseName, type Exercise } from './exercises';
import { dateForDay, trainingDay, type HomeTrainingHistory } from './history';
import type { WeeklyProgress } from './progression';
import { useWeightUnit } from './weight-unit-context';
import { formatWeight } from './weight-units';
import { createThemedStyles, newspaperSerif, themes, useTheme } from './theme';
import type { TrainingLevel } from './ranking';
import { defaultProfile, type Profile, type ProfileAction } from './training-profile';
import { WeeklyCheckIn } from './views/profile-screen';
import { ComicPanelGutter, ComicSpread } from './views/comic-art';
import { HomeProfile } from './views/home-profile';
import type { WeeklyWorkouts } from './weekly-workouts';
import { HeatmapToggle, MuscleHeatmapCard } from './views/muscle-heatmap-card';
import { trainingCoverageStatus } from './views/training-plan-ui';
import type { PlanContext } from './training-plan';
import { useHomeMuscleHeatmap } from './view-models/use-history-view-model';

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const editionDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
const weekdays = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const countFormat = new Intl.NumberFormat();
const compactVolumeFormat = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const spokenDay = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const heatmapRanges = [{ value: 'week', label: 'This week' }, { value: 'today', label: 'Today' }] as const;
const comicWorkoutArtwork = require('../assets/last-rep-clank.png');

export function HomeScreen({ draft, profile, trainingLevel, weeklyWorkouts, onProfile, onProfileChange, trainingPlan, trainingPlanFailed, recap, progressFailed, catalog, historyRevision, workoutHeatmapFullColorSets, onWorkout, onHistory, onGraphs, onMuscleGoals, onMuscleSplit, onRetry, getScrollView }: {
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
  getScrollView: () => ComponentRef<typeof ScrollView> | undefined;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const newspaper = theme === themes['training-times'];
  const comic = theme === themes['last-rep'];
  const { width, fontScale } = useWindowDimensions();
  const splitComicPage = comic && width >= 355 && fontScale <= 1.25;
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
  const goalMet = weeklyWorkouts && weeklyWorkouts.thisWeek >= weeklyWorkouts.goal;
  const week = training ? Array.from({ length: 7 }, (_, index) => {
    const date = dateForDay(training.weekStart);
    date.setDate(date.getDate() + index);
    const key = trainingDay(date);
    return { key, date, trained: training.trainingDays.includes(key) };
  }) : [];
  const trainedLabels = week.filter(({ trained }) => trained).map(({ date }) => spokenDay.format(date));

  const storyPanels = (
    <>
      <View style={[styles.lastWorkout, newspaper && styles.printColumn, comic && styles.comicStoryPanel,
        splitComicPage && styles.spreadWorkout]}>
        <MotionPressable accessibilityRole={last || canRetry ? 'button' : undefined}
          accessibilityLabel={last ? `View last workout in History. ${lastName}, ${dateFormat.format(dateForDay(last.day))}, ${last.totalSets} ${last.totalSets === 1 ? 'set' : 'sets'}`
            : canRetry ? 'Retry workout history' : undefined}
          disabled={!last && !canRetry} onPress={last ? () => onHistory(last.day) : onRetry}
          style={[styles.lastRow, splitComicPage && styles.spreadLastRow]}>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, newspaper && styles.kicker, comic && styles.comicHeading,
              splitComicPage && styles.spreadHeading]}>Last workout</Text>
            {last ? (
              <>
                <Text style={[styles.lastName, newspaper && styles.headline]}>{lastName}</Text>
                <Text style={styles.detail}>
                  {dateFormat.format(dateForDay(last.day))} · {last.totalSets} {last.totalSets === 1 ? 'set' : 'sets'}
                </Text>
              </>
            ) : (
              <Text style={styles.detail}>{canRetry ? 'Couldn’t load workouts. Tap to retry.' : recap ? 'Your first workout will show here.' : 'Loading…'}</Text>
            )}
          </View>
          {(last || canRetry) && !splitComicPage && <RowChevron />}
        </MotionPressable>
        {record && recordDay && (
          <>
            <View style={[styles.divider, splitComicPage && styles.spreadDivider]} />
            <HomeShortcut icon="trophy-outline" title="Recent PR" featured={newspaper} compact={splitComicPage}
              description={`${exerciseName(record.exerciseId, catalog)} · ${formatWeight(record.weightKg, unit)} × ${record.reps} · ${record.kind === 'strength' ? 'Strength PR' : 'Weight PR'}`}
              onPress={() => onHistory(recordDay)} />
          </>
        )}
      </View>

      {comic && !splitComicPage && <ComicPanelGutter />}

      <MotionPressable accessibilityRole="button"
        accessibilityLabel={`Open workout calendar. ${calendarSummary}${(newspaper || comic) && goalMet ? '. Weekly goal met' : ''}${trainedLabels.length ? `. Trained on ${trainedLabels.join(', ')}` : ''}`}
        onPress={() => onHistory(training?.trainingDays.at(-1) ?? today)}
        style={[styles.calendar, newspaper && styles.printCalendar, comic && styles.comicCalendar,
          splitComicPage && styles.spreadCalendar]}>
        <View style={styles.calendarRow}>
          {!splitComicPage && <MaterialCommunityIcons name="calendar-week-outline" size={22} color={colors.primary} accessible={false} />}
          <View style={styles.copy}>
            <Text style={[styles.rowTitle, newspaper && styles.newspaperRowTitle, comic && styles.comicHeading]}>
              {newspaper || comic ? 'The training week' : 'Calendar'}
            </Text>
            <Text style={styles.detail}>{splitComicPage && weeklyWorkouts
              ? `${weeklyWorkouts.thisWeek} of ${weeklyWorkouts.goal} training days`
              : calendarSummary}</Text>
            {newspaper && goalMet && <Text style={styles.goalStamp}>Weekly goal met</Text>}
            {comic && goalMet && <Text style={styles.comicGoal}>Goal met!</Text>}
          </View>
          {!splitComicPage && <RowChevron />}
        </View>
        {!!week.length && (
          <View style={[styles.days, splitComicPage && styles.spreadDays]} accessible={false} aria-hidden
            accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {week.map(({ key, date, trained }) => (
              <View key={key} style={styles.day}>
                <View style={styles.dayMarker}>
                  {trained ? (
                    <View style={[styles.dayTrained, splitComicPage && styles.spreadDayTrained]}>
                      <MaterialCommunityIcons name="check" size={splitComicPage ? 10 : 13} color={colors.onPrimary} accessible={false} />
                    </View>
                  ) : <View style={styles.dayUntrained} />}
                </View>
                <Text style={[styles.dayLabel, trained && styles.dayLabelTrained]}>{weekdays.format(date)}</Text>
              </View>
            ))}
          </View>
        )}
      </MotionPressable>
    </>
  );
  const profilePanel = <HomeProfile profile={profile ?? defaultProfile} training={trainingLevel}
    streak={weeklyWorkouts?.streak} onOpen={onProfile} compact />;

  return (
    <View style={[styles.grid, comic && styles.comicPage]}>
      {newspaper && <View style={styles.dateline}>
        <Text style={styles.editionDate}>{editionDate.format(dateForDay(today))}</Text>
      </View>}
      {comic ? <View style={[styles.comicPanel, styles.comicProfile]}>{profilePanel}</View> : profilePanel}

      <Reveal change={draft ? 'resume' : 'start'} distance={16}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={draft ? `Resume workout, ${draft.name}` : 'Start workout'}
          accessibilityHint={draft ? `${draft.setCount} ${draft.setCount === 1 ? 'set' : 'sets'} logged` : undefined}
          onPress={onWorkout} style={[styles.start, newspaper && styles.printStart, comic && styles.comicStart]}
          pressCorners={newspaper || comic ? undefined : [28, 16]}>
          {!comic && <MaterialCommunityIcons name="dumbbell" size={25} color={colors.onPrimary} accessible={false} />}
          <View style={styles.copy}>
            <Text style={[styles.startText, comic && styles.comicAction]}>{draft ? 'Resume workout' : 'Start workout'}</Text>
            {draft && (
              <Text style={styles.startContext}>
                {draft.name} · {draft.setCount} {draft.setCount === 1 ? 'set' : 'sets'} logged
              </Text>
            )}
            {comic && <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'} size={24}
              color={colors.chartAccent} accessible={false} aria-hidden />}
          </View>
          {comic ? (
            <View style={styles.comicWorkoutArt} pointerEvents="none" aria-hidden>
              <Image source={comicWorkoutArtwork} resizeMode="contain" accessible={false} style={styles.comicWorkoutImage} />
            </View>
          ) : (
            <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'} size={22}
              color={colors.onPrimary} accessible={false} />
          )}
        </MotionPressable>
      </Reveal>

      <View style={[styles.lastWorkout, styles.weekSummary, newspaper && styles.printColumn, comic && styles.comicPanel]}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, newspaper && styles.kicker, comic && styles.comicHeading, styles.weekCentered]}>
          This week
        </Text>
        {recap ? (
          <View style={styles.weekStats}>
            <View style={styles.weekStat}>
              <Text style={styles.weekValue} accessibilityLabel={formatWeight(recap.training.volumeKg, unit)}>
                {formatWeight(recap.training.volumeKg, unit, compactVolumeFormat)}
              </Text>
              <Text style={[styles.detail, styles.weekCentered]}>Volume</Text>
            </View>
            <View style={styles.weekStat}>
              <Text style={styles.weekValue}>{countFormat.format(recap.progress.recordCount)}</Text>
              <Text style={[styles.detail, styles.weekCentered]} accessibilityLabel="Personal records">PRs</Text>
            </View>
            <View style={styles.weekStat}>
              <Text style={styles.weekValue}>{countFormat.format(recap.training.workingSets)}</Text>
              <Text style={[styles.detail, styles.weekCentered]}>Sets</Text>
            </View>
          </View>
        ) : <Text style={[styles.detail, styles.weekCentered]}>{progressFailed ? 'Couldn’t load weekly stats.' : 'Loading…'}</Text>}
      </View>

      {comic ? <View style={[styles.comicPanel, splitComicPage && styles.comicSpread]}>
        {splitComicPage && <ComicSpread />}
        {storyPanels}
      </View> : storyPanels}

      {profile && <WeeklyCheckIn profile={profile} onChange={onProfileChange} />}

      <View style={[styles.shortcuts, newspaper && styles.printColumn, comic && styles.comicPanel,
        splitComicPage && styles.comicShortcutStrip]}>
        <HomeShortcut icon="chart-line" title="Graphs" onPress={onGraphs} tile={splitComicPage ? 'blue' : undefined} />
        {!splitComicPage && <View style={styles.divider} />}
        <HomeShortcut icon="target" title="Weekly muscle goals" tile={splitComicPage ? 'yellow' : undefined}
          description={trainingCoverageStatus(trainingPlan, trainingPlanFailed)} onPress={onMuscleGoals} />
        {!splitComicPage && <View style={styles.divider} />}
        <HomeShortcut icon="chart-donut" title="Muscle split" onPress={onMuscleSplit} tile={splitComicPage ? 'paper' : undefined} />
      </View>

      <MuscleHeatmapCard title="Muscle heatmap" getScrollView={getScrollView} compact catalog={catalog} counts={heatmap.result.data}
        profileSex={profile?.comparison?.sex}
        weekly={heatmap.range === 'week'} fullColorSets={workoutHeatmapFullColorSets}
        empty={heatmap.result.error ? 'Couldn’t load working sets.'
          : !heatmap.result.data ? 'Loading working sets…'
            : heatmap.range === 'week' ? 'No working sets logged this week.' : 'No working sets logged today.'}
        onRetry={heatmap.result.error ? heatmap.result.retry : undefined}
        controls={<HeatmapToggle label="Heatmap date range" options={heatmapRanges} value={heatmap.range} onChange={heatmap.setRange} />} />
    </View>
  );
}

function RowChevron() {
  const { colors } = useTheme();
  return <MaterialCommunityIcons name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} size={22}
    color={colors.onSurfaceVariant} accessible={false} />;
}

function HomeShortcut({ icon, title, description, featured, compact, tile, onPress }: {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  title: string;
  description?: string;
  featured?: boolean;
  compact?: boolean;
  tile?: 'blue' | 'yellow' | 'paper';
  onPress: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={description ? `${title}. ${description}` : title}
      onPress={onPress} style={[styles.shortcut, compact && styles.spreadShortcut, tile && styles.comicTile,
        tile && { backgroundColor: tile === 'blue' ? colors.surfaceHigh : tile === 'yellow' ? colors.tertiaryContainer : colors.surfaceContainer }]}>
      {!compact && <MaterialCommunityIcons name={icon} size={22} color={featured ? colors.chartLine : colors.primary} accessible={false} />}
      <View style={styles.copy}>
        <Text style={[styles.rowTitle, featured && styles.kicker, !!tile && styles.comicTileTitle]}>{title}</Text>
        {description && <Text style={styles.detail}>{description}</Text>}
      </View>
      {!compact && !tile && <RowChevron />}
    </MotionPressable>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  grid: { gap: 14, paddingTop: 5, paddingBottom: 4 },
  comicPage: { gap: 9, paddingTop: 0 },
  dateline: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.onSurface, paddingVertical: 5, marginTop: -10 },
  editionDate: { color: colors.onSurfaceVariant, textAlign: 'center', fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  start: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16,
    paddingVertical: 10, borderRadius: 28, backgroundColor: colors.primary, boxShadow: depth.raised },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  startText: { color: colors.onPrimary, fontSize: 18, fontWeight: '800' },
  startContext: { color: colors.onPrimary, fontSize: 13 },
  printStart: { borderRadius: 2 },
  comicStart: { borderRadius: 0, borderWidth: 2, borderColor: colors.onSurface, minHeight: 148,
    gap: 8, paddingEnd: 10, boxShadow: 'none', overflow: 'hidden' },
  comicAction: { fontSize: 27, fontStyle: 'italic', fontWeight: '900', textTransform: 'uppercase' },
  comicWorkoutArt: { width: '48%', aspectRatio: 16 / 9 },
  comicWorkoutImage: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  comicPanel: { borderRadius: 2, borderWidth: 2, borderColor: colors.onSurface,
    backgroundColor: colors.surfaceContainer, boxShadow: 'none' },
  comicStoryPanel: { borderRadius: 0, boxShadow: 'none' },
  comicSpread: { flexDirection: 'row', backgroundColor: colors.surface },
  spreadWorkout: { flex: 1, minWidth: 0, paddingEnd: 21, backgroundColor: 'transparent' },
  spreadHeading: { fontSize: 16 },
  spreadLastRow: { paddingHorizontal: 10, paddingVertical: 10, minHeight: 60 },
  spreadDivider: { marginHorizontal: 10 },
  spreadShortcut: { paddingHorizontal: 10, paddingVertical: 8 },
  spreadCalendar: { flex: 1, minWidth: 0, paddingStart: 25, paddingEnd: 8, paddingTop: 16,
    justifyContent: 'center', backgroundColor: 'transparent' },
  spreadDays: { paddingStart: 0, paddingEnd: 0, gap: 1, marginTop: 5 },
  spreadDayTrained: { width: 13, height: 13, borderRadius: 7 },
  comicProfile: { backgroundColor: colors.secondaryContainer, paddingVertical: 6, paddingHorizontal: 10 },
  comicHeading: { fontStyle: 'italic', fontWeight: '900', textTransform: 'uppercase' },
  comicCalendar: { paddingVertical: 12, backgroundColor: colors.surfaceHigh },
  comicGoal: { alignSelf: 'flex-start', color: colors.onTertiaryContainer, backgroundColor: colors.tertiaryContainer,
    borderWidth: 1.5, borderColor: colors.onSurface, marginTop: 4, paddingHorizontal: 7, paddingVertical: 2,
    fontSize: 12, fontWeight: '900', fontStyle: 'italic', textTransform: 'uppercase' },
  lastWorkout: { borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  weekSummary: { padding: 14, gap: 9 },
  weekStats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 8 },
  weekStat: { flexGrow: 1, flexBasis: 0, minWidth: 66, alignItems: 'center', gap: 2 },
  weekCentered: { textAlign: 'center' },
  weekValue: { color: colors.onSurface, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: 'center' },
  printColumn: { borderRadius: 0, borderTopWidth: 2, borderBottomWidth: 1, borderColor: colors.outline, boxShadow: 'none', backgroundColor: colors.surface },
  lastRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  sectionTitle: { color: colors.onSurface, fontSize: 18, fontWeight: '800' },
  kicker: { color: colors.chartLine, fontSize: 12, letterSpacing: 1.25, textTransform: 'uppercase' },
  headline: { fontFamily: newspaperSerif, fontSize: 24, fontWeight: '700' },
  lastName: { color: colors.onSurface, fontSize: 16, fontWeight: '700', marginTop: 2 },
  detail: { color: colors.onSurfaceVariant, fontSize: 13 },
  calendar: { minHeight: 48, gap: 7, paddingVertical: 7, paddingHorizontal: 12 },
  printCalendar: { borderWidth: 1, borderColor: colors.outline, paddingVertical: 12, backgroundColor: colors.surfaceContainer },
  newspaperRowTitle: { fontFamily: newspaperSerif, fontSize: 20 },
  goalStamp: { alignSelf: 'flex-start', color: colors.chartLine, borderColor: colors.chartLine, borderWidth: 1,
    marginTop: 4, paddingHorizontal: 6, paddingVertical: 3, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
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
  comicShortcutStrip: { flexDirection: 'row', gap: 2, paddingVertical: 0, backgroundColor: colors.onSurface },
  comicTile: { flex: 1, minWidth: 0, alignItems: 'flex-start', flexDirection: 'column', gap: 5, padding: 8, minHeight: 90 },
  comicTileTitle: { fontSize: 14, fontWeight: '900', fontStyle: 'italic' },
  shortcut: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9 },
  rowTitle: { color: colors.onSurface, fontSize: 16, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.outlineVariant, marginHorizontal: 16 },
}));
