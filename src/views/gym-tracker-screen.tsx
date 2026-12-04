import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  I18nManager,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, Image as SvgImage, Pattern, Rect } from 'react-native-svg';

import { MotionPressable, ReducedMotion, motion, nativeMotion } from '../motion';
import { BottomNavigation } from '../bottom-navigation';
import { baseExerciseId, supportsPinLevel } from '../exercises';
import { ExercisePicker } from '../exercise-picker';
import { HomeScreen } from '../home-screen';
import { ComicHalftone } from './comic-art';
import { GraphExerciseScreen } from './graph-exercise-screen';
import { BodyweightGraphScreen, GraphsScreen } from './graphs-screen';
import { HistoryScreen } from './history-screen';
import { MuscleSplitScreen } from './muscle-split-screen';
import { ProfileScreen } from './profile-screen';
import { SettingsScreen } from './settings-screen';
import { WeeklyMuscleGoalsScreen } from './training-plan-ui';
import { ProgressScreen } from './progress-screen';
import type { MachinePicker } from './machine-options';
import type { MachineLoadPreferences } from './machine-load-choice';
import { RoutinePicker } from './routine-picker';
import { RoutineKeypad, RoutineWorkout, useRoutineSetInput } from './routine-workout';
import { WorkoutDiscardSheet, WorkoutFinishSheet } from './workout-finish-sheet';
import { SessionLogSheet, WorkoutTimers } from './session-clock';
import { SessionResults } from './rank-results';
import { plannedExerciseIds } from '../routines';
import { createThemedStyles, newspaperSerif, ThemeContext, themes, useTheme } from '../theme';
import { WeightUnitContext } from '../weight-unit-context';
import { useAppPreferences } from '../view-models/use-app-preferences';
import { useGymTrackerViewModel } from '../view-models/use-gym-tracker-view-model';

const tabs = ['home', 'history', 'profile'];
const titles = { home: 'Gym Tracker', workout: 'Workout', 'muscle-split': 'Muscle split', 'muscle-goals': 'Weekly muscle goals',
  history: 'History', graphs: 'Graphs', 'graph-exercises': 'Exercises', 'graph-bodyweight': 'Bodyweight',
  progress: 'Exercise graph', profile: 'Profile', settings: 'Settings' };
const hiddenScene = Platform.OS === 'web' ? { opacity: 0, visibility: 'hidden' as const } : { opacity: 0 };
const paperGrain = require('../../assets/paper-grain.png');
const paperGrainTileSize = 192;

function PaperGrain() {
  return (
    <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
      {Platform.OS === 'android' ? (
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="paperGrain" width={paperGrainTileSize} height={paperGrainTileSize} patternUnits="userSpaceOnUse">
              <SvgImage href={paperGrain} width={paperGrainTileSize} height={paperGrainTileSize} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#paperGrain)" />
        </Svg>
      ) : (
        <Image source={paperGrain} resizeMode="repeat" fadeDuration={0} style={paperGrainStyles.repeatedImage} />
      )}
    </View>
  );
}

const paperGrainStyles = StyleSheet.create({
  repeatedImage: { width: '100%', height: '100%' },
});

export function GymTrackerScreen() {
  const app = useAppPreferences();
  const systemTheme = useColorScheme();
  const { theme, weightUnit } = app.preferences;
  const activeTheme = theme === 'system' ? systemTheme ?? 'light' : theme;
  return (
    <ThemeContext.Provider value={themes[activeTheme]}>
      <WeightUnitContext.Provider value={weightUnit}>
        <GymTrackerContent app={app} />
      </WeightUnitContext.Provider>
    </ThemeContext.Provider>
  );
}

