import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { isLoaded, loadAsync } from 'expo-font';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentProps, ComponentRef } from 'react';
import { Animated, I18nManager, Image, Platform, StyleSheet, Text, useWindowDimensions, View, type ScrollView } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { motion, MotionPressable, ReducedMotion, Reveal } from '../motion';
import type { WorkoutHeatmapFullColorSets } from '../app-preferences';
import { exerciseName, type Exercise } from '../exercises';
import { dateForDay, trainingDay, type HomeTrainingHistory } from '../history';
import type { WeeklyProgress } from '../progression';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';
import { createThemedStyles, newspaperSerif, themes, useTheme } from '../theme';
import type { TrainingLevel } from '../ranking/ranking';
import { defaultProfile, type Profile, type ProfileAction } from '../training-profile';
import { WeeklyCheckIn } from './profile-screen';
import { ComicPanelGutter, ComicSpread } from './comic-art';
import { WorkoutSticker } from './pop-art';
import { HomeProfile } from './home-profile';
import { workoutWeek, type WeeklyWorkouts } from '../weekly-workouts';
import { HeatmapToggle, MuscleHeatmapCard } from './muscle-heatmap-card';
import { trainingCoverageStatus } from './training-plan-ui';
import type { PlanContext } from '../training-plan';
import { useHomeMuscleHeatmap } from '../view-models/use-history-view-model';

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const homeDateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const weekdays = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
const countFormat = new Intl.NumberFormat();
const compactVolumeFormat = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const spokenDay = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const heatmapRanges = [{ value: 'week', label: 'This week' }, { value: 'today', label: 'Today' }] as const;
const comicWorkoutArtwork = require('../../assets/last-rep-clank.png');
const dotMatrixFont = 'GymTrackerDots';
const monoFont = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
const roundedFont = Platform.select({ ios: 'Arial Rounded MT Bold', android: 'sans-serif', default: 'ui-rounded, system-ui, sans-serif' });
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const calendarRingRadius = 21;
const calendarRingLength = 2 * Math.PI * calendarRingRadius;

