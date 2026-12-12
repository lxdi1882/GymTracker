import { requireOptionalNativeModule } from 'expo';
import { AppRegistry, PermissionsAndroid, Platform } from 'react-native';

import { restTimerForExercise, type AppPreferences } from './app-preferences';
import { exerciseLoad, exerciseName, type Exercise } from './exercises';
import { loadAppPreferences, loadWorkoutContext, logTimedSet } from './workout-storage';
import { convertSetInput, inputKey, missingSetField, nextWorkoutSetSlot, parseWorkoutSetInput, startingInput } from './workout-set-input';
import { lastTimedSet, sameWorkoutSets, type WorkoutExercise, type WorkoutLogGuard, type WorkoutSet } from './workout';
import type { RoutineSession } from './routines';
import type { PendingSetInput } from './workout-resume';

const native = Platform.OS === 'android' ? requireOptionalNativeModule<{
  read: () => string | null;
  publish: (state: string | null) => void;
}>('GymWorkoutNotification') : null;
export const supportsWorkoutNotifications = native !== null;

type WorkoutContext = Awaited<ReturnType<typeof loadWorkoutContext>>;
export type RestTimer = { session: number; setAt: number; deadline: number };
type LogRequest = { exerciseId: string; slot: number; set: WorkoutSet; guard: WorkoutLogGuard };
type NotificationState = {
  session: number;
  lastSetAt: number | null;
  deadline: number | null;
  title: string;
  detail: string;
  openUrl: string;
  actionLabel?: string;
  request?: LogRequest;
  show: boolean;
  sound: boolean;
};
type WorkoutNotificationTarget = { session: number; exerciseId?: string; slot?: number; review?: boolean };
const workoutUrl = 'gymtracker://workout/';
const listeners = new Set<(context: WorkoutContext, timer?: RestTimer) => void>();

function sameLogRequest(expected: LogRequest, pressed: LogRequest) {
  return expected.exerciseId === pressed.exerciseId && expected.slot === pressed.slot
    && expected.guard.session === pressed.guard.session && expected.guard.lastSetAt === pressed.guard.lastSetAt
    && expected.guard.setCount === pressed.guard.setCount && sameWorkoutSets([expected.set], [pressed.set]);
}

export async function requestWorkoutNotificationPermission() {
  if (!native) return false;
  if (Number(Platform.Version) < 33) return true;
  return await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
    === PermissionsAndroid.RESULTS.GRANTED;
}

export function parseWorkoutNotificationTarget(url: string | null | undefined): WorkoutNotificationTarget | undefined {
  if (!url?.startsWith(workoutUrl)) return;
  const [sessionText, action, id, index] = url.slice(workoutUrl.length).split('/');
  const session = Number(sessionText);
  if (!Number.isSafeInteger(session) || session <= 0) return;
  if (action === 'review') return { session, review: true };
  const slot = Number(index);
  if (action === 'edit' && id && Number.isSafeInteger(slot) && slot >= 0) {
    try { return { session, exerciseId: decodeURIComponent(id), slot }; } catch { return; }
  }
  return { session };
}

export function readWorkoutNotificationTimer(): RestTimer | undefined {
  const raw = native?.read();
  if (!raw) return;
  const { session, lastSetAt, deadline }: NotificationState = JSON.parse(raw);
  if (lastSetAt !== null && deadline !== null) return { session, setAt: lastSetAt, deadline };
}

