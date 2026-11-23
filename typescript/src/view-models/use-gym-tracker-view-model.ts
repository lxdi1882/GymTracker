import { useCallback, useEffect, useRef, useState } from 'react';

import { exerciseName, exercises, type Exercise } from '../exercises';
import { trainingDay, type HomeTrainingHistory } from '../history';
import { baselineTarget, estimateStrength, setComparison, type ExerciseBaseline, type LiftChartTarget, type WeeklyProgress } from '../progression';
import { defaultFocus, nextWorkoutLift, workoutShortcuts, type Muscle, type PlanContext, type TrainingFocus } from '../training-plan';
import { emptyWorkoutDraft, lastTimedSet, parseSetInput, type WorkoutDraft, type WorkoutSet } from '../workout';
import {
  finishRankedWorkout, logTimedSet, loadCareerRank, loadExerciseBaseline, loadHomeTrainingHistory, loadWeeklyProgress, loadTrainingPlan, loadWorkoutContext, removeDraftSet, saveMuscleGoal, saveTrainingFocus,
} from '../workout-storage';

import type { CareerRank, FinishedRankedWorkout } from '../ranking';

export type WorkoutTab = 'home' | 'workout' | 'history' | 'progress';

type Destination =
  | { tab: 'home' }
  | { tab: 'workout' }
  | { tab: 'history'; day?: string; workoutId?: string }
  | { tab: 'progress'; exerciseId: string; target?: LiftChartTarget };

type WorkoutRoute = Destination & { key: number };

