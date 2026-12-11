import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exerciseName, type Exercise } from '../exercises';
import { MotionPressable, ReducedMotion, motion, nativeMotion } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';
import { createThemedStyles, useTheme } from '../theme';
import { elapsedWorkoutMs, formatElapsed, formatSessionMinutes, loggedSetGaps, sessionVolume, type WorkoutDraft } from '../workout';

function useTimerNow(anchor: number | null) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (anchor === null) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    function update(active: boolean) {
      clearInterval(interval);
      if (active) {
        setNow(Date.now());
        interval = setInterval(() => setNow(Date.now()), 1000);
      }
    }
    update(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
    const subscription = AppState.addEventListener('change', (state) => update(state === 'active'));
    return () => { clearInterval(interval); subscription.remove(); };
  }, [anchor]);

  return now;
}

const headerMotion = { useNativeDriver: nativeMotion, isInteraction: false };

export function WorkoutTimers({ draft, totalSets, restSince, workingSets, planned, currentExercise, feedback,
  onJump, onOpen }: {
  draft: WorkoutDraft;
  totalSets: number;
  restSince: number | null;
  workingSets: number;
  planned?: { done: number; total: number };
  currentExercise?: { id: string; name: string; index: number };
  feedback?: { warmup: boolean; exerciseDone: boolean };
  onJump: () => void;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const resting = restSince !== null;
  const now = useTimerNow(restSince ?? draft.runningSinceMs);
  const fraction = planned ? planned.done / planned.total : 0;
  const progress = useRef(new Animated.Value(fraction)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const previousFeedback = useRef(feedback);
  const exerciseId = currentExercise?.id;
  const exerciseIndex = currentExercise?.index;
  const exerciseNameInHeader = currentExercise?.name;
  const previousExercise = useRef({ id: exerciseId, index: exerciseIndex, name: exerciseNameInHeader });
  const [outgoingTitle, setOutgoingTitle] = useState<{ name: string; travel: number }>();
  const titleOffset = useRef(new Animated.Value(0)).current;
  const titleOpacity = useRef(new Animated.Value(1)).current;
  const previousResting = useRef(resting);
  const timerScale = useRef(new Animated.Value(1)).current;

  useLayoutEffect(() => {
    const previous = previousExercise.current;
    previousExercise.current = { id: exerciseId, index: exerciseIndex, name: exerciseNameInHeader };
    if (reduced || exerciseId === undefined || previous.id === undefined || previous.id === exerciseId || !previous.name) {
      setOutgoingTitle(undefined);
      return;
    }

    const forward = (exerciseIndex ?? 0) >= (previous.index ?? 0);
    const travel = forward ? 18 : -18;
    titleOffset.setValue(travel);
    titleOpacity.setValue(0);
    setOutgoingTitle({ name: previous.name, travel });
    const animation = Animated.parallel([
      Animated.spring(titleOffset, { ...headerMotion, ...motion.release, toValue: 0 }),
      Animated.spring(titleOpacity, { ...headerMotion, ...motion.effects, overshootClamping: true, toValue: 1 }),
    ]);
    animation.start(({ finished }) => {
      if (finished) setOutgoingTitle(undefined);
    });
    return () => {
      animation.stop();
      titleOffset.setValue(0);
      titleOpacity.setValue(1);
    };
  }, [exerciseId, exerciseIndex, exerciseNameInHeader, reduced, titleOffset, titleOpacity]);

  useLayoutEffect(() => {
    const changed = previousResting.current !== resting;
    previousResting.current = resting;
    if (reduced || !changed) return;

    timerScale.setValue(resting ? 0.88 : 0.96);
    const settle = Animated.spring(timerScale, { ...headerMotion, ...motion.release, toValue: 1 });
    settle.start();
    return () => {
      settle.stop();
      timerScale.setValue(1);
    };
  }, [resting, reduced, timerScale]);

  useEffect(() => {
    if (reduced) {
      progress.setValue(fraction);
      return;
    }
    const fill = Animated.spring(progress, {
      toValue: fraction, damping: 18, stiffness: 230, mass: 0.75, overshootClamping: true,
      useNativeDriver: false, isInteraction: false,
    });
    fill.start();
    return () => fill.stop();
  }, [fraction, progress, reduced]);

  useEffect(() => {
    if (previousFeedback.current === feedback) return;
    previousFeedback.current = feedback;
    if (!feedback || feedback.warmup || reduced) {
      pulse.setValue(0);
      return;
    }
    pulse.setValue(0);
    const pop = Animated.sequence([
      Animated.spring(pulse, { ...headerMotion, ...motion.release, toValue: 1, overshootClamping: true }),
      Animated.delay(feedback.exerciseDone ? 650 : 220),
      Animated.timing(pulse, { toValue: 2, duration: 210, useNativeDriver: nativeMotion, isInteraction: false }),
    ]);
    pop.start();
    return () => {
      pop.stop();
      pulse.setValue(0);
    };
  }, [feedback, pulse, reduced]);

  const session = formatSessionMinutes(elapsedWorkoutMs(draft, now));
  const timer = resting ? formatElapsed(now - restSince) : session;
  const count = planned ? `${planned.done} of ${planned.total} sets` : `${workingSets} working ${workingSets === 1 ? 'set' : 'sets'}`;
  const showPop = !reduced && feedback && !feedback.warmup;

  return (
    <View style={styles.timerCard}>
      <View style={styles.timerLine}>
        <MotionPressable accessibilityRole={currentExercise ? 'button' : undefined}
          accessibilityLabel={currentExercise ? `Jump to ${currentExercise.name}, ${count}` : count}
          disabled={!currentExercise} onPress={onJump} style={styles.exerciseButton}>
          {currentExercise && (
            <View style={styles.exerciseName}>
              <View style={styles.exerciseTitleClip}>
                <Animated.Text style={[styles.timerLabel, {
                  opacity: titleOpacity, transform: [{ translateY: titleOffset }],
                }]} numberOfLines={1}>{currentExercise.name}</Animated.Text>
                {outgoingTitle && <Animated.Text aria-hidden pointerEvents="none" style={[
                  styles.timerLabel, styles.outgoingTitle, {
                    opacity: Animated.subtract(1, titleOpacity),
                    transform: [{ translateY: Animated.subtract(titleOffset, outgoingTitle.travel) }],
                  },
                ]} numberOfLines={1}>{outgoingTitle.name}</Animated.Text>}
              </View>
              <MaterialCommunityIcons name="arrow-down" size={14} color={colors.chartLine} accessible={false} />
            </View>
          )}
          <View style={styles.countLine}>
            <Animated.Text style={[styles.setCount, showPop && {
              opacity: pulse.interpolate({ inputRange: [0, 0.35, 1, 2], outputRange: [1, 0, 0, 1] }),
            }]}>{count}</Animated.Text>
            {showPop && <Animated.View pointerEvents="none" aria-hidden style={[styles.pop, {
              opacity: pulse.interpolate({ inputRange: [0, 0.35, 1, 2], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateY: pulse.interpolate({ inputRange: [0, 1, 2], outputRange: [5, 0, -3] }) },
                { scale: pulse.interpolate({ inputRange: [0, 0.7, 1, 2], outputRange: [0.88, feedback.exerciseDone ? 1.1 : 1.04, 1, 0.97] }) },
              ],
            }]}>
              <Text style={styles.popText} numberOfLines={1}>{feedback.exerciseDone ? 'Exercise complete' : '+1 set'}</Text>
            </Animated.View>}
          </View>
        </MotionPressable>
        <Animated.View style={[styles.timerReadout, { transform: [{ scale: timerScale }] }]}>
          <Text style={styles.setCount}>{resting ? 'Rest' : 'Session'}</Text>
          <Text style={styles.timerValue}>{timer}</Text>
        </Animated.View>
        <MotionPressable accessibilityRole="button" accessibilityLabel={`Open session log, ${totalSets} ${totalSets === 1 ? 'set' : 'sets'}, session time ${session}`}
          onPress={onOpen} style={styles.logButton}>
          <MaterialCommunityIcons name="playlist-check" size={22} color={colors.chartInk} accessible={false} />
        </MotionPressable>
      </View>
      <View accessibilityRole={planned ? 'progressbar' : undefined}
        accessibilityValue={planned ? { min: 0, max: planned.total, now: planned.done } : undefined}
        style={styles.track}>
        {planned && <Animated.View style={[styles.fill, {
          width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' }),
        }]} />}
        {showPop && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, {
          opacity: pulse.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0.42, 0] }),
        }]} />}
      </View>
    </View>
  );
}

