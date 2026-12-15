import { weekSchedule, weekdayIndex, type WeeklyRoutine } from '../weekly-routine';
import { replayWorkout, type Recap } from '../workout-replay';
import type { HistoryWorkout } from '../history';
import type { WorkoutResume } from '../workout-resume';
import { AndroidHaptics, ImpactFeedbackStyle, impactAsync, performAndroidHapticsAsync } from 'expo-haptics';
import { AppState, Platform } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';

import { exerciseName, exercises, type Exercise } from '../exercises';
import { maxRestTimerSeconds, restTimerForExercise, type RestTimerPreferences } from '../app-preferences';
import { dateForDay, trainingDay, type HomeTrainingHistory } from '../history';
import type { LiftChartTarget, WeeklyProgress } from '../progression';
import type { Muscle, PlanContext } from '../training-plan';
import { completedRoutineSlots, plannedExerciseIds, type Routine, type RoutineSession, type WorkoutFinishOptions } from '../routines';
import { type ProfileAction } from '../training-profile';
import { workoutWeek, type WeeklyWorkouts } from '../weekly-workouts';
import { emptyWorkoutDraft, lastTimedSet, type WorkoutDraft, type WorkoutSet } from '../workout';
import { readWorkoutNotificationTimer, subscribeToNotificationUpdates, type RestTimer } from '../workout-notifications';
import {
  saveWeeklyRoutine, deleteRoutine, discardRoutine, saveNamedMachine, saveRoutine, startRoutine, startUnplannedWorkout, swapActiveRoutineExercise, updateActiveRoutine, finishRankedWorkout, logTimedSet, loadTrainingProfile, loadProfile, changeProfile, loadHomeTrainingHistory, loadWeeklyProgress, loadTrainingPlan, loadWorkoutContext, removeDraftSet, removeDraftSlot, restoreDraftSet, saveMuscleGoal, loadWeeklyWorkouts, saveWeeklyWorkoutGoal,
} from '../workout-storage';


export type NavigationTab = 'home' | 'history' | 'profile';

type Destination =
  | { tab: 'home' }
  | { tab: 'profile' }
  | { tab: 'workout' }
  | { tab: 'settings' }
  | { tab: 'muscle-goals' }
  | { tab: 'muscle-split' }
  | { tab: 'graphs' }
  | { tab: 'records'; exerciseId?: string }
  | { tab: 'activity' }
  | { tab: 'graph-bodyweight' }
  | { tab: 'graph-check-in' }
  | { tab: 'graph-exercises'; selected?: string }
  | { tab: 'history'; day?: string; workoutId?: string }
  | { tab: 'progress'; exerciseId: string; target?: LiftChartTarget };

type WorkoutRoute = Destination & { key: number };

function workoutHaptic(profile: Awaited<ReturnType<typeof loadProfile>> | undefined, celebrate = false) {
  if (!profile || profile.haptics === false) return;
  const vibration = Platform.OS === 'android'
    ? performAndroidHapticsAsync(celebrate ? AndroidHaptics.Confirm : AndroidHaptics.Segment_Tick)
    : Platform.OS === 'ios' ? impactAsync(celebrate ? ImpactFeedbackStyle.Light : ImpactFeedbackStyle.Soft) : undefined;
  void vibration?.catch(() => {});
}