export function useGymTrackerViewModel() {
  const [routes, setRoutes] = useState<WorkoutRoute[]>([{ tab: 'home', key: 0 }]);
  const nextRouteKey = useRef(1);
  const activeRoute = routes[routes.length - 1];
  const { tab } = activeRoute;
  const backTab = routes.at(-2)?.tab;
  const [draftState, setDraftState] = useState<WorkoutDraft>(emptyWorkoutDraft);
  const draft = draftState.exercises;
  const [lastWorkoutId, setLastWorkoutId] = useState<string>();
  const [historyRevision, setHistoryRevision] = useState(0);
  const [progressExercise, setProgressExercise] = useState<string>();
  const [catalog, setCatalog] = useState<Exercise[]>(exercises);
  const [selected, setSelected] = useState(exercises[0].id);
  const [entries, setEntries] = useState<Record<string, { weight: string; reps: string }>>({});
  const [trainingPlan, setTrainingPlan] = useState<PlanContext>();
  const [focusChoice, setFocusChoice] = useState<TrainingFocus>();
  const [planPicker, setPlanPicker] = useState<'start' | 'change' | null>(null);
  const [warmUp, setWarmUp] = useState(false);
  const [feedback, setFeedback] = useState<ReturnType<typeof setComparison> | null>(null);
  const [baseline, setBaseline] = useState<{ exerciseId: string; workoutId: string | undefined; data: ExerciseBaseline | null } | null>(null);
  const [recap, setRecap] = useState<{ progress: WeeklyProgress; training: HomeTrainingHistory } | null>(null);
  const [career, setCareer] = useState<CareerRank | null | undefined>();
  const [sessionResult, setSessionResult] = useState<FinishedRankedWorkout | null>(null);
  const [progressFailed, setProgressFailed] = useState(false);
  const [recapAttempt, setRecapAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const [latestSet, setLatestSet] = useState<{ exerciseId: string; index: number } | null>(null);
  const totalSets = draft.reduce((count, exercise) => count + exercise.sets.length, 0);

  const trendExerciseId = progressExercise
    ?? recap?.progress.improvements[0]?.exerciseId
    ?? recap?.progress.records[0]?.exerciseId
    ?? recap?.training.latest?.exerciseId
    ?? selected;
  const resumeExercise = draft.find(({ exerciseId }) => exerciseId === selected) ?? draft.at(-1);
  const lastLogged = latestSet && draft.find(({ exerciseId }) => exerciseId === latestSet.exerciseId)?.sets[latestSet.index];
  const matchingBaseline = baseline?.exerciseId === selected && baseline.workoutId === lastWorkoutId ? baseline : null;
  const focus = focusChoice ?? trainingPlan?.focus ?? defaultFocus;
  const shortcuts = workoutShortcuts(catalog, focus, trainingPlan);
  const previousOrder = focus.split ? trainingPlan?.bySplit[focus.split]?.filter((id) => shortcuts.includes(id)) : undefined;
  const nextLift = nextWorkoutLift(previousOrder?.length ? previousOrder : shortcuts, selected, draft);
  const entryKey = `${selected}:${warmUp}`;
  const activeSets = draft.find(({ exerciseId }) => exerciseId === selected)?.sets;
  const draftDefault = activeSets?.findLast((set) => !!set.isWarmup === warmUp);
  const defaults = draftDefault ?? (!warmUp ? matchingBaseline?.data?.sets.at(-1) : undefined);
  const fields = entries[entryKey] ?? { weight: defaults ? String(defaults.weightKg) : '', reps: defaults ? String(defaults.reps) : '' };
  const { weight, reps } = fields;
  function changeFields(patch: Partial<typeof fields>) {
    setEntries((current) => ({ ...current, [entryKey]: { ...(current[entryKey] ?? fields), ...patch } }));
  }
  const lastSet = matchingBaseline?.data
    ? baselineTarget(matchingBaseline.data, weight.trim() ? Number(weight.trim().replace(',', '.')) : null)
    : null;

  useEffect(() => {
    if (!loaded || tab !== 'workout' || !selected) return;
    let active = true;
    void loadExerciseBaseline(selected).then((data) => {
      if (active) setBaseline({ exerciseId: selected, workoutId: lastWorkoutId, data });
    }).catch(() => {
      if (active) setBaseline(null);
    });
    return () => { active = false; };
  }, [loaded, tab, selected, lastWorkoutId, historyRevision]);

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
  }, [loaded, tab, lastWorkoutId, recapAttempt, historyRevision]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    void loadCareerRank().then((value) => {
      if (active) setCareer(value);
    }).catch(() => {
      if (active) setCareer(null);
    });
    return () => { active = false; };
  }, [loaded, recapAttempt, historyRevision]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    void loadTrainingPlan().then((value) => { if (active) setTrainingPlan(value); }).catch(() => {});
    return () => { active = false; };
  }, [loaded, lastWorkoutId, historyRevision]);

  function applyWorkoutContext(log: Awaited<ReturnType<typeof loadWorkoutContext>>) {
    setDraftState(log.draftState);
    setCatalog(log.catalog);
    setSelected((current) => log.catalog.some((exercise) => exercise.id === current)
      ? current
      : log.catalog[0]?.id ?? '');
    setLoaded(true);
  }

  useEffect(() => {
    let active = true;
    void loadWorkoutContext().then((log) => {
      if (!active) return;
      applyWorkoutContext(log);
    }).catch(() => {
      if (active) setError('Couldn’t open your workout log. Try again.');
    });
    return () => { active = false; };
  }, []);

  async function run(action: () => Promise<void>, failureMessage: string) {
    if (pending.current) return;

    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch {
      setError(failureMessage);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function selectTab(next: WorkoutTab) {
    setError('');
    if (tab === next && routes.length === 1) return;
    setLatestSet(null);
    const destination: Destination = next === 'progress' ? { tab: next, exerciseId: trendExerciseId } : { tab: next };
    setRoutes([{ ...destination, key: nextRouteKey.current++ }]);
  }

  function followLink(destination: Destination) {
    setError('');
    setLatestSet(null);
    const route = { ...destination, key: nextRouteKey.current++ };
    setRoutes((current) => [...current, route]);
  }

  const goBack = useCallback(() => {
    setError('');
    setLatestSet(null);
    setRoutes((current) => current.length > 1 ? current.slice(0, -1) : current);
  }, []);

  function openWorkout() {
    if (!draft.length) {
      setPlanPicker('start');
      return;
    }
    if (resumeExercise && resumeExercise.exerciseId !== selected) selectExercise(resumeExercise.exerciseId);
    selectTab('workout');
  }

  function chooseFocus(next: TrainingFocus) {
    const start = planPicker === 'start';
    setPlanPicker(null);
    void run(async () => {
      await saveTrainingFocus(next);
      setFocusChoice(next);
      if (start) {
        const [first] = workoutShortcuts(catalog, next, trainingPlan);
        if (first) selectExercise(first);
        selectTab('workout');
      }
    }, 'Couldn’t save your workout split. Try again.');
  }

  async function changeGoal(muscle: Muscle, target: number) {
    await saveMuscleGoal(muscle, target);
    setTrainingPlan(await loadTrainingPlan());
  }

  function openHistory(day: string, workoutId?: string) {
    followLink({ tab: 'history', day, workoutId });
  }

  function openProgress(exerciseId: string, target?: LiftChartTarget) {
    setProgressExercise(exerciseId);
    followLink({ tab: 'progress', exerciseId, target });
  }

  function chooseProgressExercise(routeKey: number, exerciseId: string) {
    setProgressExercise(exerciseId);
    setRoutes((current) => current.map((route) => (
      route.key === routeKey && route.tab === 'progress' && route.exerciseId !== exerciseId
        ? { ...route, exerciseId, target: undefined }
        : route
    )));
  }

  function selectExercise(id: string) {
    setSelected(id);
    setWarmUp(false);
    setLatestSet(null);
    setFeedback(null);
  }

  function retryWorkoutLog() {
    void run(async () => {
      applyWorkoutContext(await loadWorkoutContext());
    }, 'Couldn’t open your workout log. Try again.');
  }

  function addSet() {
    if (!loaded || !selected || pending.current) return;
    let set: WorkoutSet;
    try {
      set = parseSetInput(weight, reps, warmUp);
    } catch {
      setError('Enter at least 1 rep and a weight of 0 kg or more.');
      return;
    }

    void run(async () => {
      const nextDraft = await logTimedSet(selected, set);
      setDraftState(nextDraft);
      setWarmUp(false);
      if (warmUp || matchingBaseline) {
        setFeedback(setComparison(set, matchingBaseline?.data ?? null));
      } else {
        try {
          const data = await loadExerciseBaseline(selected);
          setBaseline({ exerciseId: selected, workoutId: lastWorkoutId, data });
          setFeedback(setComparison(set, data));
        } catch {
          setFeedback({ headline: 'Set logged', detail: 'Last session is unavailable.' });
        }
      }
      setLatestSet({
        exerciseId: selected,
        index: (nextDraft.exercises.find((exercise) => exercise.exerciseId === selected)?.sets.length ?? 1) - 1,
      });
    }, 'Couldn’t save that set. Try again.');
  }

  function removeSet(id: string, index: number) {
    void run(async () => {
      const nextDraft = await removeDraftSet(id, index);
      setLatestSet(null);
      setFeedback(null);
      setDraftState(nextDraft);
    }, 'Couldn’t remove that set. Try again.');
  }

  function finishWorkout() {
    if (!totalSets) return;
    void run(async () => {
      const result = await finishRankedWorkout();
      setLastWorkoutId(result.workout.id);
      setDraftState(emptyWorkoutDraft());
      setEntries({});
      setFocusChoice(defaultFocus);
      setWarmUp(false);
      setLatestSet(null);
      setFeedback(null);
      setCareer({ pp: result.careerPpBefore + result.ppGain, training: result.training });
      setSessionResult(result);
    }, 'Couldn’t finish this workout. Your draft is still available.');
  }

  function closeSessionResult(viewHistory: boolean) {
    if (!sessionResult) return;
    if (viewHistory) openHistory(trainingDay(new Date(sessionResult.workout.completedAt)), sessionResult.workout.id);
    else selectTab('home');
    setSessionResult(null);
  }

  return {
    tab, draft, draftState, lastTimed: lastTimedSet(draft), catalog, selected, selectedName: exerciseName(selected, catalog),
    routes, activeRoute, backTab, goBack, historyRevision, chooseProgressExercise,
    onHistoryChanged: () => {
      setHistoryRevision((revision) => revision + 1);
      setBaseline(null);
      setRecap(null);
      setFeedback(null);
    }, totalSets, recap,
    draftSummary: resumeExercise ? { name: exerciseName(resumeExercise.exerciseId, catalog), setCount: totalSets } : null,
    loaded, busy, error, reps, weight, warmUp, lastSet, latestSet, feedback, progressFailed,
    trainingPlan, focus, nextLift, shortcuts, planPicker, chooseFocus, changeGoal,
    openSplitPicker: () => setPlanPicker('change'),
    closeSplitPicker: () => setPlanPicker(null),
    undoSet: () => { if (latestSet) removeSet(latestSet.exerciseId, latestSet.index); },
    career, sessionResult, closeSessionResult,
    nextSetNumber: (activeSets?.length ?? 0) + 1,
    lastSetThisWorkout: activeSets?.at(-1),
    latestScore: lastLogged ? estimateStrength(lastLogged) : null,
    selectTab, openWorkout, openHistory, openProgress, selectExercise, addSet, removeSet, finishWorkout,
    setReps: (reps: string) => changeFields({ reps }),
    setWeight: (weight: string) => changeFields({ weight }),
    stepReps: (direction: number) => changeFields({ reps: String(Math.max(1, (Number(reps) || 0) + direction)) }),
    stepWeight: (direction: number) => changeFields({
      weight: String(Math.max(0, Math.round(((Number(weight.replace(',', '.')) || 0) + direction * 2.5) * 100) / 100)),
    }),
    retryWorkoutLog,
    toggleWarmUp: () => setWarmUp((value) => !value),
    retryProgress: () => setRecapAttempt((attempt) => attempt + 1),
  };
}
