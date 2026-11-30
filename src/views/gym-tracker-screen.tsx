import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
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
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { MotionPressable, ReducedMotion, motion, nativeMotion } from '../motion';
import { BottomNavigation } from '../bottom-navigation';
import { ExercisePicker } from '../exercise-picker';
import { HomeScreen } from '../home-screen';
import { HistoryScreen } from './history-screen';
import { MuscleSplitScreen } from './muscle-split-screen';
import { ProfileScreen } from './profile-screen';
import { ProgressScreen } from './progress-screen';
import { RoutinePicker } from './routine-picker';
import { RoutineKeypad, RoutineWorkout, useRoutineSetInput } from './routine-workout';
import { WorkoutFinishSheet } from './workout-finish-sheet';
import { SessionLogSheet, WorkoutTimers } from './session-clock';
import { SessionResults } from './rank-results';
import { plannedExerciseIds } from '../routines';
import { colors, depth } from '../theme';
import { useGymTrackerViewModel } from '../view-models/use-gym-tracker-view-model';

const tabs = ['home', 'history', 'progress', 'profile'];
const titles = { home: 'Gym Tracker', workout: 'Workout', 'muscle-split': 'Muscle split', history: 'History', progress: 'Progress', profile: 'Profile' };
const hiddenScene = Platform.OS === 'web' ? { opacity: 0, visibility: 'hidden' as const } : { opacity: 0 };

export function GymTrackerScreen() {
  const {
    tab, draft, draftState, lastTimed, catalog, routes, activeRoute, backTab, goBack, historyRevision, onHistoryChanged, chooseProgressExercise, totalSets, recap, draftSummary,
    loaded, busy, error, progressFailed, trainingPlan, changeGoal, profile, trainingProfile, saveProfile, sessionResult, closeSessionResult,
    selectTab, openWorkout, openHistory, openProgress, openMuscleSplit, removeSet, finishWorkout,
    retryWorkoutLog, retryProgress,
    routines, activeRoutine, routinePicker, beginRoutine, saveRoutineTemplate, addRoutineLift, swapRoutineLift, addRoutineSlot, logRoutineSlot, discardEmptyRoutine,
    closeRoutinePicker, startEmptyWorkout,
  } = useGymTrackerViewModel();
  const { width, fontScale } = useWindowDimensions();
  const compactHeader = width < 370 || fontScale >= 1.5;
  const editor = useRoutineSetInput(activeRoutine?.startedAt, draft, activeRoutine?.bodyweightKg);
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
    setShowFinish(false);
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

  const template = activeRoutine && !activeRoutine.unplanned && routines.find(({ id }) => id === activeRoutine.routine.id);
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
              <View style={[styles.topBar, showWorkout && compactHeader && styles.compactTopBar]}>
                {backTab && (
                  <MotionPressable accessibilityRole="button" accessibilityLabel={`Back to ${backTab === 'home' ? 'Home' : titles[backTab]}`}
                    onPress={goBack} style={styles.back}>
                    <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={23}
                      color={colors.primary} accessible={false} />
                  </MotionPressable>
                )}
                <Text accessibilityRole="header" style={[styles.appTitle, showWorkout && compactHeader && styles.compactTitle]}>{titles[tab]}</Text>
                {showWorkout && totalSets > 0 && (
                  <MotionPressable accessibilityRole="button" accessibilityLabel="Finish workout" disabled={busy}
                    onPress={() => { editor.close(); setShowFinish(true); }} style={styles.finishWorkout}>
                    <MaterialCommunityIcons name="check" size={18} color={colors.primary} accessible={false} />
                    <Text style={styles.accent}>{compactHeader ? 'Finish' : 'Finish workout'}</Text>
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
                            <MotionPressable accessibilityRole="button" onPress={retryWorkoutLog} disabled={busy}
                              style={[styles.action, busy && styles.disabled]}>
                              <Text style={styles.actionText}>Retry</Text>
                            </MotionPressable>
                          ) : <Text style={styles.body}>Opening workout log…</Text>
                        ) : route.tab === 'home' ? (
                          <HomeScreen
                            draft={draftSummary}
                            profile={profile}
                            trainingLevel={trainingProfile?.training}
                            onProfile={() => selectTab('profile')}
                            onProfileChange={saveProfile}
                            trainingPlan={trainingPlan}
                            onGoal={changeGoal}
                            recap={recap}
                            progressFailed={progressFailed}
                            catalog={catalog}
                            historyRevision={historyRevision}
                            onWorkout={openWorkout}
                            onHistory={openHistory}
                            onMuscleSplit={openMuscleSplit}
                            onRetry={retryProgress}
                          />
                        ) : route.tab === 'profile' ? (
                          <ProfileScreen profile={profile} progress={trainingProfile} catalog={catalog} onChange={saveProfile}
                            onProgress={openProgress} onRetry={retryProgress} />
                        ) : route.tab === 'muscle-split' ? (
                          <MuscleSplitScreen catalog={catalog} revision={historyRevision} />
                        ) : route.tab === 'workout' ? (
                          activeRoutine && (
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
                          )
                        ) : route.tab === 'history' ? (
                          <HistoryScreen catalog={catalog} initialDay={route.day}
                            initialWorkoutId={route.workoutId} onProgress={openProgress}
                            revision={historyRevision} onChanged={onHistoryChanged}
                            onWorkoutJump={(y) => scrollViews.current.get(route.key)?.scrollTo({ y, animated: !reduceMotion })} />
                        ) : (
                          <ProgressScreen
                            catalog={catalog}
                            exerciseId={route.exerciseId}
                            liftHistory={trainingProfile?.lifts.find(({ exerciseId }) => exerciseId === route.exerciseId)}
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
            {keypadOpen && <RoutineKeypad editor={editor} busy={busy} />}
            {!keyboardOpen && !keypadOpen && (
              <BottomNavigation
                current={tab === 'workout' || tab === 'muscle-split' ? 'home' : tab}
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
          {showWorkout && showFinish && (
            <WorkoutFinishSheet busy={busy} canUpdate={routineChanged} onSave={finishWorkout}
              onClose={() => setShowFinish(false)} />
          )}
          {choosing && (
            <ExercisePicker
              swapping={swapping}
              catalog={usedRoutineExercises ? catalog.filter(({ id }) => !usedRoutineExercises.has(id)) : catalog}
              onSelect={async (id) => {
                setChoosing(undefined);
                if (swapping) {
                  if (await swapRoutineLift(swapping.id, id)) editor.clearLift(swapping.id);
                } else addRoutineLift(id);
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  layout: { flex: 1 },
  shell: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  finishWorkout: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 48, maxWidth: '52%', marginStart: 'auto', paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.primaryContainer },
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
  compactTopBar: { paddingHorizontal: 12, gap: 4 },
  compactTitle: { fontSize: 23 },
  appTitle: { minWidth: 0, flexShrink: 1, color: colors.onSurface, fontSize: 30, fontWeight: '700' },
  content: { gap: 16, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  workoutContent: { paddingTop: 12, paddingBottom: 22 },
  body: { color: colors.onSurface, fontSize: 16 },
  accent: { color: colors.primary, fontSize: 14, fontWeight: '700', flexShrink: 1 },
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