export function useGymTrackerViewModel(restTimerPreferences: RestTimerPreferences) {
  const [routes, setRoutes] = useState<WorkoutRoute[]>([{ tab: 'home', key: 0 }]);
  const nextRouteKey = useRef(1);
  const activeRoute = routes[routes.length - 1];
  const { tab } = activeRoute;
  const backTab = routes.at(-2)?.tab;
  const [draftState, setDraftState] = useState<WorkoutDraft>(emptyWorkoutDraft);
  const [setFeedback, setSetFeedback] = useState<{ session: number; warmup: boolean; exerciseDone: boolean }>();
  const [restTimer, setRestTimer] = useState<RestTimer | undefined>(readWorkoutNotificationTimer);
  const [removedSet, setRemovedSet] = useState<{ session: number; exerciseId: string; index: number; set: WorkoutSet }>();
  const draft = draftState.exercises;
  const [lastWorkoutId, setLastWorkoutId] = useState<string>();
  const [historyRevision, setHistoryRevision] = useState(0);
  const [catalog, setCatalog] = useState<Exercise[]>(exercises);
  const [trainingPlan, setTrainingPlan] = useState<PlanContext>();
  const [trainingPlanFailed, setTrainingPlanFailed] = useState(false);
  const [trainingPlanAttempt, setTrainingPlanAttempt] = useState(0);
  const [weeklyRoutine, setWeeklyRoutine] = useState<WeeklyRoutine>(() => weekSchedule(null, []));
  const [planningWeek, setPlanningWeek] = useState(false);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [workoutResume, setWorkoutResume] = useState<WorkoutResume | null>(null);
  const [activeRoutine, setActiveRoutine] = useState<RoutineSession | null>(null);
  const [routinePicker, setRoutinePicker] = useState(false);
  const [recap, setRecap] = useState<{ progress: WeeklyProgress; training: HomeTrainingHistory } | null>(null);
  const [trainingProfile, setTrainingProfile] = useState<Awaited<ReturnType<typeof loadTrainingProfile>> | null>();
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof loadProfile>>>();
  const [profileFailed, setProfileFailed] = useState(false);
  const [sessionResult, setSessionResult] = useState<Recap | null>(null);
  const [progressFailed, setProgressFailed] = useState(false);
  const [recapAttempt, setRecapAttempt] = useState(0);
  const [currentDay, setCurrentDay] = useState(() => trainingDay(new Date()));
  const currentWeek = workoutWeek(dateForDay(currentDay));
  const [weeklyWorkouts, setWeeklyWorkouts] = useState<WeeklyWorkouts>();
  const [weeklyWorkoutsFailed, setWeeklyWorkoutsFailed] = useState(false);
  const [weeklyAttempt, setWeeklyAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const totalSets = draft.reduce((count, exercise) => count + exercise.sets.length, 0);
  const lastTimed = lastTimedSet(draft);
  const restDeadline = restTimer && restTimer.session === activeRoutine?.startedAt
    && restTimer.setAt === lastTimed?.set.loggedAtMs ? restTimer.deadline : null;

  function adjustRestTimer(seconds: number) {
    setRestTimer((timer) => {
      const now = Date.now();
      return timer && timer.deadline > now
        ? { ...timer, deadline: Math.min(now + maxRestTimerSeconds * 1000, Math.max(now, timer.deadline + seconds * 1000)) }
        : timer;
    });
  }

  function skipRestTimer() {
    setRestTimer(undefined);
  }

  function applySetRemoval(next: WorkoutDraft) {
    if (restTimer && restTimer.setAt !== lastTimedSet(next.exercises)?.set.loggedAtMs) skipRestTimer();
    setDraftState(next);
  }

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    function refreshDay() {
      clearTimeout(timeout);
      const now = new Date();
      setCurrentDay(trainingDay(now));
      const tomorrow = new Date(now);
      tomorrow.setHours(24, 0, 0, 0);
      timeout = setTimeout(refreshDay, tomorrow.getTime() - now.getTime());
    }
    refreshDay();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshDay();
    });
    return () => {
      clearTimeout(timeout);
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    setWeeklyWorkoutsFailed(false);
    void loadWeeklyWorkouts().then((value) => {
      if (active) setWeeklyWorkouts(value);
    }).catch(() => {
      if (active) setWeeklyWorkoutsFailed(true);
    });
    return () => { active = false; };
  }, [loaded, currentWeek, historyRevision, weeklyAttempt]);

  useEffect(() => {
    if (!loaded || tab !== 'home') return;
    let active = true;
    setProgressFailed(false);
    void Promise.all([loadWeeklyProgress(), loadHomeTrainingHistory()]).then(([progress, training]) => {
      if (active) setRecap({ progress, training });
    }).catch(() => {
      if (active) setProgressFailed(true);
    });
    return () => { active = false; };
  }, [loaded, tab, lastWorkoutId, recapAttempt, historyRevision, currentWeek]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    void loadTrainingProfile().then((value) => {
      if (active) setTrainingProfile(value);
    }).catch(() => {
      if (active) setTrainingProfile(null);
    });
    return () => { active = false; };
  }, [loaded, recapAttempt, historyRevision]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    setTrainingPlanFailed(false);
    void loadTrainingPlan().then((value) => {
      if (active) setTrainingPlan(value);
    }).catch(() => {
      if (active) setTrainingPlanFailed(true);
    });
    return () => { active = false; };
  }, [loaded, lastWorkoutId, historyRevision, trainingPlanAttempt, currentDay]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    setProfileFailed(false);
    void loadProfile().then((value) => { if (active) setProfile(value); }).catch(() => {
      if (active) setProfileFailed(true);
    });
    return () => { active = false; };
  }, [loaded, recapAttempt]);

  async function saveProfile(action: ProfileAction) {
    const next = await changeProfile(action);
    setProfile(next);
  }

  function applyWorkoutContext(log: Awaited<ReturnType<typeof loadWorkoutContext>>) {
    setDraftState(log.draftState);
    setRoutines(log.routines);
    setWeeklyRoutine(log.weeklyRoutine);
    setActiveRoutine(log.activeRoutine);
    setWorkoutResume(log.workoutResume);
    setCatalog(log.catalog);
    setLoaded(true);
  }

  useEffect(() => {
    let active = true;
    const subscription = subscribeToNotificationUpdates((log, timer, logged) => {
      if (!logged) {
        setWorkoutResume(log.workoutResume);
        return;
      }
      setRestTimer(timer);
      setRemovedSet(undefined);
      applyWorkoutContext(log);
    });
    void loadWorkoutContext().then((log) => {
      if (!active) return;
      applyWorkoutContext(log);
    }).catch(() => {
      if (active) setError('Couldn’t open your workout log. Try again.');
    });
    return () => { active = false; subscription(); };
  }, []);

  async function run(action: () => Promise<void>, failureMessage: string) {
    if (pending.current) return false;

    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
      return true;
    } catch {
      setError(failureMessage);
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function selectTab(next: NavigationTab) {
    setError('');
    if (tab === next && routes.length === 1) return;
    if ((tab === 'workout' || tab === 'muscle-split') && next === 'home') { goBack(); return; }
    setRoutes([{ tab: next, key: nextRouteKey.current++ }]);
  }

  function followLink(destination: Destination) {
    setError('');
    const route = { ...destination, key: nextRouteKey.current++ };
    setRoutes((current) => [...current, route]);
  }

  const goBack = useCallback(() => {
    setError('');
    setRoutes((current) => current.length > 1 ? current.slice(0, -1) : current);
  }, []);

  function startEmptyWorkout() {
    setRoutinePicker(false);
    return run(async () => {
      const { active, draft } = await startUnplannedWorkout();
      setActiveRoutine(active);
      setDraftState(draft);
      followLink({ tab: 'workout' });
    }, 'Couldn’t open the workout. Try again.');
  }

  function openSettings() {
    followLink({ tab: 'settings' });
  }

  function openWorkout() {
    if (pending.current) return;
    if (activeRoutine) followLink({ tab: 'workout' });
    else if (draft.length) void startEmptyWorkout();
    else setRoutinePicker(true);
  }

  function beginRoutine(routine: Routine, lightDay = false) {
    return run(async () => {
      setActiveRoutine(await startRoutine(routine, lightDay));
      setRoutinePicker(false);
      followLink({ tab: 'workout' });
    }, 'Couldn’t start that routine. Try again.');
  }

  function saveWeek(week: WeeklyRoutine) {
    return run(async () => {
      setWeeklyRoutine(await saveWeeklyRoutine(week));
      setPlanningWeek(false);
    }, 'Couldn’t save the weekly routine.');
  }

  function saveRoutineTemplate(routine: Routine) {
    return run(async () => { setRoutines(await saveRoutine(routine)); }, 'Couldn’t save the routine. Check its name and exercises.');
  }

  function deleteRoutineTemplate(id: string) {
    return run(async () => {
      const remaining = await deleteRoutine(id);
      setRoutines(remaining);
      setWeeklyRoutine(week => weekSchedule(week, remaining));
    }, 'Couldn’t delete the routine. Try again.');
  }

  function addRoutineLift(exerciseId: string) {
    if (!activeRoutine || plannedExerciseIds(activeRoutine).has(exerciseId)) return Promise.resolve(false);
    const routine = activeRoutine.routine;
    return run(async () => {
      setActiveRoutine(await updateActiveRoutine({ ...routine, lifts: [...routine.lifts, { exerciseId, setCount: 1 }] }));
    }, 'Couldn’t add the exercise. Try again.');
  }

  function swapRoutineLift(from: string, to: string) {
    return run(async () => {
      setActiveRoutine(await swapActiveRoutineExercise(from, to));
      setRemovedSet(undefined);
    }, 'Couldn’t swap that exercise. Try again.');
  }

  async function addNamedMachine(exerciseId: string, designation: string) {
    const machine = await saveNamedMachine(exerciseId, designation);
    setCatalog((current) => current.some(({ id }) => id === machine.id) ? current : [...current, machine]);
    return machine;
  }

  function chooseProgressMachine(exerciseId: string) {
    if (activeRoute.tab !== 'progress' || activeRoute.exerciseId === exerciseId) return;
    setRoutes((current) => current.at(-1)?.key === activeRoute.key
      ? [...current.slice(0, -1), { ...activeRoute, exerciseId, target: undefined }] : current);
  }

  function addRoutineSlot(exerciseId: string) {
    if (!activeRoutine) return;
    const routine = activeRoutine.routine;
    const lift = routine.lifts.find((item) => item.exerciseId === exerciseId);
    if (!lift || (!activeRoutine.unplanned && lift.setCount >= 30)) return;
    const lifts = routine.lifts.map((item) => item === lift ? { ...item, setCount: item.setCount + 1 } : item);
    void run(async () => {
      setActiveRoutine(await updateActiveRoutine({ ...routine, lifts }));
    }, 'Couldn’t add the set. Try again.');
  }

  function logRoutineSlot(exerciseId: string, slot: number, set: WorkoutSet) {
    if (!activeRoutine) return Promise.resolve(false);
    return run(async () => {
      const next = await logTimedSet(exerciseId, { ...set, routineSlot: slot });
      const lift = activeRoutine.routine.lifts.find((item) => item.exerciseId === exerciseId);
      const exerciseDone = !set.isWarmup && !!lift
        && completedRoutineSlots(activeRoutine, exerciseId, next.exercises).size === lift.setCount;
      setDraftState(next);
      setRemovedSet(undefined);
      setSetFeedback({ session: activeRoutine.startedAt, warmup: !!set.isWarmup, exerciseDone });
      const setAt = next.exercises.find((exercise) => exercise.exerciseId === exerciseId)?.sets.at(-1)?.loggedAtMs;
      const restTimerSeconds = restTimerForExercise(restTimerPreferences, exerciseId);
      setRestTimer(restTimerSeconds && setAt !== undefined
        ? { session: activeRoutine.startedAt, setAt, deadline: setAt + restTimerSeconds * 1000 }
        : undefined);
      workoutHaptic(profile, exerciseDone);
    }, 'Couldn’t log that set. Try again.');
  }

  function discardWorkout() {
    return run(async () => {
      await discardRoutine();
      setActiveRoutine(null);
      setDraftState(emptyWorkoutDraft());
      selectTab('home');
    }, 'Couldn’t discard the workout. Try again.');
  }

  async function changeGoal(muscle: Muscle, target: number) {
    await saveMuscleGoal(muscle, target);
    setTrainingPlan(await loadTrainingPlan());
  }

  function openHistory(day: string, workoutId?: string) {
    followLink({ tab: 'history', day, workoutId });
  }

  function openProgress(exerciseId: string, target?: LiftChartTarget) {
    followLink({ tab: 'progress', exerciseId, target });
  }

  function chooseProgressExercise(exerciseId: string) {
    if (activeRoute.tab !== 'graph-exercises') return;
    const previous = routes.at(-2);
    if (previous?.tab !== 'progress') {
      openProgress(exerciseId);
      return;
    }
    setRoutes((current) => {
      if (current.at(-1)?.key !== activeRoute.key) return current;
      const chart = previous.exerciseId === exerciseId ? previous : { ...previous, exerciseId, target: undefined };
      return [...current.slice(0, -2), chart];
    });
  }

  function retryWorkoutLog() {
    void run(async () => {
      applyWorkoutContext(await loadWorkoutContext());
    }, 'Couldn’t open your workout log. Try again.');
  }

  function removeSet(id: string, index: number) {
    const set = draft.find(({ exerciseId }) => exerciseId === id)?.sets[index];
    if (!set || !activeRoutine) return;
    void run(async () => {
      applySetRemoval(await removeDraftSet(id, index));
      setRemovedSet({ session: activeRoutine.startedAt, exerciseId: id, index, set });
    }, 'Couldn’t remove that set. Try again.');
  }

  function undoRemoveSet() {
    if (!removedSet || removedSet.session !== activeRoutine?.startedAt) return;
    const { exerciseId, index, set } = removedSet;
    void run(async () => {
      setDraftState(await restoreDraftSet(exerciseId, index, set));
      setRemovedSet(undefined);
    }, 'Couldn’t restore that set. Try again.');
  }

  function removeRoutineSlot(exerciseId: string, slot: number, beforeApply: () => void) {
    return run(async () => {
      const next = await removeDraftSlot(exerciseId, slot);
      beforeApply();
      setActiveRoutine(next.active);
      applySetRemoval(next.draft);
      setRemovedSet(undefined);
    }, 'Couldn’t delete that set. Try again.');
  }

  function finishWorkout(options: WorkoutFinishOptions) {
    if (!totalSets) return;
    return run(async () => {
      const result = await finishRankedWorkout(options);
      if (options.updateRoutine && activeRoutine && !activeRoutine.unplanned && !activeRoutine.hasDeletedSet && !activeRoutine.lightDay) {
        setRoutines((saved) => saved.map((routine) => routine.id === activeRoutine.routine.id ? activeRoutine.routine : routine));
      }
      setActiveRoutine(null);
      setLastWorkoutId(result.workout.id);
      setDraftState(emptyWorkoutDraft());
      setHistoryRevision((revision) => revision + 1);
      selectTab('home');
      setSessionResult(result);
      if (result.grade === 'S' || result.grade === 'SS' || result.badgeChanges.length) workoutHaptic(profile, true);
    }, 'Couldn’t finish this workout. Your draft is still available.');
  }

  function closeSessionResult(viewHistory: boolean) {
    if (!sessionResult) return;
    if (viewHistory) openHistory(trainingDay(new Date(sessionResult.workout.completedAt)), sessionResult.workout.id);
    setSessionResult(null);
  }

  function retryWeeklyWorkouts() {
    setWeeklyAttempt((attempt) => attempt + 1);
  }

  async function changeWeeklyWorkoutGoal(goal: number) {
    await saveWeeklyWorkoutGoal(goal);
    setWeeklyWorkouts((current) => current && { ...current, nextGoal: goal });
    retryWeeklyWorkouts();
  }

  return {
    tab, draft, draftState, lastTimed, catalog, restDeadline, adjustRestTimer, skipRestTimer,
    routes, activeRoute, backTab, goBack, historyRevision, chooseProgressExercise,
    chooseProgressMachine,
    onHistoryChanged: () => {
      setHistoryRevision((revision) => revision + 1);
      setRecap(null);
    }, totalSets, recap,
    draftSummary: activeRoutine ? { name: activeRoutine.routine.name, setCount: totalSets }
      : draft.length ? { name: exerciseName(draft[draft.length - 1].exerciseId, catalog), setCount: totalSets } : null,
    weeklyRoutine, planningWeek, saveWeek, closeWeek: () => setPlanningWeek(false),
    planWeek: () => setPlanningWeek(true),
    scheduledRoutine: routines.find(routine => routine.id === weeklyRoutine[weekdayIndex(dateForDay(currentDay))]),
    routines, activeRoutine, workoutResume, routinePicker, beginRoutine, saveRoutineTemplate, addRoutineLift, swapRoutineLift, addNamedMachine, addRoutineSlot, removeRoutineSlot, logRoutineSlot, discardWorkout,
    setFeedback: activeRoutine && setFeedback?.session === activeRoutine.startedAt ? setFeedback : undefined,
    canUndoRemove: !!activeRoutine && removedSet?.session === activeRoutine.startedAt, undoRemoveSet,
    deleteRoutineTemplate, closeRoutinePicker: () => setRoutinePicker(false),
    confirmRoutineGenerated: () => workoutHaptic(profile, true),
    startEmptyWorkout,
    loaded, busy, error, progressFailed, trainingPlan, trainingPlanFailed, changeGoal,
    routineGoals: !trainingPlanFailed && trainingPlan?.day === currentDay ? trainingPlan : undefined,
    retryTrainingPlan: () => setTrainingPlanAttempt((attempt) => attempt + 1),
    profile, profileFailed, trainingProfile, saveProfile, sessionResult, closeSessionResult,
    currentDay, currentWeek, weeklyWorkouts, weeklyWorkoutsFailed, retryWeeklyWorkouts, changeWeeklyWorkoutGoal,
    openMuscleSplit: () => followLink({ tab: 'muscle-split' }),
    openMuscleGoals: () => followLink({ tab: 'muscle-goals' }),
    showReplay: (detail: HistoryWorkout) => setSessionResult(replayWorkout(detail)),
    openRecords: (exerciseId?: string) => followLink({ tab: 'records', exerciseId }),
    openActivity: () => followLink({ tab: 'activity' }),
    openGraphs: () => followLink({ tab: 'graphs' }),
    openCheckInGraph: () => followLink({ tab: 'graph-check-in' }),
    openBodyweightGraph: () => followLink({ tab: 'graph-bodyweight' }),
    openGraphExercises: (selected?: string) => followLink({ tab: 'graph-exercises', selected }),
    selectTab, openSettings, openWorkout, openHistory, openProgress, removeSet, finishWorkout,
    retryWorkoutLog,
    retryProgress: () => setRecapAttempt((attempt) => attempt + 1),
  };
}
