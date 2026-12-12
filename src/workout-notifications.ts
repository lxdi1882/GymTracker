import { requireOptionalNativeModule } from 'expo';
import { Appearance, AppRegistry, PermissionsAndroid, Platform } from 'react-native';

import { restTimerForExercise, type AppPreferences } from './app-preferences';
import { exerciseLoad, exerciseName, type Exercise } from './exercises';
import { isNeumorphicTheme, resolveTheme } from './theme';
import { loadAppPreferences, loadWorkoutContext, logTimedSet, savePendingWorkoutSet } from './workout-storage';
import { convertSetInput, inputKey, missingSetField, nextWorkoutSetSlot, normalizeSetFieldEntry, parseWorkoutSetInput, startingInput, stepSetField } from './workout-set-input';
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
type SetTarget = { exerciseId: string; slot: number; guard: WorkoutLogGuard; unit: AppPreferences['weightUnit']; pinMode: boolean; weighted: boolean };
type LogRequest = SetTarget & { set: WorkoutSet };
type NotificationField = { label: string; value: string };
type InputFeedback = { id: number; message?: string };
type NotificationState = {
  session: number;
  lastSetAt: number | null;
  deadline: number | null;
  title: string;
  detail: string;
  openUrl: string;
  actionLabel?: string;
  request?: LogRequest;
  row?: { target: SetTarget; setLabel: string; warmup: boolean; status: string; weight?: NotificationField; reps: NotificationField };
  inputFeedbackId?: number;
  appearance: ReturnType<typeof notificationAppearance>;
  show: boolean;
  sound: boolean;
};

function notificationAppearance(choice: AppPreferences['theme']) {
  const theme = resolveTheme(choice, Appearance.getColorScheme());
  const { surfaceContainer, onSurface, onSurfaceVariant, outlineVariant, primary, onPrimary, primaryContainer, onPrimaryContainer } = theme.colors;
  return { surfaceContainer, onSurface, onSurfaceVariant, outlineVariant, primary, onPrimary, primaryContainer, onPrimaryContainer,
    raised: isNeumorphicTheme(theme) };
}
type WorkoutNotificationTarget = { session: number; exerciseId?: string; slot?: number; review?: boolean };
const workoutUrl = 'gymtracker://workout/';
const listeners = new Set<(context: WorkoutContext, timer: RestTimer | undefined, logged: boolean) => void>();
let actionQueue: Promise<void> = Promise.resolve();
let inputFeedbackId = Date.now();

function sameTarget(expected: SetTarget, pressed: SetTarget) {
  return expected.exerciseId === pressed.exerciseId && expected.slot === pressed.slot
    && expected.unit === pressed.unit && expected.pinMode === pressed.pinMode && expected.weighted === pressed.weighted
    && expected.guard.session === pressed.guard.session && expected.guard.lastSetAt === pressed.guard.lastSetAt
    && expected.guard.setCount === pressed.guard.setCount;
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

export function subscribeToNotificationUpdates(listener: (context: WorkoutContext, timer: RestTimer | undefined, logged: boolean) => void) {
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
    return { slot, input, shown, set, field: undefined };
  } catch {
    return { slot, input, shown, set: undefined, field: missingSetField(slot, shown) };
  }
}