function GymTrackerContent({ app }: { app: ReturnType<typeof useAppPreferences> }) {
  const theme = useTheme();
  const { colors } = theme;
  const isPaper = theme === themes.paper;
  const isNewspaper = theme === themes['training-times'];
  const styles = useStyles();
  const {
    tab, draft, draftState, lastTimed, catalog, routes, activeRoute, backTab, goBack, historyRevision, onHistoryChanged, chooseProgressExercise, chooseProgressMachine, totalSets, recap, draftSummary,
    loaded, busy, error, progressFailed, trainingPlan, trainingPlanFailed, routineGoals, retryTrainingPlan, changeGoal,
    profile, profileFailed, trainingProfile, saveProfile, sessionResult, closeSessionResult,
    currentWeek, weeklyWorkouts, weeklyWorkoutsFailed, retryWeeklyWorkouts, changeWeeklyWorkoutGoal,
    selectTab, openSettings, openWorkout, openHistory, openProgress, openGraphs, openGraphExercises, openBodyweightGraph, openMuscleSplit, openMuscleGoals, removeSet, finishWorkout,
    retryWorkoutLog, retryProgress,
    routines, activeRoutine, routinePicker, beginRoutine, saveRoutineTemplate, addRoutineLift, swapRoutineLift, addNamedMachine, addRoutineSlot, logRoutineSlot, discardWorkout,
    closeRoutinePicker, startEmptyWorkout,
  } = useGymTrackerViewModel();
  const frontPage = isNewspaper && tab === 'home';
  const comicCover = theme === themes['last-rep'] && tab === 'home';
  const { width, fontScale } = useWindowDimensions();
  const compactHeader = width < 370 || fontScale >= 1.5;
  const editor = useRoutineSetInput(activeRoutine?.startedAt, draft, activeRoutine?.bodyweightKg);
  const machineLoad: MachineLoadPreferences = {
    pinIds: app.preferences.pinLevelExerciseIds ?? [],
    saving: app.saving || !app.ready,
    change: (exerciseId, pinMode) => app.change({
      pinLevelExerciseIds: pinMode ? [...(app.preferences.pinLevelExerciseIds ?? []), exerciseId]
        : app.preferences.pinLevelExerciseIds?.filter((id) => id !== exerciseId) ?? [],
    }),
  };
  const machinePicker: MachinePicker = {
    lastUsed: app.preferences.lastMachineByExercise ?? {},
    create: addNamedMachine,
    remember: (exerciseId) => {
      const base = baseExerciseId(exerciseId);
      if (!supportsPinLevel(base) || machinePicker.lastUsed[base] === exerciseId) return;
      void app.change({ lastMachineByExercise: { ...machinePicker.lastUsed, [base]: exerciseId } });
    },
  };
  const keypadOpen = tab === 'workout' && !!activeRoutine && !!editor.focus;
  const workoutScroll = useRef({ offset: 0, height: 0 });
  const [workoutExit, setWorkoutExit] = useState<'save' | 'discard'>();
  const [showLog, setShowLog] = useState(false);
  const [choosing, setChoosing] = useState<{ swapFrom?: string }>();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [systemReduceMotion, setSystemReduceMotion] = useState(true);
  const { workoutHeatmapFullColorSets } = app.preferences;
  const reduceMotion = systemReduceMotion || app.preferences.reduceMotion;
  const scrollViews = useRef(new Map<number, ComponentRef<typeof ScrollView>>());
  const screenOffset = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const goalsExit = useRef(new Animated.Value(0)).current;
  const goalsClosing = useRef<Animated.CompositeAnimation | null>(null);
  const previousRoute = useRef({ key: activeRoute.key, tab, depth: routes.length });

  const closeRoute = useCallback(() => {
    if (tab !== 'muscle-goals' || reduceMotion) {
      goBack();
      return;
    }
    if (goalsClosing.current) return;
    const exit = Animated.timing(goalsExit, {
      toValue: 1, duration: 240, easing: motion.exit, useNativeDriver: nativeMotion, isInteraction: false,
    });
    goalsClosing.current = exit;
    exit.start(({ finished }) => {
      goalsClosing.current = null;
      if (finished) goBack();
    });
  }, [goBack, goalsExit, reduceMotion, tab]);

  useLayoutEffect(() => () => {
    goalsClosing.current?.stop();
    goalsExit.setValue(0);
  }, [activeRoute.key, goalsExit]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    let active = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduceMotion);
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setSystemReduceMotion(enabled);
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
      else closeRoute();
      return true;
    });
    return () => subscription.remove();
  }, [backTab, closeRoute, editor.close, keyboardOpen, keypadOpen]);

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
    setWorkoutExit(undefined);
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
        <SafeAreaView edges={tab === 'settings' ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']} style={styles.screen}>
          <StatusBar style={colors.statusBar} />
          {Platform.OS === 'android' && <NavigationBar style={colors.statusBar} />}
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.layout}>
            <View style={styles.shell}>
              <View style={[styles.topBar, frontPage && styles.masthead, comicCover && styles.comicMasthead,
                showWorkout && compactHeader && styles.compactTopBar]}>
                {comicCover && <ComicHalftone style={styles.comicMastheadDots} color={colors.onSurface} />}
                {backTab && (
                  <MotionPressable accessibilityRole="button" accessibilityLabel={`Back to ${backTab === 'home' ? 'Home' : titles[backTab]}`}
                    onPress={closeRoute} style={styles.back}>
                    <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={23}
                      color={colors.primary} accessible={false} />
                  </MotionPressable>
                )}
                <Text accessibilityRole="header" style={[styles.appTitle, (isPaper || isNewspaper) && styles.serifTitle,
                  frontPage && styles.newspaperTitle, comicCover && styles.comicTitle, showWorkout && compactHeader && styles.compactTitle]}>
                  {frontPage ? 'The Training Times' : comicCover ? 'Last Rep!' : titles[tab]}
                </Text>
                {tab === 'home' && (
                  <MotionPressable accessibilityRole="button" accessibilityLabel="Settings" onPress={openSettings}
                    style={[styles.back, styles.settingsButton, comicCover && styles.comicSettings]}>
                    <MaterialCommunityIcons name="cog-outline" size={23} color={colors.primary} accessible={false} aria-hidden />
                  </MotionPressable>
                )}
                {showWorkout && totalSets > 0 && (
                  <MotionPressable accessibilityRole="button" accessibilityLabel="Finish workout" disabled={busy}
                    onPress={() => { editor.close(); setWorkoutExit('save'); }} style={styles.finishWorkout}>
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
                    <Animated.View key={route.key} style={[StyleSheet.absoluteFill, !visible && hiddenScene,
                      route.tab === 'muscle-goals' && visible && {
                        opacity: goalsExit.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.85, 0] }),
                        transform: [
                          { translateY: goalsExit.interpolate({ inputRange: [0, 1], outputRange: [0, 54] }) },
                          { scale: goalsExit.interpolate({ inputRange: [0, 1], outputRange: [1, 0.91] }) },
                        ],
                      }]}
                      pointerEvents={visible ? 'auto' : 'none'}
                      aria-hidden={!visible} accessibilityElementsHidden={!visible}
                      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}>
                      {route.tab === 'graph-exercises' ? (
                        <GraphExerciseScreen
                          catalog={catalog}
                          selected={route.selected}
                          revision={historyRevision}
                          app={app}
                          onSelect={chooseProgressExercise}
                        />
                      ) : <ScrollView ref={(view) => {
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
                        {route.tab === 'settings' ? (
                          <SettingsScreen app={app} profile={profile} onProfileChange={saveProfile} onRetryProfile={retryProgress}
                            trainingPlan={trainingPlan} trainingPlanFailed={trainingPlanFailed}
                            weeklyWorkouts={weeklyWorkouts} weeklyWorkoutsFailed={weeklyWorkoutsFailed}
                            onRetryWeeklyWorkouts={retryWeeklyWorkouts} onWeeklyWorkoutGoal={changeWeeklyWorkoutGoal}
                            onRetryTrainingPlan={retryTrainingPlan} onGoal={changeGoal} />
                        ) : !loaded || (app.loading && !app.ready) ? (
                          error ? (
                            <MotionPressable accessibilityRole="button" onPress={retryWorkoutLog} disabled={busy}
                              style={[styles.action, busy && styles.disabled]}>
                              <Text style={styles.actionText}>Retry</Text>
                            </MotionPressable>
                          ) : <Text style={styles.body}>Opening workout log…</Text>
                        ) : route.tab === 'home' ? (
                          <HomeScreen
                            visible={visible}
                            draft={draftSummary}
                            profile={profile}
                            trainingLevel={trainingProfile?.training}
                            weeklyWorkouts={weeklyWorkouts}
                            onProfile={() => selectTab('profile')}
                            onProfileChange={saveProfile}
                            trainingPlan={trainingPlan}
                            trainingPlanFailed={trainingPlanFailed}
                            recap={recap}
                            progressFailed={progressFailed}
                            catalog={catalog}
                            historyRevision={historyRevision}
                            workoutHeatmapFullColorSets={workoutHeatmapFullColorSets}
                            onWorkout={openWorkout}
                            onHistory={openHistory}
                            onGraphs={openGraphs}
                            onMuscleGoals={openMuscleGoals}
                            onMuscleSplit={openMuscleSplit}
                            onRetry={retryProgress}
                            getScrollView={() => visible ? scrollViews.current.get(route.key) : undefined}
                          />
                        ) : route.tab === 'profile' ? (
                          <ProfileScreen profile={profile} progress={trainingProfile} catalog={catalog} onChange={saveProfile}
                            onProgress={openProgress} onRetry={retryProgress} />
                        ) : route.tab === 'graphs' ? (
                          <GraphsScreen onExercises={() => openGraphExercises()} onBodyweight={openBodyweightGraph} />
                        ) : route.tab === 'graph-bodyweight' ? (
                          <BodyweightGraphScreen profile={profile} failed={profileFailed} onRetry={retryProgress} />
                        ) : route.tab === 'muscle-split' ? (
                          <MuscleSplitScreen catalog={catalog} revision={historyRevision} />
                        ) : route.tab === 'muscle-goals' ? (
                          <WeeklyMuscleGoalsScreen plan={trainingPlan} failed={trainingPlanFailed} onRetry={retryTrainingPlan} />
                        ) : route.tab === 'workout' ? (
                          activeRoutine && (
                            <RoutineWorkout active={activeRoutine} draft={draft} catalog={catalog} busy={busy || app.saving} editor={editor} machineLoad={machineLoad}
                              onLog={logRoutineSlot} onRemove={removeSet} onAddSet={addRoutineSlot}
                              onAddExercise={() => { editor.close(); setChoosing({}); }}
                              onDiscard={() => {
                                editor.close();
                                if (totalSets) setWorkoutExit('discard');
                                else void discardWorkout();
                              }}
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
                            firstTrainingWeek={weeklyWorkouts?.firstWeek} currentWeek={currentWeek}
                            revision={historyRevision} onChanged={onHistoryChanged}
                            onWorkoutJump={(y) => scrollViews.current.get(route.key)?.scrollTo({ y, animated: !reduceMotion })} />
                        ) : (
                          <ProgressScreen
                            catalog={catalog}
                            exerciseId={route.exerciseId}
                            liftHistories={trainingProfile?.lifts}
                            target={route.target}
                            pinMode={machineLoad.pinIds.includes(route.exerciseId)}
                            revision={historyRevision}
                            onChooseExercise={() => openGraphExercises(route.exerciseId)}
                            onChooseMachine={chooseProgressMachine}
                            onHistory={openHistory}
                          />
                        )}
                      </ScrollView>}
                    </Animated.View>
                  );
                })}
              </Animated.View>
            </View>
            {keypadOpen && <RoutineKeypad editor={editor} busy={busy} />}
            {!keyboardOpen && !keypadOpen && tab !== 'settings' && (
              <BottomNavigation
                current={tab === 'progress' || tab === 'graphs' || tab === 'graph-exercises' || tab === 'graph-bodyweight'
                  || tab === 'workout' || tab === 'muscle-split' || tab === 'muscle-goals'
                  ? routes[0].tab === 'history' ? 'history' : routes[0].tab === 'profile' ? 'profile' : 'home'
                  : tab}
                disabled={busy || !loaded || app.loading}
                reduceMotion={reduceMotion}
                onSelect={(next) => {
                  if (next === 'home' && tab === 'muscle-goals') closeRoute();
                  else selectTab(next);
                }}
              />
            )}
          </KeyboardAvoidingView>
          {isPaper && <PaperGrain />}
          {showLog && tab === 'workout' && (
            <SessionLogSheet draft={draftState} catalog={catalog} restSince={restSince}
              busy={busy} error={error} onRemove={removeSet} onClose={() => setShowLog(false)} />
          )}
          {routinePicker && (
            <RoutinePicker machinePicker={machinePicker} machineLoad={machineLoad} routines={routines} catalog={catalog} goals={routineGoals} busy={busy} onStart={beginRoutine}
              onSave={saveRoutineTemplate} onEmpty={startEmptyWorkout} onClose={closeRoutinePicker} />
          )}
          {showWorkout && workoutExit === 'save' && (
            <WorkoutFinishSheet busy={busy} canUpdate={routineChanged} onSave={finishWorkout}
              onClose={() => setWorkoutExit(undefined)} />
          )}
          {showWorkout && workoutExit === 'discard' && (
            <WorkoutDiscardSheet busy={busy} onDiscard={discardWorkout} onClose={() => setWorkoutExit(undefined)} />
          )}
          {choosing && (
            <ExercisePicker
              swapping={swapping}
              catalog={catalog}
              excluded={usedRoutineExercises || undefined}
              machinePicker={machinePicker}
              onSelect={async (id) => {
                setChoosing(undefined);
                if (swapping) {
                  if (!await swapRoutineLift(swapping.id, id)) return;
                  editor.clearLift(swapping.id);
                } else if (!await addRoutineLift(id)) return;
                machinePicker.remember(id);
              }}
              onClose={() => setChoosing(undefined)}
            />
          )}
          {sessionResult && (
            <SessionResults result={sessionResult} catalog={catalog} profileSex={profile?.comparison?.sex}
              workoutHeatmapFullColorSets={workoutHeatmapFullColorSets}
              onClose={() => closeSessionResult(false)} onHistory={() => closeSessionResult(true)} />
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </ReducedMotion.Provider>
  );
}