export function HomeScreen({ visible, today, draft, profile, trainingLevel, weeklyWorkouts, onProfile, onProfileChange, trainingPlan, trainingPlanFailed, recap, progressFailed, catalog, historyRevision, workoutHeatmapFullColorSets, onWorkout, onHistory, onGraphs, onMuscleGoals, onMuscleSplit, onRetry, getScrollView }: {
  visible: boolean;
  today: string;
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
  const { colors, pop } = theme;
  const newspaper = theme === themes['training-times'];
  const comic = theme === themes['last-rep'];
  const dotMatrix = theme === themes['dot-matrix'];
  const daylight = theme === themes.daylight;
  const dusk = theme === themes.dusk;
  const [dotsLoaded, setDotsLoaded] = useState(() => isLoaded(dotMatrixFont));
  useEffect(() => {
    if (!dotMatrix || dotsLoaded) return;
    let active = true;
    loadAsync(dotMatrixFont, require('../../assets/doto-800.ttf')).then(() => {
      if (active) setDotsLoaded(true);
    }).catch(() => {
      // Keep the readable system monospace fallback if the bundled font fails to load.
    });
    return () => { active = false; };
  }, [dotMatrix, dotsLoaded]);
  const { width, fontScale } = useWindowDimensions();
  const splitComicPage = comic && width >= 355 && fontScale <= 1.25;
  const unit = useWeightUnit();
  const styles = useStyles();
  const heatmap = useHomeMuscleHeatmap(historyRevision);
  const record = recap?.progress.records[0];
  const training = recap?.training;
  const last = training?.latest;
  const lastName = last?.routineName || (last?.exerciseId ? exerciseName(last.exerciseId, catalog) : 'Workout');
  const homeDate = dateForDay(today);
  const startInk = daylight ? colors.onTertiaryContainer : colors.onPrimary;
  const weeklyNumber = pop ? styles.popNumber : dotMatrix ? [styles.dotValue, dotsLoaded && styles.dotFont]
    : daylight ? styles.daylightValue : dusk ? styles.duskValue : undefined;
  const recordDay = record && (record.day ?? trainingDay(new Date(record.completedAt)));
  const canRetry = progressFailed && !last;
  const trainingCount = training?.trainingDays.length ?? 0;
  const calendarSummary = weeklyWorkouts
    ? `${weeklyWorkouts.thisWeek} of ${weeklyWorkouts.goal} training days this week`
    : training ? `${trainingCount} training ${trainingCount === 1 ? 'day' : 'days'} this week` : 'Weekly goal progress unavailable';
  const goalMet = weeklyWorkouts && weeklyWorkouts.thisWeek >= weeklyWorkouts.goal;
  const weekStart = workoutWeek(homeDate);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = dateForDay(weekStart);
    date.setDate(date.getDate() + index);
    const key = trainingDay(date);
    return { key, date, trained: training?.trainingDays.includes(key) ?? false };
  });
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
        accessibilityLabel={`Open workout calendar. ${calendarSummary}${goalMet ? '. Weekly goal met' : ''}${trainedLabels.length ? `. Trained on ${trainedLabels.join(', ')}` : ''}. Today is ${spokenDay.format(homeDate)}`}
        onPress={() => onHistory(training?.trainingDays.at(-1) ?? today)}
        style={[styles.calendar, pop && styles.popCalendar, newspaper && styles.printCalendar, comic && styles.comicCalendar,
          splitComicPage && styles.spreadCalendar]}>
        <View style={styles.calendarRow}>
          {!splitComicPage && <MaterialCommunityIcons name="calendar-week-outline" size={22} color={colors.primary} accessible={false} />}
          <Text style={[styles.rowTitle, styles.calendarTitle, newspaper && styles.newspaperRowTitle,
            comic && styles.comicHeading, splitComicPage && styles.spreadCalendarTitle]}>Weekly calendar</Text>
          {weeklyWorkouts && <CalendarGoalRing count={weeklyWorkouts.thisWeek} goal={weeklyWorkouts.goal}
            visible={visible} compact={splitComicPage} fontScale={fontScale} />}
          {!splitComicPage && <RowChevron />}
        </View>
        <View style={[styles.days, splitComicPage && styles.spreadDays]} accessible={false} aria-hidden
          accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {week.map(({ key, date, trained }) => (
            <View key={key} style={styles.day}>
              <Text maxFontSizeMultiplier={1.4} style={styles.dayLabel}>{weekdays.format(date)}</Text>
              <View style={[styles.dayNumber, splitComicPage && styles.spreadDayNumber,
                trained && styles.dayTrained, key === today && styles.dayToday]}>
                <Text maxFontSizeMultiplier={1.35} style={[styles.dayLabel, styles.dateNumber,
                  splitComicPage && styles.spreadDayLabel, key === today && styles.dateToday]}>
                  {countFormat.format(date.getDate())}
                </Text>
              </View>
              <View style={styles.dayCheck}>
                {trained && <MaterialCommunityIcons name="check" size={splitComicPage ? 10 : 13}
                  color={colors.primary} accessible={false} />}
              </View>
            </View>
          ))}
        </View>
      </MotionPressable>
    </>
  );
  const profilePanel = <HomeProfile profile={profile ?? defaultProfile} training={trainingLevel}
    streak={weeklyWorkouts?.streak} onOpen={onProfile} compact />;

  return (
    <View style={[styles.grid, comic && styles.comicPage]}>
      <View style={[styles.dateRow, newspaper && styles.dateline, dusk && styles.duskDateRow]}>
        {pop && <MaterialCommunityIcons name="white-balance-sunny" size={21} color={colors.primary} accessible={false} />}
        {dotMatrix && <View aria-hidden style={styles.dateDot} />}
        <Text accessibilityRole="header" style={[styles.headerDate, newspaper && styles.editionDate,
          comic && styles.comicHeading, daylight && styles.daylightDate, dusk && styles.duskDate,
          dotMatrix && styles.dotDate, dotMatrix && dotsLoaded && styles.dotFont]}>
          {homeDateFormat.format(homeDate)}
        </Text>
      </View>
      {comic ? <View style={[styles.comicPanel, styles.comicProfile]}>{profilePanel}</View> : profilePanel}

      <Reveal change={draft ? 'resume' : 'start'} distance={16}>
        <MotionPressable accessibilityRole="button" accessibilityLabel={draft ? `Resume workout, ${draft.name}` : 'Start workout'}
          accessibilityHint={draft ? `${draft.setCount} ${draft.setCount === 1 ? 'set' : 'sets'} logged` : undefined}
          onPress={onWorkout} style={[styles.start, newspaper && styles.printStart, comic && styles.comicStart,
            daylight && styles.daylightStart, pop && styles.popStart]}
          pressCorners={newspaper || comic ? undefined : [28, 16]}>
          {pop && (
            <View pointerEvents="none" aria-hidden style={styles.popBackground}>
              <View style={styles.swoop} />
            </View>
          )}
          {!comic && !pop && <MaterialCommunityIcons name="dumbbell" size={25} color={startInk} accessible={false} />}
          <View style={styles.copy}>
            <Text style={[styles.startText, pop && styles.popTitle, comic && styles.comicAction, daylight && styles.daylightAction]}>{draft ? 'Resume workout' : 'Start workout'}</Text>
            {draft && (
              <Text style={[styles.startContext, pop && styles.popInk, daylight && styles.daylightInk]}>
                {draft.name} · {draft.setCount} {draft.setCount === 1 ? 'set' : 'sets'} logged
              </Text>
            )}
            {pop && <View style={styles.go}>
              <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'} size={23} color="#FFF9EE" accessible={false} />
            </View>}
            {comic && <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'} size={24}
              color={colors.chartAccent} accessible={false} aria-hidden />}
          </View>
          {pop ? <WorkoutSticker visible={visible} /> : comic ? (
            <View style={styles.comicWorkoutArt} pointerEvents="none" aria-hidden>
              <Image source={comicWorkoutArtwork} resizeMode="contain" accessible={false} style={styles.comicWorkoutImage} />
            </View>
          ) : (
            <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'} size={22}
              color={startInk} accessible={false} />
          )}
        </MotionPressable>
      </Reveal>

      <View style={[styles.lastWorkout, styles.weekSummary, pop && styles.popWeek, newspaper && styles.printColumn, comic && styles.comicPanel]}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, newspaper && styles.kicker, comic && styles.comicHeading,
          dotMatrix && styles.dotWeekTitle, daylight && styles.daylightHeading, dusk && styles.duskHeading, pop ? styles.popWeekTitle : styles.weekCentered]}>
          This week
        </Text>
        {recap ? (
          <View style={[styles.weekStats, pop && styles.popStats]}>
            <View style={[styles.weekStat, pop && styles.popStat, pop && { backgroundColor: colors.tertiaryContainer }]}>
              {pop && <MaterialCommunityIcons name="weight-kilogram" size={20} color={colors.onSurface} accessible={false} />}
              <Text style={[styles.weekValue, weeklyNumber]} accessibilityLabel={formatWeight(recap.training.volumeKg, unit)}>
                {formatWeight(recap.training.volumeKg, unit, compactVolumeFormat)}
              </Text>
              <Text style={[styles.detail, styles.weekCentered]}>Volume</Text>
            </View>
            <View style={[styles.weekStat, pop && styles.popStat, pop && { backgroundColor: colors.primaryContainer }]}>
              {pop && <MaterialCommunityIcons name="trophy-outline" size={20} color={colors.onSurface} accessible={false} />}
              <Text style={[styles.weekValue, weeklyNumber, (dotMatrix || dusk) && styles.accentValue,
                daylight && styles.daylightRecord]}>{countFormat.format(recap.progress.recordCount)}</Text>
              <Text style={[styles.detail, styles.weekCentered]} accessibilityLabel="Personal records">PRs</Text>
            </View>
            <View style={[styles.weekStat, pop && styles.popStat, pop && { backgroundColor: colors.secondaryContainer }]}>
              {pop && <MaterialCommunityIcons name="layers-triple-outline" size={20} color={colors.onSurface} accessible={false} />}
              <Text style={[styles.weekValue, weeklyNumber]}>{countFormat.format(recap.training.workingSets)}</Text>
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

function CalendarGoalRing({ count, goal, visible, compact, fontScale }: {
  count: number;
  goal: number;
  visible: boolean;
  compact: boolean;
  fontScale: number;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const fraction = Math.min(count / goal, 1);
  const progress = useRef(new Animated.Value(fraction)).current;
  const size = (compact ? 39 : 46) + 22 * Math.max(0, Math.min(fontScale, 1.8) - 1);

  useLayoutEffect(() => {
    if (reduced) {
      progress.setValue(fraction);
      return;
    }
    if (!visible) return;
    const fill = Animated.timing(progress, {
      toValue: fraction, duration: 360, easing: motion.enter, useNativeDriver: false, isInteraction: false,
    });
    fill.start();
    return () => fill.stop();
  }, [fraction, progress, reduced, visible]);

  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.calendarRing, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 48 48" style={StyleSheet.absoluteFill}>
        <Circle cx={24} cy={24} r={calendarRingRadius} stroke={colors.outlineVariant} strokeWidth={3} fill="none" />
        <AnimatedCircle cx={24} cy={24} r={calendarRingRadius} origin="24, 24" rotation={-90}
          stroke={colors.primary} strokeLinecap="round" strokeWidth={3} fill="none"
          strokeDasharray={[calendarRingLength, calendarRingLength]}
          strokeDashoffset={progress.interpolate({ inputRange: [0, 1], outputRange: [calendarRingLength, 0] })}
          strokeOpacity={progress.interpolate({ inputRange: [0, 0.06], outputRange: [0, 1], extrapolate: 'clamp' })} />
      </Svg>
      <Text maxFontSizeMultiplier={1.8} style={[styles.calendarCount, compact && styles.spreadCalendarCount]}>
        {countFormat.format(count)}/{countFormat.format(goal)}
      </Text>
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

const useStyles = createThemedStyles(({ display, colors, depth }) => StyleSheet.create({
  popStart: { backgroundColor: '#B9AEFF', minHeight: 122, paddingEnd: 6, paddingStart: 20, gap: 2 },
  popBackground: { ...StyleSheet.absoluteFill, overflow: 'hidden', borderRadius: 28 },
  swoop: { position: 'absolute', width: 330, height: 230, borderRadius: 165, backgroundColor: '#A297F0', right: -107, bottom: -163 },
  popTitle: { color: '#241D3D', fontSize: 26, letterSpacing: -0.7 },
  popInk: { color: '#241D3D', marginTop: 3 },
  go: { marginTop: 10, width: 47, height: 34, borderRadius: 22, backgroundColor: '#241D3D', alignItems: 'center', justifyContent: 'center' },
  popWeek: { padding: 0, backgroundColor: 'transparent' },
  popWeekTitle: { fontSize: 22, letterSpacing: -0.5 },
  popStats: { columnGap: 7 },
  popStat: { borderRadius: 23, paddingVertical: 12, gap: 3 },
  popNumber: { fontSize: 23, letterSpacing: -0.7 },
  grid: { gap: 14, paddingTop: 5, paddingBottom: 4 },
  comicPage: { gap: 9, paddingTop: 0 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerDate: { flexShrink: 1, color: colors.onSurface, fontSize: 14, fontWeight: '700', ...display },
  dateline: { justifyContent: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.onSurface, paddingVertical: 5 },
  editionDate: { color: colors.onSurfaceVariant, textAlign: 'center', fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  dateDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  dotDate: { fontFamily: monoFont, fontSize: 20, fontWeight: '400', textTransform: 'uppercase' },
  dotFont: { fontFamily: dotMatrixFont, fontWeight: 'normal' },
  daylightDate: { fontFamily: roundedFont, backgroundColor: colors.tertiaryContainer, color: colors.onTertiaryContainer,
    paddingHorizontal: 11, paddingVertical: 4, borderRadius: 10 },
  duskDateRow: { alignSelf: 'flex-start', borderBottomWidth: 1, borderColor: colors.primary, paddingBottom: 4 },
  duskDate: { color: colors.primary, letterSpacing: 0.35 },
  start: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16,
    paddingVertical: 10, borderRadius: 28, backgroundColor: colors.primary, boxShadow: depth.raised },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  startText: { color: colors.onPrimary, fontSize: 18, fontWeight: '800', ...display },
  startContext: { color: colors.onPrimary, fontSize: 13 },
  daylightStart: { backgroundColor: colors.tertiaryContainer },
  daylightInk: { color: colors.onTertiaryContainer },
  daylightAction: { color: colors.onTertiaryContainer, fontFamily: roundedFont },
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
    justifyContent: 'center', backgroundColor: 'transparent', borderWidth: 0 },
  spreadCalendarTitle: { fontSize: 13 },
  spreadCalendarCount: { fontSize: 11 },
  spreadDays: { gap: 1 },
  spreadDayNumber: { minHeight: 21 },
  spreadDayLabel: { fontSize: 10 },
  comicProfile: { backgroundColor: colors.secondaryContainer, paddingVertical: 6, paddingHorizontal: 10 },
  comicHeading: { fontStyle: 'italic', fontWeight: '900', textTransform: 'uppercase' },
  comicCalendar: { borderRadius: 2, borderWidth: 2, borderColor: colors.onSurface, backgroundColor: colors.surfaceHigh },
  lastWorkout: { borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  weekSummary: { padding: 14, gap: 9 },
  weekStats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 8 },
  weekStat: { flexGrow: 1, flexBasis: 0, minWidth: 66, alignItems: 'center', gap: 2 },
  weekCentered: { textAlign: 'center' },
  weekValue: { color: colors.onSurface, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'], textAlign: 'center', ...display },
  dotWeekTitle: { fontFamily: monoFont, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase' },
  dotValue: { fontFamily: monoFont, fontSize: 23, fontWeight: '400' },
  accentValue: { color: colors.primary },
  daylightHeading: { fontFamily: roundedFont },
  daylightValue: { fontFamily: roundedFont, fontSize: 23 },
  daylightRecord: { color: colors.onTertiaryContainer, backgroundColor: colors.tertiaryContainer,
    paddingHorizontal: 9, borderRadius: 7 },
  duskHeading: { fontFamily: newspaperSerif },
  duskValue: { fontFamily: newspaperSerif, fontSize: 23 },
  printColumn: { borderRadius: 0, borderTopWidth: 2, borderBottomWidth: 1, borderColor: colors.outline, boxShadow: 'none', backgroundColor: colors.surface },
  lastRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  sectionTitle: { color: colors.onSurface, fontSize: 18, fontWeight: '800', ...display },
  kicker: { color: colors.chartLine, fontSize: 12, letterSpacing: 1.25, textTransform: 'uppercase' },
  headline: { fontFamily: newspaperSerif, fontSize: 24, fontWeight: '700' },
  lastName: { color: colors.onSurface, fontSize: 16, fontWeight: '700', marginTop: 2, ...display },
  detail: { color: colors.onSurfaceVariant, fontSize: 13 },
  calendar: { minHeight: 48, gap: 8, paddingVertical: 10, paddingHorizontal: 13,
    borderRadius: 24, borderWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.surfaceContainer },
  popCalendar: { borderWidth: 0, backgroundColor: colors.surfaceContainer },
  printCalendar: { borderRadius: 0, borderTopWidth: 2, borderColor: colors.outline },
  newspaperRowTitle: { fontFamily: newspaperSerif, fontSize: 20 },
  calendarRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  calendarTitle: { flex: 1, minWidth: 0 },
  calendarRing: { alignItems: 'center', justifyContent: 'center' },
  calendarCount: { color: colors.onSurface, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  days: { flexDirection: 'row', gap: 4, borderTopWidth: 1, borderColor: colors.outlineVariant, paddingTop: 8 },
  day: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  dayNumber: { width: '100%', maxWidth: 32, minHeight: 28, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderRadius: 16, borderColor: 'transparent' },
  dayTrained: { backgroundColor: colors.primaryContainer },
  dayToday: { borderColor: colors.primary },
  dayCheck: { height: 13 },
  dayLabel: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600' },
  dateNumber: { color: colors.onSurface, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'center' },
  dateToday: { color: colors.primary, fontWeight: '800' },
  shortcuts: { borderRadius: 24, backgroundColor: colors.surfaceContainer, boxShadow: depth.recessed, paddingVertical: 3 },
  comicShortcutStrip: { flexDirection: 'row', gap: 2, paddingVertical: 0, backgroundColor: colors.onSurface },
  comicTile: { flex: 1, minWidth: 0, alignItems: 'flex-start', flexDirection: 'column', gap: 5, padding: 8, minHeight: 90 },
  comicTileTitle: { fontSize: 14, fontWeight: '900', fontStyle: 'italic' },
  shortcut: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9 },
  rowTitle: { color: colors.onSurface, fontSize: 16, fontWeight: '700', ...display },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.outlineVariant, marginHorizontal: 16 },
}));
