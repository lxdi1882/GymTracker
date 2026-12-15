import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  BackHandler,
  I18nManager,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Image as SvgImage, Pattern, Rect } from 'react-native-svg';

import { trainingDay } from '../history';
import { WorkoutCheckInScreen } from './workout-check-in-screen';
import { restTimerForExercise, type RestTimerPreferences } from '../app-preferences';
import { MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { saveWorkoutResume } from '../workout-storage';
import type { WorkoutResume } from '../workout-resume';
import { BottomNavigation } from './bottom-navigation';
import { baseExerciseId, exerciseName, supportsPinLevel } from '../exercises';
import { ExercisePicker } from './exercise-picker';
import { WeeklyRoutineSheet } from './weekly-routine';
import { HomeScreen } from './home-screen';
import { GraphExerciseScreen } from './graph-exercise-screen';
import { BodyweightGraphScreen, GraphsScreen } from './graphs-screen';
import { RecordsScreen } from './records-screen';
import { HistoryScreen } from './history-screen';
import { MuscleSplitScreen } from './muscle-split-screen';
import { ProfileScreen } from './profile-screen';
import { ActivityScreen } from './profile-showcase';
import { SettingsScreen, WeeklyWorkoutGoal } from './settings-screen';
import { MuscleGoalSettings, WeeklyMuscleGoalsScreen } from './training-plan-ui';
import { ProgressScreen } from './progress-screen';
import type { MachinePicker } from './machine-options';
import type { MachineLoadPreferences } from './machine-load-choice';
import { RoutinePicker } from './routine-picker';
import { RoutineKeypad, RoutineWorkout, useRoutineSetInput } from './routine-workout';
import { WorkoutDiscardSheet, WorkoutFinishSheet } from './workout-finish-sheet';
import { RestTimerSheet, SessionLogSheet, WorkoutTimers } from './session-clock';
import { AppSounds, useAppSound } from '../app-sounds';
import { bold, ink, mango, mint, marine, paper } from './rhythm';
import { SessionResults } from './rank-results';
import { completedRoutineSlots, plannedExerciseIds } from '../routines';
import { createThemedStyles, newspaperSerif, resolveTheme, ThemeContext, themes, useTheme } from '../theme';
import { WeightUnitContext } from '../weight-unit-context';
import { useAppPreferences } from '../view-models/use-app-preferences';
import { useGymTrackerViewModel } from '../view-models/use-gym-tracker-view-model';
import { parseWorkoutNotificationTarget, supportsWorkoutNotifications, syncWorkoutNotification, workoutNotificationSet } from '../workout-notifications';

const tabs = ['home', 'history', 'profile'];
const titles = { home: 'Home', workout: 'Workout', 'muscle-split': 'Muscle split', 'muscle-goals': 'Weekly goals',
  history: 'History', records: 'Personal records', activity: 'Training activity', graphs: 'Graphs', 'graph-exercises': 'Exercises', 'graph-bodyweight': 'Bodyweight', 'graph-check-in': 'Sleep & Energy',
  progress: 'Exercise graph', profile: 'Profile', settings: 'Settings' };
const hiddenScene = Platform.OS === 'web' ? { opacity: 0, visibility: 'hidden' as const } : { opacity: 0 };
const paperGrain = require('../../assets/paper-grain.png');
const paperGrainTileSize = 192;
const shellMaxWidth = 600;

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
  return (
    <ThemeContext.Provider value={resolveTheme(theme, systemTheme)}>
      <WeightUnitContext.Provider value={weightUnit}>
        <SafeAreaProvider>
          <AppSounds muted={!app.ready || !!app.preferences.muteSounds}>
            <GymTrackerContent app={app} />
          </AppSounds>
        </SafeAreaProvider>
      </WeightUnitContext.Provider>
    </ThemeContext.Provider>
  );
}