export function SessionLogSheet({ draft, catalog, restSince, onRemove, onClose, busy, error }: {
  draft: WorkoutDraft;
  catalog: Exercise[];
  restSince: number | null;
  onRemove: (exerciseId: string, index: number) => void;
  onClose: () => void;
  busy: boolean;
  error: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const unit = useWeightUnit();
  const gaps = loggedSetGaps(draft.exercises);
  const volume = sessionVolume(draft.exercises);
  const now = useTimerNow(restSince ?? draft.runningSinceMs);
  return (
    <MotionSheet expanded busy={busy} onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text accessibilityRole="header" style={styles.sheetTitle}>Session log</Text>
            <MotionPressable accessibilityRole="button" accessibilityLabel="Close session log" onPress={() => dismiss()} disabled={busy} style={styles.iconButton}>
              <MaterialCommunityIcons name="close" size={23} color={colors.primary} accessible={false} />
            </MotionPressable>
          </View>
          <View style={styles.clocks}>
            <View style={[styles.clockTile, styles.sessionTile]}>
              <Text style={styles.logLabel}>Session time</Text>
              <Text style={styles.tileNumber}>{formatSessionMinutes(elapsedWorkoutMs(draft, now))}</Text>
            </View>
            <View style={[styles.clockTile, styles.restTile]}>
              <Text style={styles.logLabel}>Since last set</Text>
              <Text style={styles.tileNumber}>{restSince === null ? '—' : formatElapsed(now - restSince)}</Text>
            </View>
          </View>
          <Text style={styles.meta}>{volume.label} · {formatWeight(volume.kg, unit)}</Text>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <ScrollView contentContainerStyle={styles.sets}>
            {draft.exercises.length === 0 && <Text style={styles.meta}>Logged sets will appear here.</Text>}
            {draft.exercises.map(({ exerciseId, sets }) => {
              const name = exerciseName(exerciseId, catalog);
              return (
                <View key={exerciseId} style={styles.liftCard}>
                  <Text accessibilityRole="header" style={styles.liftName}>{name}</Text>
                  {sets.map((set, index) => {
                    const gap = gaps.get(set);
                    return (
                      <View key={`${set.loggedAtMs ?? 'legacy'}:${index}`} style={styles.setRow}>
                        <View style={styles.setInfo}>
                          <Text style={styles.setValue}>{set.pinLevel === undefined ? formatWeight(set.weightKg, unit) : `Pin ${set.pinLevel}`} × {set.reps}</Text>
                          <Text style={styles.meta}>
                            {set.isWarmup ? 'Warm-up' : `Set ${index + 1}`}{gap === undefined ? '' : ` · ${formatElapsed(gap)} since previous log`}
                          </Text>
                        </View>
                        <MotionPressable accessibilityRole="button" accessibilityLabel={`Remove ${name} set ${index + 1}`}
                          disabled={busy} onPress={() => onRemove(exerciseId, index)} style={styles.iconButton}>
                          <MaterialCommunityIcons name="close" size={20} color={colors.onSurfaceVariant} accessible={false} />
                        </MotionPressable>
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      )}
    </MotionSheet>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
  timerCard: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, backgroundColor: colors.chartSurface },
  timerLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  exerciseButton: { flex: 1, minHeight: 48, minWidth: 0, justifyContent: 'center', paddingStart: 2 },
  exerciseTitleClip: { flex: 1, minWidth: 0, overflow: 'hidden' },
  exerciseName: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  outgoingTitle: { position: 'absolute', top: 0, start: 0, end: 0 },
  timerLabel: { color: colors.chartInk, fontSize: 14, fontWeight: '800' },
  setCount: { color: colors.chartLine, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  countLine: { minHeight: 18, justifyContent: 'center' },
  timerReadout: { alignItems: 'flex-end', paddingHorizontal: 4, flexShrink: 1 },
  timerValue: { color: colors.chartAccent, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  logButton: { minWidth: 48, maxWidth: '25%', minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.chartGrid, marginBottom: 3 },
  fill: { height: '100%', backgroundColor: colors.chartAccent, borderRadius: 3 },
  flash: { backgroundColor: colors.chartAccent },
  pop: { position: 'absolute', start: 0, maxWidth: '100%', borderRadius: 12, paddingHorizontal: 6,
    backgroundColor: colors.primaryContainer },
  popText: { color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '800' },
  logLabel: { color: colors.onSurface, fontSize: 13, fontWeight: '700' },
  sheet: { flex: 1, paddingHorizontal: 16, gap: 10, paddingTop: 10 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  sheetTitle: { color: colors.onSurface, fontWeight: '800', fontSize: 24, flexShrink: 1 },
  iconButton: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  clocks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  clockTile: { flex: 1, minWidth: 120, padding: 10, borderRadius: 16, gap: 4, boxShadow: depth.compact },
  sessionTile: { backgroundColor: colors.primaryContainer },
  restTile: { backgroundColor: colors.secondaryContainer },
  tileNumber: { fontSize: 25, fontWeight: '900', color: colors.onSurface, fontVariant: ['tabular-nums'] },
  sets: { gap: 9, paddingTop: 3, paddingBottom: 12 },
  liftCard: { padding: 10, backgroundColor: colors.surfaceHigh, borderRadius: 18, gap: 2, boxShadow: depth.recessed },
  liftName: { color: colors.onSurface, fontSize: 17, fontWeight: '800' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
  setInfo: { flex: 1, gap: 3, paddingVertical: 5 },
  setValue: { color: colors.primary, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  meta: { color: colors.onSurfaceVariant, fontSize: 13 },
  error: { color: colors.error, fontSize: 14, fontWeight: '700' },
}));
