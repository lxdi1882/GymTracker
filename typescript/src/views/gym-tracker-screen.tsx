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
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { FocusInput, MotionPressable, ReducedMotion, Reveal, motion, nativeMotion } from '../motion';
import { BottomNavigation } from '../bottom-navigation';
import { ExercisePicker } from '../exercise-picker';
import { HomeScreen } from '../home-screen';
import { HistoryScreen } from './history-screen';
import { ProgressScreen } from './progress-screen';
import { LiftResults, SessionResults } from './rank-results';
import { formatPoints } from '../ranking';
import { colors, depth } from '../theme';
import { exerciseName } from '../exercises';
import type { WorkoutExercise } from '../workout';
import { useGymTrackerViewModel } from '../view-models/use-gym-tracker-view-model';

const tabs = ['home', 'workout', 'history', 'progress'];
const titles = { home: 'Gym Tracker', workout: 'Workout', history: 'History', progress: 'Progress' };
const hiddenScene = Platform.OS === 'web' ? { opacity: 0, visibility: 'hidden' as const } : { opacity: 0 };

export function GymTrackerScreen() {
  const {
    tab, draft, catalog, selected, selectedName, routes, activeRoute, backTab, goBack, historyRevision, onHistoryChanged, chooseProgressExercise, totalSets, recap, draftSummary,
    loaded, busy, error, reps, weight, warmUp, lastSet, latestSet, feedback, progressFailed,
    career, activeLiftHasSets, latestScore, liftResult, sessionResult, finishLift, closeLiftResult, closeSessionResult,
    selectTab, openWorkout, openHistory, openProgress, selectExercise, setReps, setWeight, useLastSet, toggleWarmUp, addSet, removeSet, finishWorkout,
    retryWorkoutLog, retryProgress,
  } = useGymTrackerViewModel();
  const [choosing, setChoosing] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const { width, fontScale } = useWindowDimensions();
  const compactDock = width < 350 || fontScale > 1.25;
  const scrollViews = useRef(new Map<number, ComponentRef<typeof ScrollView>>());
  const screenOffset = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const rowOffset = useRef(new Animated.Value(0)).current;
  const rowOpacity = useRef(new Animated.Value(1)).current;
  const setCountScale = useRef(new Animated.Value(1)).current;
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
    if (Platform.OS !== 'android' || !backTab) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (keyboardOpen) Keyboard.dismiss();
      else goBack();
      return true;
    });
    return () => subscription.remove();
  }, [backTab, goBack, keyboardOpen]);

  useLayoutEffect(() => {
    const previous = previousRoute.current;
    if (previous.key === activeRoute.key) return;
    const movement = routes.length === previous.depth
      ? Math.sign(tabs.indexOf(tab) - tabs.indexOf(previous.tab))
      : Math.sign(routes.length - previous.depth);
    const direction = movement * (I18nManager.isRTL ? -1 : 1);
    previousRoute.current = { key: activeRoute.key, tab, depth: routes.length };
    Keyboard.dismiss();
    setChoosing(false);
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
  }, [activeRoute.key, tab, routes.length, reduceMotion, screenOffset, screenOpacity]);

  useLayoutEffect(() => {
    if (reduceMotion) {
      screenOffset.setValue(0);
      screenOpacity.setValue(1);
      rowOffset.setValue(0);
      rowOpacity.setValue(1);
      setCountScale.setValue(1);
    }
  }, [reduceMotion, screenOffset, screenOpacity, rowOffset, rowOpacity, setCountScale]);

  useLayoutEffect(() => {
    if (!latestSet) {
      setCountScale.setValue(1);
      return;
    }
    Keyboard.dismiss();
    if (reduceMotion) return;

    rowOffset.setValue(18);
    rowOpacity.setValue(0.3);
    setCountScale.setValue(0.86);
    const entrance = Animated.parallel([
      Animated.spring(rowOffset, { toValue: 0, stiffness: 380, damping: 24, useNativeDriver: nativeMotion }),
      Animated.timing(rowOpacity, { toValue: 1, duration: 190, useNativeDriver: nativeMotion }),
      Animated.spring(setCountScale, { toValue: 1, stiffness: 380, damping: 20, mass: 1, useNativeDriver: nativeMotion }),
    ]);
    entrance.start();
    return () => entrance.stop();
  }, [latestSet, reduceMotion, rowOffset, rowOpacity, setCountScale]);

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
                  <MotionPressable accessibilityRole="button" accessibilityLabel={`Back to ${titles[backTab]}`}
                    onPress={goBack} style={styles.back}>
                    <MaterialCommunityIcons name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={23}
                      color={colors.primary} accessible={false} />
                  </MotionPressable>
                )}
                <Text accessibilityRole="header" style={styles.appTitle}>{titles[tab]}</Text>
              </View>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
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
                      }} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
                        {!loaded ? (
                          error ? (
                            <Action onPress={retryWorkoutLog} disabled={busy}>Retry</Action>
                          ) : <Text style={styles.body}>Opening workout log…</Text>
                        ) : route.tab === 'home' ? (
                          <HomeScreen
                            draft={draftSummary}
                            career={career}
                            recap={recap}
                            progressFailed={progressFailed}
                            catalog={catalog}
                            onWorkout={openWorkout}
                            onHistory={openHistory}
                            onProgress={openProgress}
                            onRetry={retryProgress}
                          />
                        ) : route.tab === 'workout' ? (
                          <>
                            <View style={styles.logHeading}>
                              <Text accessibilityRole="header" style={styles.sectionTitle}>Session log</Text>
                              <View style={styles.setCount}>
                                <Animated.Text style={[styles.count, { transform: [{ scale: setCountScale }] }]}>
                                  {totalSets}
                                </Animated.Text>
                                <Text style={styles.countLabel}>{totalSets === 1 ? 'set' : 'sets'}</Text>
                              </View>
                            </View>
                            {lastSet && (
                              <MotionPressable accessibilityRole="button"
                                accessibilityLabel={`Use last set for ${selectedName}, ${lastSet.weightKg} kilograms, ${lastSet.reps} reps`}
                                disabled={busy} onPress={useLastSet} style={styles.baseline}>
                                <View style={styles.baselineSummary}>
                                  <Text style={styles.muted}>Last session · {selectedName}</Text>
                                  <Text style={styles.setValue}>{lastSet.weightKg} kg × {lastSet.reps}</Text>
                                </View>
                                <Text style={styles.accent}>Use last set</Text>
                              </MotionPressable>
                            )}
                            {draft.length === 0 && (
                              <View style={styles.emptyLog}>
                                <MaterialCommunityIcons name="dumbbell" size={30} color={colors.primary} accessible={false} />
                                <Text accessibilityRole="header" style={styles.emptyTitle}>No sets logged yet</Text>
                                <Text style={styles.muted}>Choose a lift and log your first set below.</Text>
                              </View>
                            )}

                            {draft.map((exercise) => (
                              <SetList
                                key={exercise.exerciseId}
                                exercise={exercise}
                                name={exerciseName(exercise.exerciseId, catalog)}
                                remove={removeSet}
                                disabled={busy}
                                entry={latestSet?.exerciseId === exercise.exerciseId && !reduceMotion
                                  ? { index: latestSet.index, opacity: rowOpacity, offset: rowOffset }
                                  : undefined}
                              />
                            ))}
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
            {loaded && tab === 'workout' && (
              <Reveal change={tab} distance={14} style={styles.dockSurface}>
                <View style={styles.dock}>
                  {feedback && !keyboardOpen && (
                    <Reveal change={latestSet?.index ?? feedback.headline} style={styles.feedback}>
                      <View accessibilityLiveRegion="polite">
                        <View style={styles.feedbackHeading}>
                          <Text style={[styles.accent, styles.feedbackTitle]}>{feedback.headline}</Text>
                          {latestScore !== null && <Text style={styles.scoreTag}>Score {formatPoints(latestScore)}</Text>}
                        </View>
                        {feedback.detail && <Text style={styles.muted}>{feedback.detail}</Text>}
                      </View>
                    </Reveal>
                  )}
                  <MotionPressable
                    accessibilityRole="button"
                    accessibilityLabel={`Choose exercise, current exercise ${selectedName}`}
                    disabled={busy}
                    onPress={() => { Keyboard.dismiss(); setChoosing(true); }}
                    style={[styles.picker]}
                  >
                    <Text style={styles.pickerTitle}>{selectedName}</Text>
                    <MaterialCommunityIcons name="chevron-down" size={26} color={colors.primary} accessible={false} />
                  </MotionPressable>
                  <View style={[styles.dockControls, compactDock && styles.dockControlsStacked]}>
                    <View style={styles.fields}>
                      <View style={styles.field}>
                        <Text style={styles.muted}>Weight (kg)</Text>
                        <FocusInput
                          focusColor={colors.primary}
                          accessibilityLabel="Weight in kilograms"
                          keyboardType="decimal-pad"
                          value={weight}
                          onChangeText={setWeight}
                          placeholder="0"
                          placeholderTextColor={colors.onSurfaceVariant}
                          style={styles.input}
                          maxLength={12}
                        />
                      </View>
                      <View style={styles.field}>
                        <Text style={styles.muted}>Reps</Text>
                        <FocusInput
                          focusColor={colors.primary}
                          accessibilityLabel="Repetitions"
                          keyboardType="number-pad"
                          value={reps}
                          onChangeText={setReps}
                          placeholder="0"
                          placeholderTextColor={colors.onSurfaceVariant}
                          style={styles.input}
                          maxLength={6}
                        />
                      </View>
                    </View>
                    <Action icon="plus" onPress={addSet} disabled={busy || !selected}>Log set</Action>
                  </View>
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
                    {activeLiftHasSets && (
                      <MotionPressable accessibilityRole="button" accessibilityLabel={`Finish lift, ${selectedName}`}
                        onPress={finishLift} disabled={busy} style={styles.finishLift}>
                        <Text style={styles.accent}>Finish lift</Text>
                      </MotionPressable>
                    )}
                    {totalSets > 0 && <Action outlined onPress={finishWorkout} disabled={busy}>Finish workout</Action>}
                  </View>
                </View>
              </Reveal>
            )}
            {!keyboardOpen && (
              <BottomNavigation
                current={tab}
                disabled={busy || !loaded}
                reduceMotion={reduceMotion}
                onSelect={selectTab}
              />
            )}
          </KeyboardAvoidingView>
          {choosing && (
            <ExercisePicker
              selected={selected}
              catalog={catalog}
              onSelect={(id) => { selectExercise(id); setChoosing(false); }}
              onClose={() => setChoosing(false)}
            />
          )}
          {liftResult && (
            <LiftResults result={liftResult} name={exerciseName(liftResult.exerciseId, catalog)} onClose={closeLiftResult} />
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

function Action({ children, onPress, disabled, outlined, icon }: {
  children: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  outlined?: boolean;
  icon?: 'plus' | 'check';
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.action,
        outlined && styles.outlined,
        disabled && styles.disabled,
      ]}
    >
      {icon && <MaterialCommunityIcons name={icon} size={20} color={outlined ? colors.primary : colors.onPrimary} accessible={false} />}
      <Text style={outlined ? styles.accent : styles.actionText}>{children}</Text>
    </MotionPressable>
  );
}

function SetList({ exercise, name, remove, disabled, entry }: {
  exercise: WorkoutExercise;
  name: string;
  remove?: (id: string, index: number) => void;
  disabled?: boolean;
  entry?: { index: number; opacity: Animated.Value; offset: Animated.Value };
}) {
  return (
    <View style={[styles.setList, remove && styles.raisedSetList]}>
      <Text accessibilityRole="header" style={styles.exerciseTitle}>{name}</Text>
      {exercise.sets.map((set, index) => (
        <Animated.View
          key={index}
          style={[
            styles.setRow,
            entry?.index === index && { opacity: entry.opacity, transform: [{ translateX: entry.offset }] },
          ]}
        >
          <Text style={styles.muted}>{set.isWarmup ? 'Warm-up' : `Set ${index + 1}`}</Text>
          <Text style={styles.setValue}>{set.weightKg} kg × {set.reps}</Text>
          {remove && (
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={`Remove set ${index + 1} of ${name}`}
              disabled={disabled}
              onPress={() => remove(exercise.exerciseId, index)}
              style={styles.remove}
            >
              <MaterialCommunityIcons name="close" size={22} color={colors.onSurfaceVariant} accessible={false} />
            </MotionPressable>
          )}
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  layout: { flex: 1 },
  shell: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  baselineSummary: { flexShrink: 1, gap: 3 },
  baseline: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: 12, gap: 8, borderRadius: 15, backgroundColor: colors.surfaceHigh, boxShadow: depth.recessed },
  feedbackHeading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 5 },
  feedbackTitle: { flexShrink: 1 },
  scoreTag: { color: colors.onSecondaryContainer, backgroundColor: colors.secondaryContainer, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 10, fontWeight: '800', fontSize: 13 },
  finishLift: { minHeight: 48, paddingHorizontal: 6, justifyContent: 'center' },
  feedback: { paddingHorizontal: 10, paddingVertical: 7, gap: 3, borderRadius: 14, backgroundColor: colors.primaryContainer },
  dockOptions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  warmUp: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 8, borderRadius: 16 },
  warmUpActive: { backgroundColor: colors.primaryContainer, boxShadow: depth.recessed },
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
  logHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { color: colors.onSurface, fontSize: 23, fontWeight: '700' },
  setCount: {
    backgroundColor: colors.primaryContainer,
    borderRadius: 20,
    boxShadow: depth.recessed,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  count: { color: colors.onPrimaryContainer, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  countLabel: { color: colors.onPrimaryContainer, fontSize: 14 },
  dockSurface: { backgroundColor: colors.surfaceContainer, borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: depth.raised },
  dock: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 10 },
  dockControls: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  dockControlsStacked: { flexDirection: 'column', alignItems: 'stretch' },
  exerciseTitle: { color: colors.onSurface, fontSize: 19, fontWeight: '700' },
  body: { color: colors.onSurface, fontSize: 16 },
  muted: { color: colors.onSurfaceVariant, fontSize: 14 },
  accent: { color: colors.primary, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  picker: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 16,
    backgroundColor: colors.surfaceContainer,
    boxShadow: depth.compact,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pickerTitle: { color: colors.onSurface, fontSize: 17, fontWeight: '700', flexShrink: 1 },
  fields: { flexDirection: 'row', flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 8 },
  field: { flex: 1, minWidth: 0, gap: 4 },
  input: {
    minHeight: 54,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: 14,
    backgroundColor: colors.surfaceHigh,
    boxShadow: depth.recessed,
    color: colors.onSurface,
    fontSize: 24,
    fontWeight: '600',
    paddingHorizontal: 12,
    fontVariant: ['tabular-nums'],
  },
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
  outlined: { minHeight: 48, borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.surfaceContainer, boxShadow: depth.compact },
  disabled: { opacity: 0.5 },
  error: { color: colors.error, fontSize: 16, marginHorizontal: 20, marginBottom: 8 },
  setList: { backgroundColor: colors.surfaceContainer, borderRadius: 20, padding: 14, gap: 8 },
  raisedSetList: { boxShadow: depth.raised, marginVertical: 3 },
  setRow: {
    minHeight: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
  },
  setValue: { color: colors.onSurface, fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'], flexGrow: 1 },
  remove: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  emptyLog: { minHeight: 160, justifyContent: 'center', alignItems: 'flex-start', backgroundColor: colors.surfaceContainer, borderRadius: 24, gap: 8, padding: 20, boxShadow: depth.recessed },
  emptyTitle: { color: colors.onSurface, fontSize: 23, fontWeight: '700' },
});