export function subscribeToNotificationLogs(listener: (context: WorkoutContext, timer?: RestTimer) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function workoutNotificationSet(active: RoutineSession, draft: WorkoutExercise[],
  values: Record<string, PendingSetInput> | undefined, preferences: AppPreferences) {
  const latest = lastTimedSet(draft);
  const slot = nextWorkoutSetSlot(active, draft, preferences.pinLevelExerciseIds ?? [], latest?.exerciseId);
  if (!slot) return;

  const pending = values?.[inputKey(slot)];
  const bodyweight = draft.flatMap(({ sets }) => sets).findLast((set) => set.bodyweightKg !== undefined)?.bodyweightKg
    ?? active.bodyweightKg;
  const input = pending ? convertSetInput(pending, preferences.weightUnit, slot.pinMode)
    : startingInput(slot, preferences.weightUnit, bodyweight);
  // Match the workout row's visible “Try 8 reps” suggestion unless the user cleared the field.
  const shown = !input.reps && !input.edited?.reps && slot.prescription?.minReps === undefined
    ? { ...input, reps: '8' } : input;
  try {
    const set = parseWorkoutSetInput(slot, shown);
    return { slot, shown, set, field: undefined };
  } catch {
    return { slot, shown, set: undefined, field: missingSetField(slot, shown) };
  }
}

function buildState(active: RoutineSession | null, draft: WorkoutExercise[], catalog: Exercise[],
  values: Record<string, PendingSetInput> | undefined, preferences: AppPreferences, timer?: RestTimer): NotificationState | null {
  if (!active || (!preferences.workoutNotification && !preferences.restTimerSound)) return null;
  const latest = lastTimedSet(draft);
  const session = active.startedAt;
  const lastSetAt = latest?.set.loggedAtMs ?? null;
  const deadline = timer?.session === session && timer.setAt === lastSetAt ? timer.deadline : null;
  const base: NotificationState = {
    session, lastSetAt, deadline, show: preferences.workoutNotification === true, sound: preferences.restTimerSound === true,
    title: active.routine.name, detail: 'Add an exercise to get started', openUrl: workoutUrl + session,
  };
  const next = workoutNotificationSet(active, draft, values, preferences);
  if (!next) {
    if (!draft.some(({ sets }) => sets.length)) return base;
    return { ...base, detail: 'No sets remaining', actionLabel: 'Review workout', openUrl: base.openUrl + '/review' };
  }

  const { slot, shown, set } = next;
  const load = slot.pinMode ? (shown.weight ? `Pin ${shown.weight}` : '')
    : shown.weighted ? (shown.weight ? `${shown.weight} ${preferences.weightUnit}` : '')
      : exerciseLoad(slot.exerciseId) === 'bodyweight-plus-added' ? 'Bodyweight' : '';
  const reps = shown.reps ? `${shown.reps} reps` : '';
  const displayed = load && reps ? `${load} × ${reps}` : load || reps;
  const missing = next.field === 'reps' ? 'Enter reps' : next.field === 'bodyweight' ? 'Check bodyweight'
    : slot.pinMode ? 'Enter pin level' : 'Enter weight';
  const setNumber = `Set ${slot.slot + 1} of ${slot.setCount}`;
  const progress = shown.warmup ? `Warm-up · ${setNumber}` : setNumber;
  return {
    ...base,
    title: exerciseName(slot.exerciseId, catalog),
    detail: [progress, displayed, ...(!set ? [missing] : [])].filter(Boolean).join(' · '),
    openUrl: set ? base.openUrl : `${base.openUrl}/edit/${encodeURIComponent(slot.exerciseId)}/${slot.slot}`,
    actionLabel: set ? (shown.warmup ? 'Log warm-up' : 'Log set') : 'Open set',
    ...(set && { request: {
      exerciseId: slot.exerciseId, slot: slot.slot, set,
      guard: { session, lastSetAt, setCount: draft.reduce((total, item) => total + item.sets.length, 0) },
    } }),
  };
}

export function syncWorkoutNotification(active: RoutineSession | null, draft: WorkoutExercise[], catalog: Exercise[],
  values: Record<string, PendingSetInput> | undefined, preferences: AppPreferences, timer?: RestTimer) {
  if (!native) return;
  const state = buildState(active, draft, catalog, values, preferences, timer);
  native.publish(state ? JSON.stringify(state) : null);
}

export function registerWorkoutNotificationTask() {
  if (!native) return;
  AppRegistry.registerHeadlessTask('GymTrackerLogWorkoutSet', () => async ({ request }: { request?: string | null }) => {
    if (!request) return;
    const pressed: LogRequest = JSON.parse(request);
    const preferences = await loadAppPreferences();
    const context = await loadWorkoutContext();
    const timer = readWorkoutNotificationTimer();
    const current = buildState(context.activeRoutine, context.draft, context.catalog, context.workoutResume?.values, preferences, timer);
    const expected = current?.request;
    // Re-read the draft and suggestions before accepting the potentially stale notification action.
    if (!preferences.workoutNotification || !expected || !sameLogRequest(expected, pressed)) {
      syncWorkoutNotification(context.activeRoutine, context.draft, context.catalog, context.workoutResume?.values, preferences, timer);
      return;
    }

    let nextTimer = timer;
    try {
      const draft = await logTimedSet(expected.exerciseId, { ...expected.set, routineSlot: expected.slot }, expected.guard);
      const setAt = draft.exercises.find(({ exerciseId }) => exerciseId === expected.exerciseId)?.sets.at(-1)?.loggedAtMs;
      const seconds = restTimerForExercise(preferences, expected.exerciseId);
      nextTimer = seconds && setAt !== undefined
        ? { session: expected.guard.session, setAt, deadline: setAt + seconds * 1000 }
        : undefined;
    } catch {
      // A competing edit or log may have committed after the snapshot was read.
    }

    const updated = await loadWorkoutContext();
    syncWorkoutNotification(updated.activeRoutine, updated.draft, updated.catalog, updated.workoutResume?.values, preferences, nextTimer);
    for (const listener of listeners) listener(updated, nextTimer);
  });
}