function buildState(active: RoutineSession | null, draft: WorkoutExercise[], catalog: Exercise[],
  values: Record<string, PendingSetInput> | undefined, preferences: AppPreferences, timer?: RestTimer,
  feedback?: InputFeedback): NotificationState | null {
  if (!active || (!preferences.workoutNotification && !preferences.restTimerSound)) return null;
  const latest = lastTimedSet(draft);
  const session = active.startedAt;
  const lastSetAt = latest?.set.loggedAtMs ?? null;
  const deadline = timer?.session === session && timer.setAt === lastSetAt ? timer.deadline : null;
  const base: NotificationState = {
    session, lastSetAt, deadline, show: preferences.workoutNotification === true, sound: preferences.restTimerSound === true,
    title: active.routine.name, detail: 'Add an exercise to get started', openUrl: workoutUrl + session,
    appearance: notificationAppearance(preferences.theme),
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
  const editUrl = `${base.openUrl}/edit/${encodeURIComponent(slot.exerciseId)}/${slot.slot}`;
  const target = {
    exerciseId: slot.exerciseId, slot: slot.slot, pinMode: slot.pinMode, weighted: shown.weighted, unit: shown.unit,
    guard: { session, lastSetAt, setCount: draft.reduce((total, item) => total + item.sets.length, 0) },
  };
  const status = feedback?.message ?? (!set ? missing : '');
  return {
    ...base,
    title: exerciseName(slot.exerciseId, catalog),
    detail: [progress, displayed, feedback?.message ?? (!set ? missing : '')].filter(Boolean).join(' · '),
    openUrl: set ? base.openUrl : editUrl,
    actionLabel: set ? (shown.warmup ? 'Log warm-up' : 'Log set') : 'Open set',
    ...(set && { request: { ...target, set } }),
    row: {
      target, setLabel: `Set ${slot.slot + 1}`, warmup: shown.warmup, status,
      ...(shown.weighted && { weight: {
        label: slot.pinMode ? 'Pin level' : `Weight (${shown.unit})`, value: shown.weight,
      } }),
      reps: { label: 'Reps', value: shown.reps },
    },
    ...(feedback && { inputFeedbackId: feedback.id }),
  };
}

export function syncWorkoutNotification(active: RoutineSession | null, draft: WorkoutExercise[], catalog: Exercise[],
  values: Record<string, PendingSetInput> | undefined, preferences: AppPreferences, timer?: RestTimer, feedback?: InputFeedback) {
  if (!native) return;
  const state = buildState(active, draft, catalog, values, preferences, timer, feedback);
  native.publish(state ? JSON.stringify(state) : null);
}

export function registerWorkoutNotificationTask() {
  if (!native) return;
  AppRegistry.registerHeadlessTask('GymTrackerLogWorkoutSet', () => ({ request, action, entry }: {
    request?: string | null; action?: string; entry?: string | null;
  }) => {
    const task = actionQueue.then(() => handleSetAction(request, action, entry));
    actionQueue = task.catch(() => {});
    return task;
  });
}

async function handleSetAction(request?: string | null, action = 'log', entry?: string | null) {
  if (!request) return;
  const pressed: SetTarget & { set?: WorkoutSet } = JSON.parse(request);
  const preferences = await loadAppPreferences();
  const context = await loadWorkoutContext();
  const timer = readWorkoutNotificationTimer();
  const current = buildState(context.activeRoutine, context.draft, context.catalog, context.workoutResume?.values, preferences, timer);
  const expected = current?.row?.target;
  if (!preferences.workoutNotification || !expected || !sameTarget(expected, pressed)) {
    syncWorkoutNotification(context.activeRoutine, context.draft, context.catalog, context.workoutResume?.values, preferences, timer);
    return;
  }

  let nextTimer = timer;
  let feedback: InputFeedback | undefined;
  let logged = false;
  try {
    if (action === 'log') {
      const set = current?.request?.set;
      if (!set || !pressed.set || !sameWorkoutSets([set], [pressed.set])) return;
      const draft = await logTimedSet(expected.exerciseId, { ...set, routineSlot: expected.slot }, expected.guard);
      const setAt = draft.exercises.find(({ exerciseId }) => exerciseId === expected.exerciseId)?.sets.at(-1)?.loggedAtMs;
      const seconds = restTimerForExercise(preferences, expected.exerciseId);
      nextTimer = seconds && setAt !== undefined
        ? { session: expected.guard.session, setAt, deadline: setAt + seconds * 1000 }
        : undefined;
      logged = true;
    } else {
      const [field, operation] = action.split('-');
      if (!context.activeRoutine) return;
      const next = workoutNotificationSet(context.activeRoutine, context.draft, context.workoutResume?.values, preferences);
      if (!next) return;
      let input: PendingSetInput | undefined;
      if (action === 'toggle-warmup') {
        input = { ...next.input, warmup: !next.input.warmup };
      } else {
        if ((field !== 'reps' && (field !== 'weight' || !expected.weighted)) ||
          (operation !== 'up' && operation !== 'down' && operation !== 'write')) return;
        const value = operation === 'write' ? normalizeSetFieldEntry(entry ?? '', field, next.slot.pinMode)
          : stepSetField(next.shown[field], field, next.shown.unit, next.slot.pinMode, operation === 'up' ? 1 : -1);
        if (operation === 'write') {
          feedback = { id: ++inputFeedbackId };
          if (value === undefined) feedback.message = 'Enter a valid number (up to 7 characters)';
        }
        if (value !== undefined && value !== next.shown[field]) {
          input = { ...next.shown, [field]: value, edited: { ...next.shown.edited, [field]: true } };
        } else if (!feedback) return;
      }
      if (input) {
        await savePendingWorkoutSet(expected.exerciseId, expected.slot, input, expected.guard);
      }
    }
  } catch {
    // A competing edit or log may have committed after the snapshot was read.
  }

  const updated = await loadWorkoutContext();
  syncWorkoutNotification(updated.activeRoutine, updated.draft, updated.catalog, updated.workoutResume?.values, preferences, nextTimer, feedback);
  for (const listener of listeners) listener(updated, nextTimer, logged);
}