function GymTrackerContent({ app }: { app: ReturnType<typeof useAppPreferences> }) {
  const theme = useTheme();
  const { colors } = theme;
  const play = useAppSound();
  const isPaper = theme === themes.paper;
  const isNewspaper = theme === themes['training-times'];
  const styles = useStyles();
  const {
    tab, draft, draftState, lastTimed, catalog, routes, activeRoute, backTab, goBack, historyRevision, onHistoryChanged, chooseProgressExercise, chooseProgressMachine, totalSets, recap, draftSummary,
    loaded, busy, error, progressFailed, trainingPlan, trainingPlanFailed, routineGoals, retryTrainingPlan, changeGoal,
    profile, profileFailed, trainingProfile, saveProfile, sessionResult, closeSessionResult,
    currentDay, currentWeek, weeklyWorkouts, weeklyWorkoutsFailed, retryWeeklyWorkouts, changeWeeklyWorkoutGoal,
    showReplay, openRecords, openActivity, selectTab, openSettings, openWorkout, openHistory, openProgress, openGraphs, openGraphExercises, openBodyweightGraph, openCheckInGraph, openMuscleSplit, openMuscleGoals, removeSet, finishWorkout,
    retryWorkoutLog, retryProgress,
    weeklyRoutine, scheduledRoutine, planningWeek, planWeek, saveWeek, closeWeek,
    routines, activeRoutine, workoutResume, routinePicker, beginRoutine, saveRoutineTemplate, addRoutineLift, swapRoutineLift, addNamedMachine, addRoutineSlot, removeRoutineSlot, logRoutineSlot, discardWorkout, setFeedback, canUndoRemove, undoRemoveSet,
    deleteRoutineTemplate, closeRoutinePicker, startEmptyWorkout, confirmRoutineGenerated, restDeadline, adjustRestTimer, skipRestTimer,
  } = useGymTrackerViewModel(app.preferences);
  const { width, height: screenHeight, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const profileTopInset = width <= shellMaxWidth && !error ? insets.top : 0;
  const profileAtStatusBar = tab === 'profile' && profileTopInset > 0;
  const profileCoverHeight = useRef(0);
  const [scrolledProfileKey, setScrolledProfileKey] = useState<number>();
  const coverAtStatusBar = profileAtStatusBar && scrolledProfileKey !== activeRoute.key;
  const compactHeader = width < 370 || fontScale >= 1.5;
  const sessionStart = activeRoutine?.startedAt;
  const initialResume = workoutResume?.session === sessionStart ? workoutResume : null;
  const resume = useRef<WorkoutResume | null>(null);
  if (resume.current?.session !== sessionStart) {
    resume.current = sessionStart === undefined ? null : initialResume ?? { session: sessionStart, offset: 0, values: {} };
  }
  const scrollSave = useRef<ReturnType<typeof setTimeout>>(undefined);
  const persistResume = useCallback(() => {
    clearTimeout(scrollSave.current);
    scrollSave.current = undefined;
    if (resume.current) void saveWorkoutResume(resume.current).catch(() => {});
  }, []);
  const editor = useRoutineSetInput(sessionStart, draft, activeRoutine?.bodyweightKg, initialResume?.values, (values) => {
    if (!resume.current) return;
    resume.current = { ...resume.current, values };
    persistResume();
  });
  useLayoutEffect(() => {
    if (initialResume && resume.current?.session === initialResume.session) {
      resume.current = { ...resume.current, values: initialResume.values };
    }
  }, [initialResume]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && scrollSave.current) persistResume();
    });
    const flush = () => { if (scrollSave.current) persistResume(); };
    if (Platform.OS === 'web') window.addEventListener('pagehide', flush);
    return () => {
      flush();
      subscription.remove();
      if (Platform.OS === 'web') window.removeEventListener('pagehide', flush);
    };
  }, [persistResume]);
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
  const workoutScroll = useRef({ route: -1, offset: 0, height: 0, contentHeight: 0, restoreTo: 0 });
  if (tab === 'workout' && workoutScroll.current.route !== activeRoute.key) {
    workoutScroll.current = { route: activeRoute.key, offset: 0, height: 0, contentHeight: 0, restoreTo: resume.current?.offset ?? 0 };
  }
  const exerciseOffsets = useRef(new Map<string, () => number>());
  const [workoutFocus, setWorkoutFocus] = useState<{ session: number; id: string }>();
  const [workoutExit, setWorkoutExit] = useState<'save' | 'discard'>();
  const [showLog, setShowLog] = useState(false);
  const [notificationTarget, setNotificationTarget] = useState<ReturnType<typeof parseWorkoutNotificationTarget>>();
  const [restTimerSheet, setRestTimerSheet] = useState<{ exerciseId?: string }>();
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
    setRestTimerSheet(undefined);
    if (!sessionResult) play('step');
    if (reduceMotion) {
      screenOffset.setValue(0);
      screenOpacity.setValue(1);
      return;
    }

    screenOffset.setValue(direction * 26);
    screenOpacity.setValue(0.68);
    const transition = Animated.parallel([
      Animated.spring(screenOffset, { toValue: 0, ...motion.spatial, useNativeDriver: nativeMotion, isInteraction: false }),
      Animated.timing(screenOpacity, {
        toValue: 1, duration: 175, easing: motion.enter, useNativeDriver: nativeMotion, isInteraction: false,
      }),
    ]);
    transition.start();
    return () => transition.stop();
  }, [activeRoute.key, tab, routes.length, reduceMotion, screenOffset, screenOpacity, editor.close, play, sessionResult]);

  useLayoutEffect(() => {
    if (!reduceMotion) return;
    screenOffset.setValue(0);
    screenOpacity.setValue(1);
  }, [reduceMotion, screenOffset, screenOpacity]);

  const template = activeRoutine && !activeRoutine.unplanned && routines.find(({ id }) => id === activeRoutine.routine.id);
  const routineChanged = !!template && !activeRoutine?.hasDeletedSet && !activeRoutine?.lightDay
    && JSON.stringify(template.lifts) !== JSON.stringify(activeRoutine?.routine.lifts);
  const usedRoutineExercises = activeRoutine && plannedExerciseIds(activeRoutine);
  const swapping = catalog.find(({ id }) => id === choosing?.swapFrom);
  const showWorkout = loaded && tab === 'workout';
  const restSince = lastTimed?.set.loggedAtMs ?? null;
  const pendingValues = editor.values;

  useEffect(() => {
    if (!loaded || !app.ready || !supportsWorkoutNotifications) return;
    const timer = activeRoutine && restSince !== null && restDeadline !== null
      ? { session: activeRoutine.startedAt, setAt: restSince, deadline: restDeadline } : undefined;
    syncWorkoutNotification(activeRoutine, draft, catalog, pendingValues, app.preferences, timer);
  }, [activeRoutine, app.preferences, app.ready, catalog, draft, loaded, pendingValues, restDeadline, restSince, theme]);

  useEffect(() => {
    if (!supportsWorkoutNotifications) return;
    let received = false;
    let mounted = true;
    const subscription = Linking.addEventListener('url', ({ url }) => {
      received = true;
      setNotificationTarget(parseWorkoutNotificationTarget(url));
    });
    void Linking.getInitialURL().then((url) => {
      if (mounted && !received) setNotificationTarget(parseWorkoutNotificationTarget(url));
    }).catch(() => {});
    return () => { mounted = false; subscription.remove(); };
  }, []);

  const editorTarget = notificationTarget?.exerciseId !== undefined && activeRoutine?.startedAt === notificationTarget.session
    ? workoutNotificationSet(activeRoutine, draft, pendingValues, app.preferences) : undefined;
  const requestedEditor = editorTarget?.field && editorTarget.slot.exerciseId === notificationTarget?.exerciseId
    && editorTarget.slot.slot === notificationTarget.slot ? { slot: editorTarget.slot, field: editorTarget.field } : undefined;

  useEffect(() => {
    if (!notificationTarget || !loaded || busy) return;
    if (notificationTarget.session !== activeRoutine?.startedAt) {
      setNotificationTarget(undefined);
      return;
    }
    if (tab !== 'workout') {
      openWorkout();
      return;
    }
    if (notificationTarget.review && totalSets) setWorkoutExit('save');
    if (!requestedEditor) setNotificationTarget(undefined);
  }, [activeRoutine, busy, loaded, notificationTarget, openWorkout, requestedEditor, tab, totalSets]);
  const timerExerciseId = restTimerSheet?.exerciseId;
  const defaultRestSeconds = app.preferences.restTimerSeconds;

  async function changeRestDuration(seconds: number | null) {
    let patch: Partial<RestTimerPreferences>;
    if (timerExerciseId === undefined) {
      if (seconds === null || seconds === defaultRestSeconds) return true;
      patch = { restTimerSeconds: seconds };
    } else {
      const overrides = { ...app.preferences.restTimerByExercise };
      if (seconds === null) delete overrides[timerExerciseId];
      patch = { restTimerByExercise: seconds === null ? overrides : { ...overrides, [timerExerciseId]: seconds } };
    }
    const saved = await app.change(patch);
    if (saved && lastTimed && !restTimerForExercise({ ...app.preferences, ...patch }, lastTimed.exerciseId)) skipRestTimer();
    return saved;
  }
  const currentLifts = activeRoutine?.routine.lifts;
  const focusedId = workoutFocus?.session === sessionStart ? workoutFocus?.id : initialResume?.exerciseId;
  const focusedExercise = currentLifts?.find(({ exerciseId }) => exerciseId === focusedId);
  const lastExercise = currentLifts?.find(({ exerciseId }) => exerciseId === lastTimed?.exerciseId
    || activeRoutine?.swappedFrom?.[exerciseId]?.includes(lastTimed?.exerciseId ?? ''));
  const currentExercise = focusedExercise ?? lastExercise ?? currentLifts?.find(({ exerciseId, setCount }) =>
    completedRoutineSlots(activeRoutine!, exerciseId, draft).size < setCount) ?? currentLifts?.[0];
  const workingSets = draft.reduce((count, lift) => count + lift.sets.filter((set) => !set.isWarmup).length, 0);
  const plan = activeRoutine?.plan;
  const planned = plan?.length ? {
    total: plan.length,
    done: plan.filter(({ exerciseId, slot }) => draft.some((lift) => lift.exerciseId === exerciseId
      && lift.sets.some((set) => !set.isWarmup && set.routineSlot === slot))).length,
  } : undefined;

  return (
    <SafeAreaView edges={profileAtStatusBar ? ['left', 'right']
      : tab === 'settings' ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']} style={styles.screen}>
      <ReducedMotion.Provider value={reduceMotion}>
        <StatusBar style={coverAtStatusBar ? 'light' : colors.statusBar} />
        {Platform.OS === 'android' && <NavigationBar style={colors.statusBar} />}
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.layout}>
          <View style={styles.shell}>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Animated.View style={[styles.layout, { opacity: screenOpacity, transform: [
              { translateX: screenOffset },
              { scale: screenOpacity.interpolate({ inputRange: [0.68, 1], outputRange: [0.977, 1] }) },
            ] }]}>
              {routes.map((route, index) => {
                const visible = route.key === activeRoute.key;
                const parentTab = routes[index - 1]?.tab;
                const workoutRoute = route.tab === 'workout' && loaded;
                const showRestore = workoutRoute && visible && canUndoRemove && !keypadOpen;
                function restoreWorkoutScroll() {
                  const scroll = workoutScroll.current;
                  const view = scrollViews.current.get(route.key);
                  if (!view || scroll.route !== route.key || !scroll.height || !scroll.contentHeight || !scroll.restoreTo) return;
                  const y = Math.max(0, Math.min(scroll.restoreTo, scroll.contentHeight - scroll.height));
                  scroll.restoreTo = 0;
                  scroll.offset = y;
                  view.scrollTo({ y, animated: false });
                }
                function jumpToWorkoutExercise(id: string) {
                  const y = exerciseOffsets.current.get(id)?.();
                  if (y !== undefined) scrollViews.current.get(route.key)?.scrollTo({ y: Math.max(0, y - 4), animated: !reduceMotion });
                }
                const heading = !(route.tab === 'history' && !parentTab) && route.tab !== 'home' && route.tab !== 'profile' && (
                  <View style={[styles.topBar, workoutRoute && compactHeader && styles.compactTopBar]}>
                    {parentTab && (
                      <MotionPressable accessibilityRole="button" accessibilityLabel={`Back to ${titles[parentTab]}`}
                        onPress={closeRoute} style={styles.headerButton}>
                        <View style={[styles.headerButtonFace, theme.pop && workoutRoute && { backgroundColor: mint }]}>
                          <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={19}
                            color={theme.pop && workoutRoute ? ink : colors.primary} accessible={false} aria-hidden />
                        </View>
                      </MotionPressable>
                    )}
                    <Text accessibilityRole="header" style={[styles.appTitle, (isPaper || isNewspaper) && styles.serifTitle,
                      workoutRoute && styles.compactTitle, theme.pop && workoutRoute && { color: paper }]}>
                      {titles[route.tab]}
                    </Text>
                    {workoutRoute && totalSets > 0 && (
                      <MotionPressable accessibilityRole="button" accessibilityLabel="Finish workout" disabled={busy}
                        onPress={() => { editor.close(); setWorkoutExit('save'); }} style={styles.finishWorkout}>
                        <MaterialCommunityIcons name="check" size={18} color={theme.pop ? ink : colors.primary} accessible={false} />
                        <Text style={[styles.accent, theme.pop && { ...bold, color: ink }]}>{compactHeader ? 'Finish' : 'Finish workout'}</Text>
                      </MotionPressable>
                    )}
                  </View>
                );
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
                    {workoutRoute && visible && activeRoutine && (
                      <View style={styles.workoutHeader}>
                        {heading}
                        <WorkoutTimers draft={!totalSets ? { ...draftState, runningSinceMs: activeRoutine.startedAt } : draftState}
                          totalSets={totalSets} restSince={restSince} restDeadline={restDeadline} planned={planned} workingSets={workingSets}
                          currentExercise={currentExercise && currentLifts && {
                            id: currentExercise.exerciseId,
                            name: exerciseName(currentExercise.exerciseId, catalog),
                            index: currentLifts.indexOf(currentExercise),
                          }}
                          feedback={setFeedback}
                          onJump={() => { if (currentExercise) jumpToWorkoutExercise(currentExercise.exerciseId); }}
                          onOpenRest={() => { editor.close(); setRestTimerSheet({}); }}
                          onOpen={() => { editor.close(); setShowLog(true); }} />
                      </View>
                    )}
                    {route.tab === 'graph-exercises' ? (
                      <GraphExerciseScreen
                        heading={heading}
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
                        restoreWorkoutScroll();
                      } : undefined}
                      onContentSizeChange={workoutRoute && visible ? (_, height) => {
                        workoutScroll.current.contentHeight = height;
                        restoreWorkoutScroll();
                      } : undefined}
                      automaticallyAdjustContentInsets={route.tab === 'profile' ? false : undefined}
                      onScroll={route.tab === 'workout' && visible ? ({ nativeEvent }) => {
                        const scroll = workoutScroll.current;
                        if (scroll.restoreTo) return;
                        scroll.offset = Math.max(0, nativeEvent.contentOffset.y);
                        if (!resume.current || resume.current.offset === scroll.offset) return;
                        resume.current = { ...resume.current, offset: scroll.offset };
                        clearTimeout(scrollSave.current);
                        scrollSave.current = setTimeout(persistResume, 150);
                      } : route.tab === 'profile' && visible && profileAtStatusBar ? ({ nativeEvent }) => {
                      const beyondCover = profileCoverHeight.current > 0
                        && nativeEvent.contentOffset.y >= profileCoverHeight.current - profileTopInset;
                        setScrolledProfileKey(beyondCover ? route.key : undefined);
                      } : undefined}
                      scrollEventThrottle={16}
                      contentContainerStyle={[styles.content, route.tab === 'workout' && styles.workoutContent, showRestore && styles.workoutRestoreInset,
                        route.tab === 'profile' && styles.profileContent]}>
                      {(!workoutRoute || !activeRoutine) && heading}
                      {route.tab === 'settings' ? (
                        <SettingsScreen app={app} profile={profile} onProfileChange={saveProfile} onRetryProfile={retryProgress}
                          trainingPlan={trainingPlan} trainingPlanFailed={trainingPlanFailed}
                          weeklyWorkouts={weeklyWorkouts} weeklyWorkoutsFailed={weeklyWorkoutsFailed}
                          onRetryWeeklyWorkouts={retryWeeklyWorkouts} onWeeklyWorkoutGoal={changeWeeklyWorkoutGoal}
                          onRetryTrainingPlan={retryTrainingPlan} onGoal={changeGoal} />
                      ) : route.tab === 'profile' ? (
                        <ProfileScreen profile={profile} profileFailed={profileFailed} progress={trainingProfile} catalog={catalog} topInset={profileTopInset}
                          onActivity={openActivity} today={currentDay} onSettings={openSettings} onProgress={openProgress}
                          onRetry={retryProgress} onLayout={({ nativeEvent }) => { profileCoverHeight.current = nativeEvent.layout.height; }} />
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
                          today={currentDay}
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
                          onRecords={openRecords}
                          onPlanWeek={planWeek}
                          weeklyRoutine={weeklyRoutine}
                          scheduledRoutine={scheduledRoutine}
                          onWorkout={openWorkout}
                          onHistory={openHistory}
                          onGraphs={openGraphs}
                          onMuscleGoals={openMuscleGoals}
                          onMuscleSplit={openMuscleSplit}
                          onRetry={retryProgress}
                          getScrollView={() => visible ? scrollViews.current.get(route.key) : undefined}
                        />
                      ) : route.tab === 'graphs' ? (
                        <GraphsScreen onExercises={() => openGraphExercises()} onBodyweight={openBodyweightGraph} onCheckIn={openCheckInGraph} />
                      ) : route.tab === 'graph-check-in' ? (
                        <WorkoutCheckInScreen revision={historyRevision} visible={visible}
                          onWorkout={(workout) => openHistory(workout.localTrainingDay ?? trainingDay(new Date(workout.completedAt)), workout.id)} />
                      ) : route.tab === 'graph-bodyweight' ? (
                        <BodyweightGraphScreen profile={profile} failed={profileFailed} onRetry={retryProgress} />
                      ) : route.tab === 'muscle-split' ? (
                        <MuscleSplitScreen catalog={catalog} revision={historyRevision} />
                      ) : route.tab === 'muscle-goals' ? (
                        <>
                          <WeeklyWorkoutGoal summary={weeklyWorkouts} failed={weeklyWorkoutsFailed}
                            onRetry={retryWeeklyWorkouts} onChange={changeWeeklyWorkoutGoal} />
                          <MuscleGoalSettings plan={trainingPlan} failed={trainingPlanFailed} onRetry={retryTrainingPlan} onGoal={changeGoal} />
                          <WeeklyMuscleGoalsScreen plan={trainingPlan} failed={trainingPlanFailed} onRetry={retryTrainingPlan} />
                        </>
                      ) : route.tab === 'workout' ? (
                        activeRoutine && (
                          <RoutineWorkout active={activeRoutine} draft={draft} catalog={catalog} busy={busy || app.saving} editor={editor} machineLoad={machineLoad}
                            requestedEditor={visible ? requestedEditor : undefined}
                            onRequestedEditorOpened={() => setNotificationTarget(undefined)}
                            restTimerPreferences={app.preferences}
                            onRestTimer={(exerciseId) => { editor.close(); setRestTimerSheet({ exerciseId }); }}
                            onLog={logRoutineSlot} onRemove={removeSet} onAddSet={addRoutineSlot} onDeleteSlot={removeRoutineSlot}
                            onAddExercise={() => { editor.close(); setChoosing({}); }}
                            onDiscard={() => {
                              editor.close();
                              if (totalSets) setWorkoutExit('discard');
                              else void discardWorkout();
                            }}
                            onSwap={(exerciseId) => { editor.close(); setChoosing({ swapFrom: exerciseId }); }}
                            onExercise={(id) => {
                              setWorkoutFocus((current) => current?.session === activeRoutine.startedAt && current.id === id
                                ? current : { session: activeRoutine.startedAt, id });
                              if (!resume.current || resume.current.exerciseId === id) return;
                              resume.current = { ...resume.current, exerciseId: id };
                              persistResume();
                            }}
                            onLocate={(id, offset) => exerciseOffsets.current.set(id, offset)}
                            onJump={jumpToWorkoutExercise}
                            onReveal={(y) => {
                              const { offset, height } = workoutScroll.current;
                              const keypadSpace = width > screenHeight && screenHeight < 480 ? 150 : 245;
                              const available = height - (keypadOpen ? 0 : keypadSpace);
                              if (y < offset || y + 62 > offset + available) {
                                scrollViews.current.get(route.key)?.scrollTo({ y: Math.max(0, y - 12), animated: !reduceMotion });
                              }
                            }} />
                        )
                      ) : route.tab === 'activity' ? (
                        <ActivityScreen workoutsByDay={trainingProfile?.summary.workoutsByDay ?? {}} today={currentDay} onHistory={openHistory} />
                      ) : route.tab === 'records' ? (
                        <RecordsScreen catalog={catalog} exerciseId={route.exerciseId} lifts={trainingProfile && trainingProfile.lifts}
                          onChoose={openRecords} onRetry={retryProgress} revision={historyRevision} onHistory={openHistory} onGraph={openProgress} />
                      ) : route.tab === 'history' ? (
                        <HistoryScreen nested={!!parentTab} catalog={catalog} initialDay={route.day}
                          initialWorkoutId={route.workoutId} onProgress={openProgress} onReplay={showReplay} onRecords={() => openRecords()}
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
                          onRecords={openRecords}
                          onHistory={openHistory}
                        />
                      )}
                    </ScrollView>}
                    {showRestore && (
                      <Reveal change="restore set log" distance={8} style={styles.workoutRestore}>
                        <Text accessibilityLiveRegion="polite" style={styles.workoutRestoreMessage}>Set log undone</Text>
                        <MotionPressable accessibilityRole="button" accessibilityLabel="Restore set log" onPress={undoRemoveSet}
                          disabled={busy} pressCorners={[16, 10]} style={styles.workoutRestoreButton}>
                          <Text style={styles.workoutRestoreLabel}>Restore</Text>
                        </MotionPressable>
                      </Reveal>
                    )}
                  </Animated.View>
                );
              })}
            </Animated.View>
          </View>
          {keypadOpen && <RoutineKeypad editor={editor} busy={busy} />}
          {!keyboardOpen && !keypadOpen && tab !== 'settings' && (
            <BottomNavigation
              current={tab === 'records' || tab === 'activity' || tab === 'progress' || tab === 'graphs' || tab === 'graph-exercises' || tab === 'graph-bodyweight' || tab === 'graph-check-in'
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
        {profileAtStatusBar && !coverAtStatusBar && (
          <View pointerEvents="none" style={[styles.profileStatusBar, { height: profileTopInset }]} />
        )}
        {showLog && tab === 'workout' && (
          <SessionLogSheet draft={draftState} catalog={catalog} restSince={restSince}
            busy={busy} error={error} onRemove={removeSet} onClose={() => setShowLog(false)} />
        )}
        {restTimerSheet && showWorkout && activeRoutine && (
          <RestTimerSheet defaultSeconds={defaultRestSeconds} deadline={timerExerciseId === undefined ? restDeadline : null}
            exercise={timerExerciseId !== undefined ? {
              name: exerciseName(timerExerciseId, catalog), seconds: app.preferences.restTimerByExercise?.[timerExerciseId],
            } : undefined}
            saving={app.saving} ready={app.ready} error={app.error}
            onChange={changeRestDuration} onAdjust={adjustRestTimer} onSkip={skipRestTimer}
            onClose={() => setRestTimerSheet(undefined)} />
        )}
        {routinePicker && (
          <RoutinePicker scheduledRoutine={scheduledRoutine} onPlanWeek={planWeek} machinePicker={machinePicker} machineLoad={machineLoad} routines={routines} catalog={catalog} goals={routineGoals} busy={busy} onStart={beginRoutine}
            profileSex={profile?.comparison?.sex} onGenerated={confirmRoutineGenerated}
            onSave={saveRoutineTemplate} onDelete={deleteRoutineTemplate} onEmpty={startEmptyWorkout} onClose={closeRoutinePicker} />
        )}
        {planningWeek && <WeeklyRoutineSheet week={weeklyRoutine} routines={routines} busy={busy} onSave={saveWeek}
          onClose={closeWeek} onCreate={!activeRoutine && !draft.length ? () => { closeWeek(); openWorkout(); } : undefined} />}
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
          <SessionResults muted={!!app.preferences.muteSounds} result={sessionResult} catalog={catalog} profileSex={profile?.comparison?.sex}
            workoutHeatmapFullColorSets={workoutHeatmapFullColorSets}
            onClose={() => closeSessionResult(false)} onHistory={sessionResult.historical ? undefined : () => closeSessionResult(true)} />
        )}
      </ReducedMotion.Provider>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ pop, display, colors, depth }) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  layout: { flex: 1 },
  shell: { flex: 1, width: '100%', maxWidth: shellMaxWidth, alignSelf: 'center' },
  finishWorkout: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 48, maxWidth: '52%', marginStart: 'auto', paddingHorizontal: 12, borderRadius: pop ? 28 : 16, backgroundColor: pop ? mango : colors.primaryContainer },
  topBar: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerButton: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  headerButtonFace: { width: 36, minHeight: 36, borderRadius: pop ? 20 : 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  compactTopBar: { gap: 4 },
  compactTitle: { fontSize: 20 },
  appTitle: { minWidth: 0, flexShrink: 1, color: colors.onSurface, fontSize: pop ? 30 : 22, letterSpacing: pop ? -0.9 : 0, fontWeight: '700', ...display },
  serifTitle: { fontFamily: newspaperSerif },
  content: { gap: 16, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  workoutHeader: { paddingHorizontal: 12, paddingTop: pop ? 6 : 0, paddingBottom: 8, gap: 3, backgroundColor: pop ? marine : colors.surface,
    borderBottomLeftRadius: pop ? 28 : 0, borderBottomRightRadius: pop ? 28 : 0,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.surfaceHigh },
  workoutContent: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 22 },
  workoutRestoreInset: { paddingBottom: 80 },
  workoutRestore: { position: 'absolute', bottom: 8, start: 16, end: 16, flexDirection: 'row', alignItems: 'center',
    gap: 8, paddingStart: 14, paddingEnd: 4, borderRadius: 20, backgroundColor: colors.chartSurface, boxShadow: depth.compact },
  workoutRestoreMessage: { flex: 1, color: colors.chartInk, fontWeight: '700', paddingVertical: 8 },
  workoutRestoreButton: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' },
  workoutRestoreLabel: { color: colors.chartAccent, fontWeight: '800' },
  profileContent: { paddingHorizontal: 0, paddingTop: 0 },
  profileStatusBar: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.surface },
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
  actionText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800', flexShrink: 1, ...display },
  disabled: { opacity: 0.5 },
  error: { color: colors.error, fontSize: 16, marginHorizontal: 20, marginBottom: 8 },

}));
