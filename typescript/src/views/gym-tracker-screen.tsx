import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  I18nManager,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { FocusInput, MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { exerciseLoad } from '../exercises';
import { BottomNavigation } from '../bottom-navigation';
import { ExercisePicker } from '../exercise-picker';
import { HomeScreen } from '../home-screen';
import { HistoryScreen } from './history-screen';
import { MuscleSplitScreen } from './muscle-split-screen';
import { ProgressScreen } from './progress-screen';
import { RoutinePicker } from './routine-picker';
import { RoutineKeypad, RoutineWorkout, useRoutineSetInput } from './routine-workout';
import { WorkoutFinishSheet } from './workout-finish-sheet';
import { SessionLogSheet, WorkoutTimers } from './session-clock';
import { LiftShortcuts, SetStepper, TrainingSplitPicker } from './training-plan-ui';
import { splitName } from '../training-plan';
import { SessionResults } from './rank-results';
import { formatPoints } from '../ranking';
import { plannedExerciseIds } from '../routines';
import { colors, depth } from '../theme';
import { useGymTrackerViewModel } from '../view-models/use-gym-tracker-view-model';

const tabs = ['home', 'workout', 'history', 'progress'];
const titles = { home: 'Gym Tracker', workout: 'Workout', 'muscle-split': 'Muscle split', history: 'History', progress: 'Progress' };
const hiddenScene = Platform.OS === 'web' ? { opacity: 0, visibility: 'hidden' as const } : { opacity: 0 };

export function GymTrackerScreen() {
  const {
    tab, draft, draftState, lastTimed, catalog, selected, selectedName, routes, activeRoute, backTab, goBack, historyRevision, onHistoryChanged, chooseProgressExercise, totalSets, recap, draftSummary,
    loaded, busy, error, reps, weight, bodyweight, setBodyweight, warmUp, lastSet, latestSet, feedback, progressFailed,
    trainingPlan, focus, nextLift, shortcuts, planPicker, chooseFocus, changeGoal, openSplitPicker, closeSplitPicker,
    undoSet, stepWeight, stepReps, career, nextSetNumber, lastSetThisWorkout, latestScore, sessionResult, closeSessionResult,
    selectTab, openWorkout, openHistory, openProgress, openMuscleSplit, selectExercise, setReps, setWeight, toggleWarmUp, addSet, removeSet, finishWorkout,
    retryWorkoutLog, retryProgress,
    routines, activeRoutine, routinePicker, beginRoutine, saveRoutineTemplate, addRoutineLift, swapRoutineLift, addRoutineSlot, logRoutineSlot, discardEmptyRoutine,
    openRoutinePicker, closeRoutinePicker, startEmptyWorkout,
  } = useGymTrackerViewModel();
  const editor = useRoutineSetInput(activeRoutine?.startedAt, draft);
  const keypadOpen = tab === 'workout' && !!activeRoutine && !!editor.focus;
  const workoutScroll = useRef({ offset: 0, height: 0 });
  const [showFinish, setShowFinish] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [choosing, setChoosing] = useState<{ swapFrom?: string }>();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const scrollViews = useRef(new Map<number, ComponentRef<typeof ScrollView>>());
  const screenOffset = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const previousRoute = useRef({ key: activeRoute.key, tab, depth: routes.length });

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android' || (!backTab && !keypadOpen)) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (keypadOpen) editor.close();
      else if (keyboardOpen) Keyboard.dismiss();
      else goBack();
      return true;
    });
    return () => subscription.remove();
  }, [backTab, editor.close, goBack, keyboardOpen, keypadOpen]);

  useLayoutEffect(() => {
    const previous = previousRoute.current;
    if (previous.key === activeRoute.key) return;
    const movement = routes.length === previous.depth
      ? Math.sign(tabs.indexOf(tab) - tabs.indexOf(previous.tab))
      : Math.sign(routes.length - previous.depth);
    const direction = movement * (I18nManager.isRTL ? -1 : 1);
    previousRoute.current = { key: activeRoute.key, tab, depth: routes.length };
    Keyboard.dismiss();
    editor.close();
    setChoosing(undefined);
    setShowLog(false);
    if (reduceMotion) {
      screenOffset.setValue(0);
      screenOpacity.setValue(1);
      return;
    }

    screenOffset.setValue(direction * 19);
    screenOpacity.setValue(0.68);
    const transition = Animated.parallel([
      Animated.spring(screenOffset, { toValue: 0, ...motion.spatial, useNativeDriver: nativeMotion, isInteraction: false }),
      Animated.timing(screenOpacity, {
        toValue: 1, duration: 175, easing: motion.enter, useNativeDriver: nativeMotion, isInteraction: false,
      }),
    ]);
    transition.start();
    return () => transition.stop();
  }, [activeRoute.key, tab, routes.length, reduceMotion, screenOffset, screenOpacity, editor.close]);

  useLayoutEffect(() => {
    if (!reduceMotion) return;
    screenOffset.setValue(0);
    screenOpacity.setValue(1);
  }, [reduceMotion, screenOffset, screenOpacity]);

  useLayoutEffect(() => {
    if (latestSet) Keyboard.dismiss();
  }, [latestSet]);


  const loadType = exerciseLoad(selected);
  const weightTitle = loadType === 'per-hand' ? 'Per hand (kg)' : loadType === 'bodyweight-plus-added' ? 'Added kg' : 'Weight (kg)';
  const template = activeRoutine && routines.find(({ id }) => id === activeRoutine.routine.id);
  const routineChanged = !!template && JSON.stringify(template.lifts) !== JSON.stringify(activeRoutine?.routine.lifts);
  const usedRoutineExercises = activeRoutine && plannedExerciseIds(activeRoutine);
  const swapping = catalog.find(({ id }) => id === choosing?.swapFrom);
  const showWorkout = loaded && tab === 'workout';
  const restSince = lastTimed?.set.loggedAtMs ?? null;

  return (
    <ReducedMotion.Provider value={reduceMotion}>
      <SafeAreaProvider>
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
          <StatusBar style={colors.statusBar} />
          {Platform.OS === 'android' && <NavigationBar style={colors.statusBar} />}
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.layout}>
            <View style={styles.shell}>
              <View style={styles.topBar}>
                {backTab && (
                  <MotionPressable accessibilityRole="button" accessibilityLabel={`Back to ${backTab === 'home' ? 'Home' : titles[backTab]}`}
                    onPress={goBack} style={styles.back}>
                    <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={23}
                      color={colors.primary} accessible={false} />
                  </MotionPressable>
                )}
                <Text accessibilityRole="header" style={styles.appTitle}>{titles[tab]}</Text>
                {showWorkout && totalSets > 0 && (
                  <MotionPressable accessibilityRole="button" onPress={() => { editor.close(); setShowFinish(true); }} disabled={busy} style={styles.finishWorkout}>
                    <MaterialCommunityIcons name="check" size={18} color={colors.primary} accessible={false} />
                    <Text style={styles.accent}>Finish workout</Text>
                  </MotionPressable>
                )}
                {showWorkout && !activeRoutine && !totalSets && (
                  <MotionPressable accessibilityRole="button" onPress={openRoutinePicker} disabled={busy} style={styles.finishWorkout}>
                    <Text style={styles.accent}>Routines</Text>
                  </MotionPressable>
                )}
              </View>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              {showWorkout && !keyboardOpen && (
                <View style={styles.timerHeader}>
                  <WorkoutTimers draft={activeRoutine && !totalSets ? { ...draftState, runningSinceMs: activeRoutine.startedAt } : draftState} totalSets={totalSets} restSince={restSince} onOpen={() => setShowLog(true)} />
                </View>
              )}
              <Animated.View style={[styles.layout, { opacity: screenOpacity, transform: [{ translateX: screenOffset }] }]}>
                {routes.map((route) => {
                  const visible = route.key === activeRoute.key;
                  return (
                    <View key={route.key} style={[StyleSheet.absoluteFill, !visible && hiddenScene]}
                      pointerEvents={visible ? 'auto' : 'none'}
                      aria-hidden={!visible} accessibilityElementsHidden={!visible}
                      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}>
                      <ScrollView ref={(view) => {
                        if (view) scrollViews.current.set(route.key, view);
                        else scrollViews.current.delete(route.key);
                      }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={route.tab !== 'workout'}
                        onLayout={route.tab === 'workout' && visible ? ({ nativeEvent }) => {
                          workoutScroll.current.height = nativeEvent.layout.height;
                        } : undefined}
                        onScroll={route.tab === 'workout' && visible ? ({ nativeEvent }) => {
                          workoutScroll.current.offset = nativeEvent.contentOffset.y;
                        } : undefined}
                        scrollEventThrottle={16}
                        contentContainerStyle={[styles.content, route.tab === 'workout' && styles.workoutContent]}>
                        {!loaded ? (
                          error ? (
                            <Action onPress={retryWorkoutLog} disabled={busy}>Retry</Action>
                          ) : <Text style={styles.body}>Opening workout log…</Text>
                        ) : route.tab === 'home' ? (
                          <HomeScreen
                            draft={draftSummary}
                            career={career}
                            trainingPlan={trainingPlan}
                            onGoal={changeGoal}
                            recap={recap}
                            progressFailed={progressFailed}
                            catalog={catalog}
                            onWorkout={openWorkout}
                            onHistory={openHistory}
                            onMuscleSplit={openMuscleSplit}
                            onRetry={retryProgress}
                          />
                        ) : route.tab === 'muscle-split' ? (
                          <MuscleSplitScreen catalog={catalog} revision={historyRevision} />
                        ) : route.tab === 'workout' ? (
                          activeRoutine ? (
                            <RoutineWorkout active={activeRoutine} draft={draft} catalog={catalog} busy={busy} editor={editor}
                              onLog={logRoutineSlot} onRemove={removeSet} onAddSet={addRoutineSlot}
                              onAddExercise={() => { editor.close(); setChoosing({}); }} onDiscard={discardEmptyRoutine}
                              onSwap={(exerciseId) => { editor.close(); setChoosing({ swapFrom: exerciseId }); }}
                              onJump={(y) => scrollViews.current.get(route.key)?.scrollTo({ y, animated: !reduceMotion })}
                              onReveal={(y) => {
                                const { offset, height } = workoutScroll.current;
                                const available = height - (keypadOpen ? 0 : 245);
                                if (y < offset || y + 62 > offset + available) {
                                  scrollViews.current.get(route.key)?.scrollTo({ y: Math.max(0, y - 12), animated: !reduceMotion });
                                }
                              }} />
                          ) : <>
                            <View style={styles.liftCard}>
                              <View style={styles.activeLift}>
                                <Reveal change={selected} distance={10} style={styles.activeTitle}>
                                  <Text style={styles.liftLabel}>Current exercise</Text>
                                  <Text accessibilityRole="header" style={styles.pickerTitle}>{selectedName || 'Choose a lift'}</Text>
                                </Reveal>
                                <MotionPressable accessibilityRole="button" accessibilityLabel={`Change split, ${splitName(focus.split)}`}
                                  disabled={busy} onPress={openSplitPicker} style={styles.focusChip}>
                                  <Text style={styles.accent}>{splitName(focus.split)}{focus.core ? ' + Core' : ''}</Text>
                                  <MaterialCommunityIcons name="chevron-down" size={17} color={colors.primary} accessible={false} />
                                </MotionPressable>
                              </View>
                              {feedback && (
                                <Reveal change={restSince ?? feedback.headline} distance={9} style={styles.feedback}>
                                  <View accessibilityLiveRegion="polite" style={styles.feedbackText}>
                                    <Text style={styles.feedbackTitle}>{feedback.headline}</Text>
                                    {feedback.detail && <Text style={styles.muted}>{feedback.detail}</Text>}
                                    {latestScore !== null && <Text style={styles.scoreTag}>Score {formatPoints(latestScore)}</Text>}
                                  </View>
                                  {latestSet && (
                                    <MotionPressable accessibilityRole="button" disabled={busy}
                                      accessibilityLabel="Undo last set" onPress={undoSet} style={styles.undoButton}>
                                      <Text style={styles.accent}>Undo</Text>
                                    </MotionPressable>
                                  )}
                                </Reveal>
                              )}
                            </View>
                            <LiftShortcuts selected={selected} next={nextLift} catalog={catalog}
                              ids={[...new Set([...shortcuts, ...draft.map(({ exerciseId }) => exerciseId)])]}
                              onPick={selectExercise} onSearch={() => { Keyboard.dismiss(); setChoosing({}); }} disabled={busy} />
                          </>
                        ) : route.tab === 'history' ? (
                          <HistoryScreen catalog={catalog} initialDay={route.day}
                            initialWorkoutId={route.workoutId} onProgress={openProgress}
                            revision={historyRevision} onChanged={onHistoryChanged}
                            onWorkoutJump={(y) => scrollViews.current.get(route.key)?.scrollTo({ y, animated: !reduceMotion })} />
                        ) : (
                          <ProgressScreen
                            catalog={catalog}
                            exerciseId={route.exerciseId}
                            target={route.target}
                            revision={historyRevision}
                            onExercise={(id) => chooseProgressExercise(route.key, id)}
                            onHistory={openHistory}
                          />
                        )}
                      </ScrollView>
                    </View>
                  );
                })}
              </Animated.View>
            </View>
            {showWorkout && !activeRoutine && (
              <View style={styles.dockSurface}>
                <View style={styles.dock}>
                  {selected && (
                    <View style={styles.setContext}>
                      {lastSetThisWorkout && (
                        <Reveal change={`${selected}:${nextSetNumber}`} distance={4} style={styles.previousSet}>
                          <Text style={styles.setLabel}>Set {nextSetNumber - 1}:</Text>
                          <Text style={styles.setNumbers}>{lastSetThisWorkout.weightKg} kg × {lastSetThisWorkout.reps}</Text>
                          {lastSetThisWorkout.isWarmup && <Text style={styles.setLabel}>· Warm-up</Text>}
                        </Reveal>
                      )}
                      <Text style={styles.setNumber}>Logging set {nextSetNumber}</Text>
                    </View>
                  )}
                  <View style={styles.fields}>
                    {loadType !== 'reps-only' && <SetStepper title={weightTitle} inputLabel={loadType === 'per-hand' ? 'Weight per hand in kilograms' : loadType === 'bodyweight-plus-added' ? 'Added weight in kilograms' : 'Weight in kilograms'} kind="decimal-pad" value={weight} last={lastSet ? `${lastSet.weightKg} kg` : undefined}
                      disabled={busy} onChange={setWeight} onStep={stepWeight} />}
                    <SetStepper title="Reps" inputLabel="Repetitions" kind="number-pad" value={reps} last={lastSet ? String(lastSet.reps) : undefined}
                      disabled={busy} onChange={setReps} onStep={stepReps} />
                  </View>
                  {loadType === 'bodyweight-plus-added' && (
                    <View style={styles.bodyweightRow}>
                      <Text style={styles.muted}>Bodyweight (kg)</Text>
                      <FocusInput focusColor={colors.primary} accessibilityLabel="Bodyweight in kilograms"
                        placeholder="Optional" placeholderTextColor={colors.onSurfaceVariant} keyboardType="decimal-pad" maxLength={8}
                        editable={!busy} value={bodyweight} onChangeText={setBodyweight} style={styles.bodyweightInput} />
                    </View>
                  )}
                  <View style={styles.dockOptions}>
                    <MotionPressable
                      accessibilityRole="switch"
                      accessibilityLabel="Warm-up set"
                      accessibilityState={{ checked: warmUp, disabled: busy }}
                      disabled={busy}
                      onPress={toggleWarmUp}
                      style={[styles.warmUp, warmUp && styles.warmUpActive]}
                    >
                      <MaterialCommunityIcons
                        name={warmUp ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        size={18}
                        color={colors.primary}
                        accessible={false}
                      />
                      <Text style={styles.accent}>Warm-up</Text>
                    </MotionPressable>
                    <Action icon="plus" onPress={addSet} disabled={busy || !selected}>
                      {loadType === 'reps-only' && reps ? `Log ${reps} reps` : weight && reps ? `Log ${weight} kg × ${reps}` : 'Log set'}
                    </Action>
                  </View>
                </View>
              </View>
            )}
            {keypadOpen && <RoutineKeypad editor={editor} busy={busy} />}
            {!keyboardOpen && !keypadOpen && (
              <BottomNavigation
                current={tab === 'muscle-split' ? 'home' : tab}
                disabled={busy || !loaded}
                reduceMotion={reduceMotion}
                onSelect={selectTab}
              />
            )}
          </KeyboardAvoidingView>
          {showLog && tab === 'workout' && (
            <SessionLogSheet draft={draftState} catalog={catalog} restSince={restSince}
              busy={busy} error={error} onRemove={removeSet} onClose={() => setShowLog(false)} />
          )}
          {routinePicker && (
            <RoutinePicker routines={routines} catalog={catalog} busy={busy} onStart={beginRoutine}
              onSave={saveRoutineTemplate} onEmpty={startEmptyWorkout} onClose={closeRoutinePicker} />
          )}
          {showFinish && (
            <WorkoutFinishSheet busy={busy} canUpdate={routineChanged} onSave={finishWorkout}
              onClose={() => setShowFinish(false)} />
          )}
          {planPicker && (
            <TrainingSplitPicker plan={trainingPlan} focus={focus} changing={planPicker === 'change'}
              onChoose={chooseFocus} onClose={closeSplitPicker} />
          )}
          {choosing && (
            <ExercisePicker
              selected={selected}
              swapping={swapping}
              catalog={usedRoutineExercises ? catalog.filter(({ id }) => !usedRoutineExercises.has(id)) : catalog}
              onSelect={async (id) => {
                setChoosing(undefined);
                if (swapping) {
                  if (await swapRoutineLift(swapping.id, id)) editor.clearLift(swapping.id);
                } else if (activeRoutine) addRoutineLift(id);
                else selectExercise(id);
              }}
              onClose={() => setChoosing(undefined)}
            />
          )}
          {sessionResult && (
            <SessionResults result={sessionResult} catalog={catalog}
              onClose={() => closeSessionResult(false)} onHistory={() => closeSessionResult(true)} />
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </ReducedMotion.Provider>
  );
}

function Action({ children, onPress, disabled, icon }: {
  children: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  icon?: 'plus';
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.action,
        icon && styles.logAction,
        disabled && styles.disabled,
      ]}
    >
      {icon && <MaterialCommunityIcons name={icon} size={20} color={colors.onPrimary} accessible={false} />}
      <Text style={styles.actionText}>{children}</Text>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  layout: { flex: 1 },
  shell: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  feedbackText: { flex: 1, gap: 3 },
  feedbackTitle: { color: colors.onSecondaryContainer, fontSize: 15, fontWeight: '800' },
  scoreTag: { color: colors.onSecondaryContainer, fontWeight: '700', fontSize: 13 },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 18, backgroundColor: colors.secondaryContainer },
  undoButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 8, borderRadius: 14 },
  dockOptions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  warmUp: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 10, borderRadius: 16 },
  warmUpActive: { backgroundColor: colors.primaryContainer, boxShadow: depth.recessed },
  finishWorkout: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 48, maxWidth: '52%', paddingHorizontal: 12, marginStart: 'auto', borderRadius: 16, backgroundColor: colors.primaryContainer },
  timerHeader: { paddingHorizontal: 20, paddingBottom: 8 },
  topBar: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 8,
    paddingVertical: 8,
  },
  back: { width: 48, minHeight: 48, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  appTitle: { flexShrink: 1, color: colors.onSurface, fontSize: 30, fontWeight: '700' },
  content: { gap: 16, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  workoutContent: { paddingTop: 12, paddingBottom: 22 },
  dockSurface: { backgroundColor: colors.surfaceContainer, borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: depth.raised },
  dock: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 10 },
  body: { color: colors.onSurface, fontSize: 16 },
  muted: { color: colors.onSurfaceVariant, fontSize: 14 },
  accent: { color: colors.primary, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  liftCard: { padding: 14, gap: 10, borderRadius: 24, backgroundColor: colors.primaryContainer, boxShadow: depth.compact },
  activeLift: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  activeTitle: { flex: 1, gap: 3 },
  liftLabel: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  focusChip: { minHeight: 48, maxWidth: '48%', flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 17, paddingHorizontal: 10, backgroundColor: colors.surface },
  pickerTitle: { color: colors.onPrimaryContainer, fontSize: 24, fontWeight: '800' },
  setContext: { minHeight: 28, alignItems: 'flex-start', gap: 5 },
  setNumber: { color: colors.onPrimaryContainer, backgroundColor: colors.primaryContainer, borderRadius: 100, paddingVertical: 4, paddingHorizontal: 10, fontSize: 13, fontWeight: '800' },
  previousSet: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 },
  setLabel: { color: colors.onSurfaceVariant, fontSize: 13 },
  setNumbers: { color: colors.onSurface, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  bodyweightRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  bodyweightInput: { minHeight: 44, minWidth: 100, paddingHorizontal: 8, color: colors.onSurface, backgroundColor: colors.surfaceHigh, fontSize: 14 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  logAction: { flexGrow: 1, flexBasis: '52%' },
  action: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.primary,
    boxShadow: depth.compact,
  },
  actionText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800', flexShrink: 1 },
  disabled: { opacity: 0.5 },
  error: { color: colors.error, fontSize: 16, marginHorizontal: 20, marginBottom: 8 },

});
