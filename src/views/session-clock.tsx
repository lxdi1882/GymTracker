import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, AppState, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isRestTimerDuration, maxRestTimerSeconds, minRestTimerSeconds, restTimerChoices } from '../app-preferences';
import { exerciseName, type Exercise } from '../exercises';
import { FocusInput, MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { MotionSheet } from '../motion-sheet';
import { useWeightUnit } from '../weight-unit-context';
import { formatWeight } from '../weight-units';
import { ink, mango, marine, mint, paper } from './rhythm';
import { createThemedStyles, useTheme } from '../theme';
import { elapsedWorkoutMs, formatElapsed, formatSessionMinutes, loggedSetGaps, sessionVolume, type WorkoutDraft } from '../workout';

function useTimerNow(anchor: number | null) {
  const [now, setNow] = useState(Date.now);

  useLayoutEffect(() => {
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

function formatRestCountdown(deadline: number, now: number) {
  return formatElapsed(Math.ceil((deadline - now) / 1000) * 1000);
}

export function WorkoutTimers({ draft, totalSets, restSince, restDeadline, workingSets, planned, currentExercise, feedback,
  onJump, onOpen, onOpenRest }: {
  draft: WorkoutDraft;
  totalSets: number;
  restSince: number | null;
  restDeadline: number | null;
  workingSets: number;
  planned?: { done: number; total: number };
  currentExercise?: { id: string; name: string; index: number };
  feedback?: { warmup: boolean; exerciseDone: boolean };
  onJump: () => void;
  onOpen: () => void;
  onOpenRest: () => void;
}) {
  const { colors, pop: rhythm } = useTheme();
  const styles = useStyles();
  const reduced = useContext(ReducedMotion);
  const resting = restSince !== null;
  const now = useTimerNow(restDeadline ?? restSince ?? draft.runningSinceMs);
  const timerLabel = restDeadline !== null ? (now >= restDeadline ? 'Rest done' : 'Rest left')
    : resting ? 'Since last set' : 'Session';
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
  const previousTimerLabel = useRef(timerLabel);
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
    const changed = previousTimerLabel.current !== timerLabel;
    previousTimerLabel.current = timerLabel;
    if (reduced || !changed) return;

    timerScale.setValue(0.96);
    const settle = Animated.spring(timerScale, { ...headerMotion, ...motion.release, toValue: 1 });
    settle.start();
    return () => {
      settle.stop();
      timerScale.setValue(1);
    };
  }, [timerLabel, reduced, timerScale]);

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
  const timer = restDeadline !== null ? formatRestCountdown(restDeadline, now)
    : resting ? formatElapsed(now - restSince) : session;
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
              <MaterialCommunityIcons name="arrow-down" size={14} color={rhythm ? mint : colors.chartLine} accessible={false} />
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
        <Animated.View style={[styles.timerSlot, { transform: [{ scale: timerScale }] }]}>
          <MotionPressable accessibilityRole="button" accessibilityLabel={`Rest timer, ${timerLabel}, ${timer}`}
            accessibilityHint="Opens rest timer controls" onPress={onOpenRest} pressCorners={[16, 12]}
            style={[styles.timerReadout, restDeadline !== null && styles.activeReadout]}>
            <View style={styles.timerText}>
              <Text style={[styles.setCount, restDeadline !== null && styles.activeLabel, rhythm && { color: ink }]}>{timerLabel}</Text>
              <View style={styles.timerDigits}>
                <MaterialCommunityIcons name="timer-outline" size={15}
                  color={rhythm ? ink : restDeadline !== null ? colors.onPrimaryContainer : colors.chartInk} accessible={false} />
                <Text style={[styles.timerValue, restDeadline !== null && styles.activeLabel, rhythm && { color: ink }]}>{timer}</Text>
              </View>
            </View>
            <MaterialCommunityIcons name="chevron-down" size={15}
              color={rhythm ? ink : restDeadline !== null ? colors.onPrimaryContainer : colors.chartInk} accessible={false} />
          </MotionPressable>
        </Animated.View>
        <MotionPressable accessibilityRole="button" accessibilityLabel={`Open session log, ${totalSets} ${totalSets === 1 ? 'set' : 'sets'}, session time ${session}`}
          onPress={onOpen} style={styles.logButton}>
          <MaterialCommunityIcons name="playlist-check" size={24} color={rhythm ? paper : colors.chartInk} accessible={false} />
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

export function RestTimerSheet({ defaultSeconds, exercise, deadline, saving, ready, error, onChange, onAdjust, onSkip, onClose }: {
  defaultSeconds: number;
  exercise?: { name: string; seconds: number | undefined };
  deadline: number | null;
  saving: boolean;
  ready: boolean;
  error: string;
  onChange: (seconds: number | null) => Promise<boolean>;
  onAdjust: (seconds: number) => void;
  onSkip: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const now = useTimerNow(deadline);
  const running = deadline !== null && deadline > now;
  const { height } = useWindowDimensions();
  const selectedSeconds = exercise ? exercise.seconds : defaultSeconds;
  const effectiveSeconds = selectedSeconds ?? defaultSeconds;
  const customSelected = selectedSeconds !== undefined && !restTimerChoices.some(({ seconds }) => seconds === selectedSeconds);
  const [customOpen, setCustomOpen] = useState(false);
  const [minutes, setMinutes] = useState('');
  const [secondsInput, setSecondsInput] = useState('');
  const [customError, setCustomError] = useState(false);
  const disabled = saving || !ready;
  const defaultLabel = defaultSeconds ? formatElapsed(defaultSeconds * 1000) : 'Off';
  const rangeLabel = `${formatElapsed(minRestTimerSeconds * 1000)} to ${formatElapsed(maxRestTimerSeconds * 1000)}`;

  function toggleCustom() {
    if (!customOpen) {
      const initialSeconds = effectiveSeconds || 60;
      setMinutes(String(Math.floor(initialSeconds / 60)));
      setSecondsInput(String(initialSeconds % 60).padStart(2, '0'));
      setCustomError(false);
    }
    setCustomOpen(!customOpen);
  }

  async function saveCustom() {
    const seconds = Number(secondsInput);
    const total = Number(minutes) * 60 + seconds;
    if (seconds >= 60 || !isRestTimerDuration(total)) {
      setCustomError(true);
      return;
    }
    if (await onChange(total)) setCustomOpen(false);
  }

  function chooseDuration(seconds: number | null) {
    setCustomOpen(false);
    if ((seconds ?? undefined) !== selectedSeconds) void onChange(seconds);
  }

  return (
    <MotionSheet compact maxHeight={height * 0.9} onClose={onClose}>
      {(dismiss) => (
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.restSheet}>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.restScroll} contentContainerStyle={styles.restSheetContent}>
            <View style={styles.sheetHeader}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>Rest timer</Text>
              <MotionPressable accessibilityRole="button" accessibilityLabel="Close rest timer" onPress={() => dismiss()}
                style={styles.iconButton}>
                <MaterialCommunityIcons name="close" size={23} color={colors.onSurface} accessible={false} />
              </MotionPressable>
            </View>
            {deadline !== null && (
              <View style={styles.restStatus}>
                <Text accessibilityLiveRegion="polite" style={styles.logLabel}>{running ? 'Rest left' : 'Rest done'}</Text>
                <Text style={styles.tileNumber}>{formatRestCountdown(deadline, now)}</Text>
                {running && (
                  <View style={styles.restButtons}>
                    <MotionPressable accessibilityRole="button" accessibilityLabel="Subtract 15 seconds"
                      onPress={() => onAdjust(-15)} style={styles.restButton} pressCorners={[24, 14]}>
                      <Text style={styles.logLabel}>−15s</Text>
                    </MotionPressable>
                    <MotionPressable accessibilityRole="button" accessibilityLabel="Add 15 seconds"
                      onPress={() => onAdjust(15)} style={styles.restButton} pressCorners={[24, 14]}>
                      <Text style={styles.logLabel}>+15s</Text>
                    </MotionPressable>
                    <MotionPressable accessibilityRole="button" accessibilityLabel="Skip rest"
                      onPress={() => { onSkip(); dismiss(); }} style={styles.restButton} pressCorners={[24, 14]}>
                      <Text style={styles.logLabel}>Skip</Text>
                    </MotionPressable>
                  </View>
                )}
              </View>
            )}
            <Text style={styles.logLabel}>{exercise ? exercise.name : 'Default for exercises'}</Text>
            {exercise && (
              <MotionPressable accessibilityRole="button" accessibilityState={{ selected: selectedSeconds === undefined }}
                disabled={disabled} onPress={() => chooseDuration(null)} pressCorners={[24, 14]}
                style={[styles.restButton, styles.useDefault, selectedSeconds === undefined && styles.selectedRestButton]}>
                <Text style={[styles.logLabel, selectedSeconds === undefined && styles.activeLabel]}>Use default · {defaultLabel}</Text>
              </MotionPressable>
            )}
            <View style={styles.restButtons}>
              {restTimerChoices.map(({ seconds: option, label }) => {
                const selected = selectedSeconds === option;
                return (
                  <MotionPressable key={option} accessibilityRole="button" accessibilityState={{ selected }}
                    disabled={disabled} onPress={() => chooseDuration(option)}
                    style={[styles.restButton, selected && styles.selectedRestButton]} pressCorners={[24, 14]}>
                    <Text style={[styles.logLabel, selected && styles.activeLabel]}>{label}</Text>
                  </MotionPressable>
                );
              })}
              <MotionPressable accessibilityRole="button" accessibilityState={{ selected: customSelected, expanded: customOpen }}
                disabled={disabled} onPress={toggleCustom} pressCorners={[24, 14]}
                style={[styles.restButton, (customSelected || customOpen) && styles.selectedRestButton]}>
                <Text style={[styles.logLabel, (customSelected || customOpen) && styles.activeLabel]}>
                  {customSelected ? `Custom · ${formatElapsed(effectiveSeconds * 1000)}` : 'Custom'}
                </Text>
              </MotionPressable>
            </View>
            {customOpen && (
              <Reveal change="custom rest duration" distance={5} springFade style={styles.customDuration}>
                <Text style={styles.meta}>{rangeLabel}</Text>
                <View style={styles.customFields}>
                  <View style={styles.customField}>
                    <Text style={styles.logLabel}>Minutes</Text>
                    <FocusInput accessibilityLabel="Minutes" keyboardType="number-pad" maxLength={2} selectTextOnFocus
                      focusColor={colors.primary} style={styles.customInput} value={minutes} editable={!disabled}
                      onChangeText={(value) => { setMinutes(value.replace(/\D/g, '')); setCustomError(false); }} />
                  </View>
                  <View style={styles.customField}>
                    <Text style={styles.logLabel}>Seconds</Text>
                    <FocusInput accessibilityLabel="Seconds" keyboardType="number-pad" maxLength={2} selectTextOnFocus
                      focusColor={colors.primary} style={styles.customInput} value={secondsInput} editable={!disabled}
                      onChangeText={(value) => { setSecondsInput(value.replace(/\D/g, '')); setCustomError(false); }} />
                  </View>
                </View>
                {customError && <Text accessibilityRole="alert" style={styles.error}>
                  {Number(secondsInput) >= 60 ? 'Enter seconds between 0 and 59.' : `Choose a time from ${rangeLabel}.`}
                </Text>}
                <MotionPressable accessibilityRole="button" disabled={disabled} onPress={() => { void saveCustom(); }}
                  pressCorners={[24, 14]} style={styles.saveRest}>
                  <Text style={styles.saveRestText}>Save duration</Text>
                </MotionPressable>
              </Reveal>
            )}
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          </ScrollView>
        </SafeAreaView>
      )}
    </MotionSheet>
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

const useStyles = createThemedStyles(({ pop, display, colors, depth }) => StyleSheet.create({
  timerCard: { paddingHorizontal: pop ? 6 : 12, paddingVertical: 5, borderRadius: 20, backgroundColor: pop ? marine : colors.chartSurface },
  timerLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  exerciseButton: { flex: 1, minHeight: 48, minWidth: 0, justifyContent: 'center', paddingStart: 2 },
  exerciseTitleClip: { flex: 1, minWidth: 0, overflow: 'hidden' },
  exerciseName: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  outgoingTitle: { position: 'absolute', top: 0, start: 0, end: 0 },
  timerLabel: { color: pop ? paper : colors.chartInk, fontSize: 14, fontWeight: '800', ...display },
  setCount: { color: pop ? mint : colors.chartLine, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  countLine: { minHeight: 18, justifyContent: 'center' },
  timerSlot: { flexShrink: 1, maxWidth: '50%' },
  timerReadout: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, minHeight: 48,
    backgroundColor: pop ? mint : undefined, borderRadius: 16, borderWidth: pop ? 0 : StyleSheet.hairlineWidth, borderColor: colors.chartGrid },
  activeReadout: { backgroundColor: pop ? mango : colors.primaryContainer, borderColor: colors.primaryContainer, boxShadow: depth.recessed },
  timerText: { flexShrink: 1 },
  timerDigits: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timerValue: { color: colors.chartAccent, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'], ...display },
  activeLabel: { color: colors.onPrimaryContainer },
  logButton: { minWidth: 48, maxWidth: '25%', minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: pop ? '#FFFFFF40' : colors.chartGrid, marginBottom: 3, marginTop: pop ? 6 : 0 },
  fill: { height: '100%', backgroundColor: pop ? mango : colors.chartAccent, borderRadius: 3 },
  flash: { backgroundColor: colors.chartAccent },
  pop: { position: 'absolute', start: 0, maxWidth: '100%', borderRadius: 12, paddingHorizontal: 6,
    backgroundColor: colors.primaryContainer },
  popText: { color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '800' },
  logLabel: { color: colors.onSurface, fontSize: 13, fontWeight: '700' },
  sheet: { flex: 1, paddingHorizontal: 16, gap: 10, paddingTop: 10 },
  restSheet: { flexShrink: 1 },
  restScroll: { flexGrow: 0 },
  restSheetContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20, gap: 8 },
  restStatus: { alignItems: 'flex-start', backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed,
    padding: 12, borderRadius: 20, gap: 4, marginBottom: 4 },
  restButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  restButton: { flexGrow: 1, minWidth: 48, minHeight: 48, paddingHorizontal: 8, paddingVertical: 4,
    alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.surfaceHigh,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant, boxShadow: depth.compact },
  selectedRestButton: { backgroundColor: colors.primaryContainer, borderColor: colors.primary, boxShadow: depth.recessed },
  useDefault: { flexGrow: 0, alignSelf: 'flex-start', paddingHorizontal: 12 },
  customDuration: { padding: 12, borderRadius: 20, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed, gap: 8 },
  customFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  customField: { flex: 1, minWidth: 88, gap: 4 },
  customInput: { minHeight: 48, paddingHorizontal: 12, fontSize: 16, fontWeight: '700',
    color: colors.onSurface, backgroundColor: colors.surfaceContainer },
  saveRest: { backgroundColor: colors.primary, minHeight: 48, borderRadius: 24, paddingHorizontal: 12, paddingVertical: 4,
    alignItems: 'center', justifyContent: 'center' },
  saveRestText: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  sheetTitle: { color: colors.onSurface, fontWeight: '800', fontSize: 24, flexShrink: 1, ...display },
  iconButton: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  clocks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  clockTile: { flex: 1, minWidth: 120, padding: 10, borderRadius: 16, gap: 4, boxShadow: depth.compact },
  sessionTile: { backgroundColor: colors.primaryContainer },
  restTile: { backgroundColor: colors.secondaryContainer },
  tileNumber: { fontSize: 25, fontWeight: '900', color: colors.onSurface, fontVariant: ['tabular-nums'], ...display },
  sets: { gap: 9, paddingTop: 3, paddingBottom: 12 },
  liftCard: { padding: 10, backgroundColor: colors.surfaceHigh, borderRadius: 18, gap: 2, boxShadow: depth.recessed },
  liftName: { color: colors.onSurface, fontSize: 17, fontWeight: '800', ...display },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
  setInfo: { flex: 1, gap: 3, paddingVertical: 5 },
  setValue: { color: colors.primary, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  meta: { color: colors.onSurfaceVariant, fontSize: 13 },
  error: { color: colors.error, fontSize: 14, fontWeight: '700' },
}));
