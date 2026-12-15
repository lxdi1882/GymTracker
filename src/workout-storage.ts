import type { WeeklyRoutine } from './weekly-routine';
import type { PendingSetInput, WorkoutResume } from './workout-resume';
import { openDatabaseAsync } from 'expo-sqlite';

import { createWorkoutRepository, type WorkoutRepository } from './storage/workout-repository';
import type { AppPreferences } from './app-preferences';
import type { Routine, WorkoutFinishOptions } from './routines';
import type { Muscle, Split, TrainingFocus } from './training-plan';
import type { LiftMetric, LiftRange } from './progression';
import type { BindValue } from './storage/sqlite';
import type { WorkoutCursor, WorkoutExercise, WorkoutLogGuard, WorkoutSet } from './workout';

let repository: Promise<WorkoutRepository> | undefined;

export function getWorkoutRepository() {
  repository ??= openDatabaseAsync('gym-tracker.db', { useNewConnection: true }).then(async (db) => {
    try {
      return await createWorkoutRepository({
        exec: (sql) => db.execAsync(sql),
        run: (sql, ...params) => db.runAsync(sql, ...params),
        first: <T>(sql: string, ...params: BindValue[]) => db.getFirstAsync<T>(sql, ...params),
        all: <T>(sql: string, ...params: BindValue[]) => db.getAllAsync<T>(sql, ...params),
      });
    } catch (error) {
      await db.closeAsync().catch(() => {});
      throw error;
    }
  }).catch((error: unknown) => {
    repository = undefined;
    throw error;
  });

  return repository;
}

export async function loadWorkoutLog() {
  return (await getWorkoutRepository()).loadWorkoutLog();
}

export async function loadWorkoutPage(cursor: WorkoutCursor) {
  return (await getWorkoutRepository()).listWorkouts({ cursor });
}

export async function addWorkoutSet(exerciseId: string, set: WorkoutSet) {
  return (await (await getWorkoutRepository()).addSet(exerciseId, set)).exercises;
}

export async function removeWorkoutSet(exerciseId: string, index: number) {
  return (await (await getWorkoutRepository()).removeSet(exerciseId, index)).exercises;
}

export async function logTimedSet(exerciseId: string, set: WorkoutSet, guard?: WorkoutLogGuard) {
  return (await getWorkoutRepository()).addSet(exerciseId, set, true, guard);
}

export async function removeDraftSet(exerciseId: string, index: number) {
  return (await getWorkoutRepository()).removeSet(exerciseId, index);
}

export async function removeDraftSlot(exerciseId: string, slot: number) {
  return (await getWorkoutRepository()).removeSlot(exerciseId, slot);
}

export async function restoreDraftSet(exerciseId: string, index: number, set: WorkoutSet) {
  return (await getWorkoutRepository()).restoreSet(exerciseId, index, set);
}

export async function finishDraft() {
  return (await getWorkoutRepository()).finishDraft();
}

export async function loadExerciseBaseline(exerciseId: string) {
  return (await getWorkoutRepository()).getExerciseBaseline(exerciseId);
}

export async function loadWeeklyProgress() {
  return (await getWorkoutRepository()).getWeeklyProgress();
}

export async function saveWorkoutResume(resume: WorkoutResume) {
  return (await getWorkoutRepository()).saveWorkoutResume(resume);
}

export async function savePendingWorkoutSet(exerciseId: string, slot: number, input: PendingSetInput, guard: WorkoutLogGuard) {
  return (await getWorkoutRepository()).savePendingWorkoutSet(exerciseId, slot, input, guard);
}

export async function loadWorkoutContext() {
  return (await getWorkoutRepository()).loadWorkoutContext();
}

export async function loadHistoryMonth(month: string) {
  return (await getWorkoutRepository()).getHistoryMonth(month);
}

export async function loadHistoryMonthOverview(month: string) {
  return (await getWorkoutRepository()).getHistoryMonthOverview(month);
}

export async function loadWorkingSetCounts(...range: [start: string, end: string] | []) {
  return (await getWorkoutRepository()).getWorkingSetCounts(...range);
}

export async function loadHistoryDay(day: string) {
  return (await getWorkoutRepository()).getHistoryDay(day);
}

export async function loadCheckInWorkouts(from: Date, through: Date) {
  return (await getWorkoutRepository()).listCheckInWorkouts(from, through);
}

export async function loadRatedWorkouts(fromDay: string, through: Date) {
  return (await getWorkoutRepository()).listRatedWorkouts(fromDay, through);
}

