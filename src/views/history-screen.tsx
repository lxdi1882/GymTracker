import { useRef, useState } from 'react';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { ActivityIndicator, I18nManager, type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';

import { Disclosure, MotionPressable, Reveal } from '../motion';
import { exerciseName, type Exercise } from '../exercises';
import { dateForDay, muscleSetBreakdown, workoutChartTarget, type HistoryMonth, type HistoryRankSummary, type HistorySession, type HistoryWorkout } from '../history';
import type { LiftChartTarget } from '../progression';
import { isRestDay } from '../weekly-workouts';
import { recordsLabel } from '../ranking/ranking';
import { benchmarkVersion, describeHighlight, describeSessionGrade, describeWorkingSet, hasStrengthRank, personalEstimate } from '../ranking/workout-results';
import { useWeightUnit } from '../weight-unit-context';
import { displayWeight, formatWeight } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { useHistoryViewModel } from '../view-models/use-history-view-model';
import { splitName } from '../training-plan';
import { inCompletionOrder, formatElapsed, formatSessionMinutes, loggedSetGaps, sessionVolume } from '../workout';
import { MuscleSplitCard } from './muscle-split-screen';
import { Bounce, ink, mango, marine, mint, paper } from './rhythm';
import { WorkoutActions } from './workout-actions';

const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const countFormat = new Intl.NumberFormat();
const compactVolumeFormat = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const weekdays = Array.from({ length: 7 }, (_, index) =>
  weekdayFormat.format(new Date(2026, 10, 23 + index, 12)),
);

function workoutLabel(count: number) {
  return count === 1 ? '1 workout' : `${countFormat.format(count)} workouts`;
}

function workoutDuration(seconds: number) {
  return seconds > 0 ? ` · ${Math.max(1, Math.round(seconds / 60))} min` : '';
}

function MonthTotals({ month }: { month: HistoryMonth }) {
  const styles = useStyles();
  const unit = useWeightUnit();
  const duration = month.durationSeconds > 0 && month.durationSeconds < 60
    ? '<1 min' : formatSessionMinutes(month.durationSeconds * 1000);
  const sets = countFormat.format(month.workingSets);
  const weight = compactVolumeFormat.format(displayWeight(month.volumeKg, unit));
  const volume = month.estimatedVolume ? `≈${weight}` : weight;
  const volumeLabel = month.estimatedVolume ? 'estimated working volume' : 'working volume';

  return (
    <View style={styles.monthStats}>
      {[
        ['Workouts', month.workouts.toLocaleString()], ['Vol. (' + unit + ')', volume], ['Time', duration], ['Sets', sets],
      ].map(([label, value], i) => (
        <Bounce delay={55 * i} key={label} style={[styles.stat, (i === 1 || i === 2) && { flexGrow: 2 }]}>
          <Text style={[styles.monthValue, value.length > 5 && { fontSize: 16 }]} adjustsFontSizeToFit
            accessibilityLabel={i === 1 ? volumeLabel + ' ' + formatWeight(month.volumeKg, unit) : undefined}>{value}</Text>
          <Text style={styles.monthCaption}>{label}</Text>
        </Bounce>
      ))}
    </View>
  );

}

function HistoryStatus({ error, loading, onRetry }: { error: boolean; loading: string; onRetry: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return error ? (
    <MotionPressable accessibilityRole="button" onPress={onRetry} style={styles.status}>
      <Text style={styles.accent}>Couldn’t load. Tap to retry.</Text>
    </MotionPressable>
  ) : (
    <View accessibilityLiveRegion="polite" style={styles.status}>
      <ActivityIndicator size="small" color={colors.primary} />
      <Text style={styles.muted}>{loading}</Text>
    </View>
  );
}

function RankPills({ rank }: { rank: HistoryRankSummary }) {
  const { colors } = useTheme();
  const styles = useStyles();
  if (!rank.recordCount) return null;
  return (
    <View style={styles.pills}>
      <View style={[styles.pill, styles.prPill]}>
        <MaterialCommunityIcons name="trophy-outline" size={15} color={colors.onTertiaryContainer} accessible={false} />
        <Text style={styles.prInk}>{rank.recordCount} {rank.recordCount === 1 ? 'PR' : 'PRs'}</Text>
      </View>
    </View>
  );
}

function SessionCard({ session, catalog, open, onToggle, onOptions, rank, children, onLayout, onOpened }: {
  session: HistorySession;
  catalog: Exercise[];
  open: boolean;
  onToggle: () => void;
  onOptions: () => void;
  rank?: HistoryRankSummary;
  onLayout?: (event: LayoutChangeEvent) => void;
  onOpened?: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const time = timeFormat.format(new Date(session.completedAt));
  const count = session.lifts.reduce((total, lift) => total + lift.totalSets, 0);
  const name = session.routineName || (session.split ? splitName(session.split) : 'Workout');
  const preview = session.lifts.slice(0, 2).map(lift => exerciseName(lift.exerciseId, catalog)).join(' · ');
  const hiddenLifts = Math.max(0, session.lifts.length - 2);

  return (
    <View style={[styles.session, open && styles.openSession]} onLayout={onLayout}>
      <View style={styles.summaryRow}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${open ? 'Hide details for' : 'View'} workout at ${time}${rank?.grade ? `, ${rank.legacy ? 'legacy ' : ''}grade ${rank.grade}` : ''}`}
          onPress={onToggle}
          style={styles.summary}
        >
          <View style={styles.sessionHeader}>
            <View style={[styles.grade, !rank?.grade ? styles.ungraded : rank.recordCount > 0 ? styles.prPill : styles.rankedGrade]}>
              {rank?.grade ? (
                <Text style={[styles.gradeText, rank.recordCount > 0 ? styles.prInk : styles.gradeInk]}>{rank.grade}</Text>
              ) : (
                <MaterialCommunityIcons name="dumbbell" size={23} color={colors.primary} accessible={false} />
              )}
            </View>
            <View style={styles.sessionHeading}>
              <Text style={styles.sessionTime}>{name}</Text>
              <Text style={styles.muted}>{time}{workoutDuration(session.durationSeconds)} · {count} {count === 1 ? 'set' : 'sets'}</Text>
            </View>
            <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={24} color={colors.primary} accessible={false} />
          </View>
          {rank && <RankPills rank={rank} />}
          {!open && preview && <Text style={styles.preview} numberOfLines={2}>{preview}{hiddenLifts > 0 ? ` · +${hiddenLifts} more` : ''}</Text>}
        </MotionPressable>
        <MotionPressable accessibilityRole="button" accessibilityLabel={`Workout options for ${time}`}
          onPress={onOptions} style={styles.options}>
          <MaterialCommunityIcons name="dots-vertical" size={22} color={colors.primary} accessible={false} />
        </MotionPressable>
      </View>
      <Disclosure open={open} onOpened={onOpened}>{children}</Disclosure>
    </View>
  );
}

const estimateFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
function WorkoutDetails({ detail, catalog, onProgress, onReplay }: {
  onReplay: (detail: HistoryWorkout) => void;
  detail: HistoryWorkout;
  catalog: Exercise[];
  onProgress: (exerciseId: string, target?: LiftChartTarget) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const { workout, rank, assessment } = detail;
  const [expanded, setExpanded] = useState(false);
  const exercises = inCompletionOrder(workout.exercises);
  const gaps = loggedSetGaps(workout.exercises);
  const volume = sessionVolume(workout.exercises);
  const legacyResults = new Map(rank?.lifts.map((lift) => [lift.exerciseId, lift]));
  const training = assessment ?? rank;
  const checkIn = [
    workout.lightDay ? 'Light Day' : undefined,
    workout.sleepRating !== undefined ? `Sleep ${workout.sleepRating}/5` : undefined,
    workout.energyRating !== undefined ? `Energy ${workout.energyRating}/5` : undefined,
  ].filter(Boolean).join(' · ');
  return (
    <View style={styles.details}>
      <View style={styles.resultMeta}>
        <MotionPressable accessibilityRole="button" onPress={() => onReplay(detail)} style={styles.replay} pressCorners={[28, 16]}>
          <MaterialCommunityIcons name="play-circle-outline" color={colors.onPrimary} size={21} />
          <Text style={styles.replayText}>Replay recap</Text>
        </MotionPressable>
        <MotionPressable accessibilityRole="button" onPress={() => setExpanded(!expanded)}
          accessibilityState={{ expanded }} style={styles.more}>
          <Text style={styles.metaStrong}>{expanded ? 'Less detail' : 'More detail'}</Text>
          <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} color={colors.onPrimaryContainer} size={18} />
        </MotionPressable>
      </View>
      {!!checkIn && <Text style={styles.metaStrong}>{checkIn}</Text>}
      {workout.note && (
        <View style={styles.note}>
          <MaterialCommunityIcons name="note-text-outline" size={20} color={colors.primary} accessible={false} />
          <Text style={styles.noteText}>{workout.note}</Text>
        </View>
      )}
      <View style={styles.resultMeta}>
        <Text style={styles.metaStrong}>{volume.label} · {formatWeight(volume.kg, unit)}</Text>
        {training && <Text style={styles.metaStrong}>Training Level {training.training.level}</Text>}
        {training?.newTrainingDay && <Text style={styles.ppInk}>+1 training day</Text>}
      </View>
      {expanded && (assessment ? <>
        <Text style={styles.muted}>{describeSessionGrade(assessment)}</Text>
        {!!assessment.plannedSets && <Text style={styles.muted}>{assessment.completedSets}/{assessment.plannedSets} planned sets completed</Text>}
        {assessment.context && assessment.badgeChanges.some(({ exerciseId }) => hasStrengthRank(exerciseId)) &&
          <Text style={styles.muted}>Strength rank comparison at {formatWeight(assessment.context.bodyweightKg, unit)}</Text>}
        {assessment.badgeChanges.filter(({ exerciseId }) => hasStrengthRank(exerciseId)).map((badge) => (
          <Text key={badge.exerciseId} style={styles.metaStrong}>
            {exerciseName(badge.exerciseId, catalog)} · {assessment.benchmarkVersion === benchmarkVersion ? '' : 'Legacy '}{badge.name}
            {badge.set ? ` · ${describeWorkingSet(badge.exerciseId, badge.set, unit)}` : ''}
          </Text>
        ))}
      </> : rank ? <Text style={styles.muted}>Legacy grade · {rank.grade}</Text> : <Text style={styles.muted}>No saved session grade.</Text>)}
      {exercises.map(({ exerciseId, sets }) => {
        const lift = legacyResults.get(exerciseId);
        const record = lift ? recordsLabel(lift) : null;
        const target = workoutChartTarget(workout, sets, exerciseId);
        const name = exerciseName(exerciseId, catalog);
        return (
          <View key={exerciseId} style={styles.detailLift}>
            <MotionPressable accessibilityRole="button" accessibilityLabel={`View ${name} in Progress`}
              onPress={() => onProgress(exerciseId, target ?? undefined)} style={styles.liftButton}>
              <View style={styles.sessionHeading}>
                <Text style={styles.liftName}>{name}</Text>
                {expanded && target?.metric === 'weight' && <Text style={styles.muted}>Top weight · strength uses 1–10 reps</Text>}
                {expanded && !target && <Text style={styles.muted}>No weighted working sets to plot for this workout</Text>}
              </View>
              <MaterialCommunityIcons name="chart-line" size={21} color={colors.primary} accessible={false} />
            </MotionPressable>
            {record && (
              <View style={styles.pills}>
                {record && <View style={[styles.pill, styles.prPill]}><Text style={styles.prInk}>{record}</Text></View>}
              </View>
            )}
            {assessment?.highlights.filter(item => item.exerciseId === exerciseId).map((item, index) =>
              <Text key={index} style={styles.accent}>{describeHighlight(item, id => exerciseName(id, catalog), unit)}</Text>)}
            {sets.map((set, index) => {
              const score = personalEstimate(exerciseId, set);
              const planned = assessment?.plan.find((entry) => entry.exerciseId === exerciseId && entry.slot === set.routineSlot)?.target;
              const gap = gaps.get(set);
              return (
                <View key={index} style={styles.setRow}>
                  <Text style={styles.muted}>{set.isWarmup ? 'Warm-up' : `Set ${index + 1}`}</Text>
                  <Text style={styles.accent}>{describeWorkingSet(exerciseId, set, unit)}</Text>
                  {expanded && gap !== undefined && <Text style={styles.gap}>{formatElapsed(gap)} since previous log</Text>}
                  {expanded && (planned?.weightKg !== undefined || planned?.pinLevel !== undefined) && planned.minReps !== undefined && (
                    <Text style={styles.muted}>Target · {(planned.pinLevel === undefined ? formatWeight(planned.weightKg!, unit) : `Pin ${planned.pinLevel}`)} × {planned.minReps}{planned.maxReps ? `–${planned.maxReps}` : ''}</Text>
                  )}
                  {expanded && score !== null && <Text style={styles.score}>Est. max {formatWeight(score, unit, estimateFormat)}</Text>}
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

export function HistoryScreen({ nested, catalog, initialDay, initialWorkoutId, firstTrainingWeek, currentWeek, revision, onChanged, onProgress, onReplay, onRecords, onWorkoutJump }: {
  catalog: Exercise[];
  nested?: boolean;
  onReplay: (detail: HistoryWorkout) => void;
  onRecords: () => void;
  initialDay?: string;
  initialWorkoutId?: string;
  firstTrainingWeek?: string;
  currentWeek: string;
  onProgress: (exerciseId: string, target?: LiftChartTarget) => void;
  onWorkoutJump: (offset: number) => void;
  revision: number;
  onChanged: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const jumpedToWorkout = useRef(false);
  const dayOffset = useRef(0);
  const workoutOffset = useRef(0);
  const history = useHistoryViewModel(initialDay, initialWorkoutId, revision);
  const [options, setOptions] = useState<HistorySession | null>(null);
  const [notice, setNotice] = useState('');
  const markers = new Map(history.markedDays?.map((entry) => [entry.day, entry]));
  const hasRecords = history.markedDays?.some(({ recordCount }) => recordCount);
  const rest = (day: string) => !!history.markedDays && isRestDay(day, firstTrainingWeek, currentWeek, markers.get(day)?.workoutCount ?? 0);
  const muscles = history.dayResult.data && muscleSetBreakdown(history.dayResult.data.flatMap(({ lifts }) => lifts), catalog);
  const dayHeading = history.selectedDay === history.today ? 'Today' : dayFormat.format(dateForDay(history.selectedDay));

  return (
    <>
      <View style={styles.historyHeading}>
        {!nested && <Text accessibilityRole="header" style={styles.historyTitle}>History</Text>}
        <MotionPressable accessibilityRole="button" onPress={onRecords} pressCorners={[28, 16]} style={styles.recordsLink}>
          <MaterialCommunityIcons name="trophy-outline" size={20} color={colors.onTertiaryContainer} />
          <Text style={styles.prInk}>Records</Text>
        </MotionPressable>
      </View>
      <View style={styles.calendar}>
        <View style={styles.monthHeader}>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => { setNotice(''); history.shiftMonth(-1); }}
            style={styles.monthArrow}
          >
            <View style={styles.monthArrowIcon}>
              <MaterialCommunityIcons name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'} color={colors.primary} size={18} accessible={false} aria-hidden />
            </View>
          </MotionPressable>
          <Reveal change={history.month} distance={5} style={styles.monthTitle}>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.month}>
              {monthFormat.format(dateForDay(history.month))}
            </Text>
          </Reveal>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            accessibilityState={{ disabled: history.month >= history.currentMonth }}
            disabled={history.month >= history.currentMonth}
            onPress={() => { setNotice(''); history.shiftMonth(1); }}
            style={[styles.monthArrow, history.month >= history.currentMonth && styles.disabled]}
          >
            <View style={styles.monthArrowIcon}>
              <MaterialCommunityIcons name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'} color={colors.primary} size={18} accessible={false} aria-hidden />
            </View>
          </MotionPressable>
        </View>
        <View style={styles.week}>
          {weekdays.map((label, index) => <Text key={index} style={styles.weekday} numberOfLines={1}>{label}</Text>)}
        </View>
        <Reveal change={history.month} distance={5} springFade>
          {Array.from({ length: history.days.length / 7 }, (_, row) => (
            <View key={row} style={styles.week}>
              {history.days.slice(row * 7, row * 7 + 7).map((day, index) => {
                if (!day) return <View key={index} style={styles.dayCell} />;
                const marker = markers.get(day);
                const count = marker?.workoutCount ?? 0;
                const records = marker?.recordCount ?? 0;
                const routineName = marker?.routineName;
                const selected = day === history.selectedDay;
                const resting = rest(day);
                const content = (
                  <>
                    <Text numberOfLines={1} style={[styles.dayNumber, count > 0 && styles.trainedNumber, selected && styles.selectedNumber]}>{Number(day.slice(-2))}</Text>
                    {records > 0 && <View style={[styles.marker, styles.recordMarker, styles.dayMarker]} />}
                  </>
                );
                return (
                  <MotionPressable
                    key={day}
                    accessibilityRole="button"
                    accessibilityLabel={`${dayFormat.format(dateForDay(day))}${day === history.today ? ', today' : ''}${resting ? ', rest day' : history.markedDays ? `, ${workoutLabel(count)}` : ''}${routineName ? `, ${routineName}` : ''}${records ? `, ${records} personal ${records === 1 ? 'record' : 'records'}` : ''}`}
                    accessibilityState={{ selected }}
                    onPress={() => { if (!selected) { setNotice(''); history.selectDay(day); } }}
                    style={[styles.dayCell]}
                  >
                    <View style={[
                      styles.day,
                      count > 0 && styles.workoutDay,
                      day === history.today && styles.today,
                      selected && styles.selected,
                    ]}>
                      {selected ? <Reveal change={day} distance={4} style={styles.dayContent}>{content}</Reveal>
                        : <View style={styles.dayContent}>{content}</View>}
                    </View>
                  </MotionPressable>
                );
              })}
            </View>
          ))}
          <View style={styles.calendarFooter}>
            <View style={styles.legendGroup}>
              <View style={styles.legend}><View style={[styles.marker, styles.trained]} /><Text style={styles.muted}>Workout</Text></View>
              {!!hasRecords && <View style={styles.legend}><View style={[styles.marker, styles.recordMarker]} /><Text style={styles.muted}>PR day</Text></View>}
            </View>
            {history.selectedDay !== history.today && (
              <MotionPressable accessibilityRole="button" onPress={() => { setNotice(''); history.goToToday(); }} style={styles.todayButton}>
                <Text style={styles.accent}>Today</Text>
              </MotionPressable>
            )}
          </View>
          {history.monthResult.data ? <MonthTotals key={history.month} month={history.monthResult.data} />
            : <HistoryStatus loading="Loading month…" error={history.monthResult.error} onRetry={history.monthResult.retry} />}
        </Reveal>
      </View>

      {history.markedDays && (
        <View onLayout={(event) => { dayOffset.current = event.nativeEvent.layout.y; }}>
          <Reveal change={history.selectedDay} style={styles.daily}>
            <View style={styles.dailyHeading}>
              <Text accessibilityRole="header" style={styles.dayHeading}>{dayHeading}</Text>
              {history.dayResult.data && <Text style={styles.muted}>
                {rest(history.selectedDay) ? 'Rest day' : workoutLabel(history.dayResult.data.length)}
              </Text>}
            </View>
            {!!notice && (
              <Reveal change={notice} style={styles.notice}>
                <Text accessibilityLiveRegion="polite" style={styles.ppInk}>{notice}</Text>
              </Reveal>
            )}
            {!history.dayResult.data ? (
              <HistoryStatus loading="Loading day…" error={history.dayResult.error} onRetry={history.dayResult.retry} />
            ) : history.dayResult.data.length === 0 ? (
              <View style={styles.empty}><Text style={styles.muted}>No workouts logged on this day.</Text></View>
            ) : history.dayResult.data.map((session) => {
              const open = history.openedWorkout === session.id;
              const detail = open ? history.workoutResult.data : undefined;
              const jump = open && session.id === initialWorkoutId;
              return (
                <SessionCard key={session.id} session={session} catalog={catalog} open={open}
                  rank={session.rank} onToggle={() => history.toggleWorkout(session.id)}
                  onOptions={() => setOptions(session)}
                  onLayout={jump ? (event) => { workoutOffset.current = event.nativeEvent.layout.y; } : undefined}
                  onOpened={jump && detail ? () => {
                    if (jumpedToWorkout.current) return;
                    jumpedToWorkout.current = true;
                    onWorkoutJump(Math.max(0, dayOffset.current + workoutOffset.current - 8));
                  } : undefined}>
                  {detail === undefined ? (
                    <HistoryStatus loading="Loading workout…" error={history.workoutResult.error} onRetry={history.workoutResult.retry} />
                  ) : detail === null ? (
                    <Text style={styles.muted}>This workout is no longer available.</Text>
                  ) : (
                    <WorkoutDetails key={session.id} detail={detail} onReplay={onReplay} catalog={catalog} onProgress={onProgress} />
                  )}
                </SessionCard>
              );
            })}
            {!!muscles?.total && <MuscleSplitCard key={history.selectedDay} split={muscles} />}
          </Reveal>
        </View>
      )}
      {options && (
        <WorkoutActions session={options} catalog={catalog} onClose={() => setOptions(null)}
          onChanged={(change) => {
            history.preserveDayAfterChange(change === 'deleted', options.id);
            setNotice(change === 'deleted' ? 'Workout deleted' : 'Workout updated');
            setOptions(null);
            onChanged();
          }} />
      )}
    </>
  );
}

const useStyles = createThemedStyles(({ display, pop, colors, depth }) => StyleSheet.create({
  historyHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  historyTitle: { fontWeight: '800', ...display, fontSize: 34, letterSpacing: -1, color: colors.onSurface },
  recordsLink: { marginStart: 'auto', backgroundColor: colors.tertiaryContainer, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, minHeight: 48 },
  replay: { backgroundColor: colors.primary, flexDirection: 'row', gap: 6, paddingHorizontal: 16, minHeight: 48, alignItems: 'center' },
  replayText: { color: colors.onPrimary, fontWeight: '700', ...display, fontSize: 16 },
  more: { flexDirection: 'row', minHeight: 48, alignItems: 'center', gap: 4 },
  monthStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, backgroundColor: pop ? marine : colors.chartSurface, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 8 },
  stat: { flexGrow: 1, flexBasis: '20%', minWidth: 54, gap: 2, alignItems: 'center' },
  monthValue: { fontWeight: '800', ...display, fontSize: 20, textAlign: 'center', letterSpacing: -0.5, color: pop ? paper : colors.chartInk, maxWidth: '100%' },
  monthCaption: { textAlign: 'center', fontSize: 12, fontWeight: '600', color: pop ? mint : colors.chartInk },
  calendar: { marginHorizontal: -8, marginTop: -8, backgroundColor: colors.surfaceContainer, boxShadow: depth.raised, borderRadius: 28, padding: 8, gap: 4 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, paddingHorizontal: 3 },
  monthArrow: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 18 },
  monthArrowIcon: { width: 39, height: 39, justifyContent: 'center', alignItems: 'center', borderRadius: 24,
    backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  disabled: { opacity: 0.36 },
  monthTitle: { flexShrink: 1 },
  month: { color: colors.onSurface, textAlign: 'center', fontSize: 20, fontWeight: '700', flexShrink: 1, ...display },
  week: { flexDirection: 'row', alignItems: 'stretch' },
  weekday: { flex: 1, color: colors.onSurfaceVariant, fontSize: 11, fontWeight: '600', textAlign: 'center', paddingVertical: 6 },
  dayCell: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  day: { width: '94%', maxWidth: 42, minHeight: 42, justifyContent: 'center', alignItems: 'center', borderRadius: 24, borderWidth: 1, borderColor: 'transparent' },
  dayContent: { width: '100%', minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  workoutDay: { backgroundColor: pop ? mint : colors.primaryContainer },
  today: { borderColor: colors.outline, borderWidth: 2 },
  selected: { backgroundColor: pop ? mango : colors.primary, borderColor: pop ? ink : colors.primary, borderWidth: 2 },
  dayNumber: { color: colors.onSurface, fontSize: 16, fontWeight: '600', ...display, fontVariant: ['tabular-nums'] },
  trainedNumber: { color: pop ? ink : colors.onPrimaryContainer },
  selectedNumber: { color: pop ? ink : colors.onPrimary, fontWeight: '800' },
  marker: { width: 10, height: 10, borderRadius: 5 },
  trained: { backgroundColor: pop ? mint : colors.primary },
  dayMarker: { position: 'absolute', right: 0, top: 0 },
  recordMarker: { backgroundColor: pop ? mango : colors.onTertiaryContainer, borderWidth: 1.5, borderColor: pop ? ink : colors.tertiaryContainer, borderRadius: 2, transform: [{ rotate: '45deg' }] },
  calendarFooter: { minHeight: 40, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 9 },
  legendGroup: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 13 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  todayButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  daily: { gap: 12 },
  dailyHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 },
  dayHeading: { color: colors.onSurface, fontSize: 22, fontWeight: '700', ...display },
  note: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 14, padding: 9, backgroundColor: colors.surfaceContainer },
  noteText: { flex: 1, color: colors.onSurface, fontSize: 14 },
  session: { backgroundColor: colors.surfaceContainer, boxShadow: depth.compact, borderRadius: 21, padding: 11 },
  openSession: { backgroundColor: colors.primaryContainer },
  summaryRow: { flexDirection: 'row', alignItems: 'flex-start' },
  options: { minHeight: 48, width: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  notice: { borderRadius: 14, backgroundColor: colors.secondaryContainer, paddingHorizontal: 12, paddingVertical: 9 },
  summary: { flex: 1, gap: 8, padding: 3, minHeight: 48 },
  sessionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sessionHeading: { flex: 1, gap: 3 },
  sessionTime: { color: colors.onSurface, fontSize: 17, fontWeight: '800', ...display },
  grade: { minWidth: 49, minHeight: 47, borderRadius: pop ? 25 : 15, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6, flexShrink: 1 },
  ungraded: { backgroundColor: colors.primaryContainer, boxShadow: depth.recessed },
  rankedGrade: { backgroundColor: colors.chartSurface },
  gradeText: { fontSize: 21, fontWeight: '900', ...display },
  gradeInk: { color: colors.chartInk },
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 13 },
  ppInk: { color: colors.onSecondaryContainer, fontSize: 13, fontWeight: '800' },
  prPill: { backgroundColor: colors.tertiaryContainer },
  prInk: { color: colors.onTertiaryContainer, fontWeight: '800' },
  preview: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  liftName: { color: colors.onSurface, fontSize: 15, fontWeight: '800' },
  muted: { color: colors.onSurfaceVariant, fontSize: 13 },
  accent: { color: colors.primary, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  details: { paddingTop: 10, gap: 8 },
  resultMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 3 },
  metaStrong: { color: colors.onPrimaryContainer, fontSize: 13, fontWeight: '800' },
  detailLift: { gap: 6, backgroundColor: colors.surfaceContainer, borderRadius: 15, paddingHorizontal: 10, paddingBottom: 9, boxShadow: depth.recessed },
  liftButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  setRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 7 },
  gap: { color: colors.onSurfaceVariant, fontSize: 12, fontVariant: ['tabular-nums'] },
  score: { color: colors.onSurfaceVariant, fontSize: 12, marginStart: 'auto', fontVariant: ['tabular-nums'] },
  empty: { backgroundColor: colors.surfaceHigh, borderRadius: 15, padding: 14, boxShadow: depth.recessed },
  status: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
}));