const useStyles = createThemedStyles(({ colors, depth }) => StyleSheet.create({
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
  settingsButton: { marginStart: 'auto' },
  compactTopBar: { paddingHorizontal: 12, gap: 4 },
  compactTitle: { fontSize: 23 },
  appTitle: { minWidth: 0, flexShrink: 1, color: colors.onSurface, fontSize: 30, fontWeight: '700' },
  serifTitle: { fontFamily: newspaperSerif },
  masthead: { borderTopWidth: 3, borderColor: colors.onSurface, marginHorizontal: 20, paddingHorizontal: 0 },
  newspaperTitle: { fontSize: 33, fontWeight: '900', letterSpacing: -1.2, flexGrow: 1, textAlign: 'center' },
  comicMasthead: { backgroundColor: colors.tertiaryContainer, borderWidth: 2, borderColor: colors.onSurface,
    marginHorizontal: 20, marginTop: 6, paddingHorizontal: 12, overflow: 'hidden' },
  comicMastheadDots: { position: 'absolute', top: -40, end: -12, width: 175, height: 175, opacity: 0.4 },
  comicTitle: { color: colors.error, fontSize: 39, fontWeight: '900', fontStyle: 'italic', letterSpacing: -1,
    textTransform: 'uppercase', textShadowColor: colors.onSurface, textShadowOffset: { width: 2, height: 2 }, textShadowRadius: 0 },
  comicSettings: { borderWidth: 2, borderColor: colors.onSurface, borderRadius: 2, backgroundColor: colors.surfaceContainer, boxShadow: 'none' },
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

}));