export async function loadHistoryWorkout(id: string) {
  return (await getWorkoutRepository()).getHistoryWorkout(id);
}

export async function loadHomeTrainingHistory() {
  return (await getWorkoutRepository()).getHomeTrainingHistory();
}

export async function loadWeeklyWorkouts() {
  return (await getWorkoutRepository()).getWeeklyWorkouts();
}

export async function saveWeeklyWorkoutGoal(goal: number) {
  return (await getWorkoutRepository()).setWeeklyGoal(goal);
}

export async function saveNamedMachine(baseId: string, designation: string) {
  return (await getWorkoutRepository()).saveNamedMachine(baseId, designation);
}

export async function loadLiftTrend(exerciseId: string) {
  return (await getWorkoutRepository()).getLiftTrend(exerciseId);
}

export async function loadLiftPerformance(exerciseId: string, metric: LiftMetric, range: LiftRange, focusId?: string) {
  return (await getWorkoutRepository()).getLiftPerformance(exerciseId, metric, range, focusId);
}

export async function loadExerciseRecords(id: string) {
  return (await getWorkoutRepository()).getExerciseRecords(id);
}

export async function loadLiftRecords(exerciseId: string) {
  return (await getWorkoutRepository()).getLiftRecords(exerciseId);
}

export async function loadCareerRank() {
  return (await getWorkoutRepository()).getCareerRank();
}

export async function previewLiftResult(exerciseId: string) {
  return (await getWorkoutRepository()).previewLiftResult(exerciseId);
}

export async function finishRankedWorkout(options?: WorkoutFinishOptions) {
  return (await getWorkoutRepository()).finishRankedWorkout(options);
}

export async function updateHistoryWorkout(id: string, exercises: WorkoutExercise[], expected: WorkoutExercise[]) {
  return (await getWorkoutRepository()).updateWorkout(id, exercises, expected);
}

export async function deleteHistoryWorkout(id: string) {
  return (await getWorkoutRepository()).deleteWorkout(id);
}

export async function loadWorkoutForEdit(id: string) {
  return (await getWorkoutRepository()).getWorkout(id);
}

export async function loadTrainingPlan() {
  return (await getWorkoutRepository()).getTrainingPlan();
}

export async function saveTrainingFocus(focus: TrainingFocus) {
  return (await getWorkoutRepository()).setTrainingFocus(focus);
}

export async function saveMuscleGoal(muscle: Muscle, target: number) {
  return (await getWorkoutRepository()).setMuscleGoal(muscle, target);
}

export async function saveHistorySplit(id: string, split: Split | null) {
  return (await getWorkoutRepository()).setSavedSplit(id, split);
}

export async function loadStrengthProgress() {
  return (await getWorkoutRepository()).getStrengthProgress();
}

export async function loadMuscleCareer() {
  return (await getWorkoutRepository()).getMuscleCareer();
}

export async function saveWeeklyRoutine(week: WeeklyRoutine) {
  return (await getWorkoutRepository()).saveWeeklyRoutine(week);
}

export async function saveRoutine(routine: Routine) {
  return (await getWorkoutRepository()).saveRoutine(routine);
}

export async function deleteRoutine(id: string) {
  return (await getWorkoutRepository()).deleteRoutine(id);
}

export async function startRoutine(routine: Routine, lightDay = false) {
  return (await getWorkoutRepository()).startRoutine(routine, lightDay);
}

export async function startUnplannedWorkout() {
  return (await getWorkoutRepository()).startUnplannedWorkout();
}

export async function updateActiveRoutine(routine: Routine) {
  return (await getWorkoutRepository()).updateActiveRoutine(routine);
}

export async function swapActiveRoutineExercise(from: string, to: string) {
  return (await getWorkoutRepository()).swapActiveRoutineExercise(from, to);
}

export async function discardRoutine() {
  return (await getWorkoutRepository()).discardDraft();
}

export async function loadHistoryWorkoutPp(id: string) {
  return (await getWorkoutRepository()).getHistoryWorkoutPp(id);
}

export async function loadAppPreferences() {
  return (await getWorkoutRepository()).getAppPreferences();
}

export async function saveAppPreferences(preferences: AppPreferences) {
  return (await getWorkoutRepository()).saveAppPreferences(preferences);
}

export async function loadProfile() {
  return (await getWorkoutRepository()).getProfile();
}

export async function changeProfile(action: import('./training-profile').ProfileAction) {
  return (await getWorkoutRepository()).changeProfile(action);
}

export async function loadTrainingProfile() {
  return (await getWorkoutRepository()).getTrainingProfile();
}
