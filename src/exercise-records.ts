import { trainingDay } from './history.ts';
import { compareWorkoutOrder } from './ranking/ranking.ts';
import { personalEstimate, type AssessmentWorkout, type Highlight } from './ranking/workout-results.ts';
import type { WorkoutSet } from './workout.ts';

export type RecordSet = { day: string; workoutId: string; set: WorkoutSet };
type Improvement = { day: string; workoutId: string; changes: Highlight[] };

export function exerciseRecords(exerciseId: string, history: AssessmentWorkout[]) {
  const bestByLoad = new Map<string, RecordSet>();
  const improvements: Improvement[] = [];
  let estimate: (RecordSet & { kg: number }) | undefined;
  let sessions = 0;
  let workingSets = 0;
  let heaviest = 0;
  let highestPin = 0;
  for (const workout of history.filter(w => w.exercises.some(lift => lift.exerciseId === exerciseId)).sort(compareWorkoutOrder)) {
    const sets = workout.exercises.find(lift => lift.exerciseId === exerciseId)!.sets.filter(set => !set.isWarmup);
    if (!sets.length) continue;
    sessions++;
    workingSets += sets.length;
    const session = { workoutId: workout.id, day: workout.localTrainingDay ?? trainingDay(new Date(workout.completedAt)) };
    const priorWeight = heaviest;
    const priorPin = highestPin;
    const priorEstimate = estimate?.kg ?? 0;
    const previousReps = new Map<string, number>();
    for (const set of sets) {
      const entry = { ...session, set };
      const key = set.pinLevel === undefined ? 'weight-' + set.weightKg : 'pin-' + set.pinLevel;
      if (!previousReps.has(key)) previousReps.set(key, bestByLoad.get(key)?.set.reps ?? 0);
      if (set.reps > (bestByLoad.get(key)?.set.reps ?? 0)) bestByLoad.set(key, entry);
      const kg = personalEstimate(exerciseId, set);
      if (kg !== null && kg > (estimate?.kg ?? 0) + 1e-9) estimate = { ...entry, kg };
      heaviest = Math.max(heaviest, set.weightKg);
      highestPin = Math.max(highestPin, set.pinLevel ?? 0);
    }
    const changes = workout.assessment?.highlights.filter(change => change.exerciseId === exerciseId) ?? [];
    // Before assessments, only reconstruct directly comparable bests.
    if (!workout.assessment) {
      if (priorWeight && heaviest > priorWeight) changes.push({ exerciseId, kind: 'weight', before: priorWeight, after: heaviest });
      if (priorPin && highestPin > priorPin) changes.push({ exerciseId, kind: 'pin', before: priorPin, after: highestPin });
      for (const [key, before] of previousReps) {
        const { reps: after, pinLevel, weightKg } = bestByLoad.get(key)!.set;
        if (before && after > before) changes.push({ exerciseId, kind: 'reps', before, after,
          ...(pinLevel === undefined ? { loadKg: weightKg } : { pinLevel }) });
      }
      if (priorEstimate && estimate && estimate.kg > priorEstimate) changes.push({ exerciseId, kind: 'estimate', before: priorEstimate, after: estimate.kg });
    }
    if (changes.length) improvements.push({ ...session, changes });
  }
  const bestSets = [...bestByLoad.values()].sort((a, b) =>
    b.set.weightKg - a.set.weightKg || (b.set.pinLevel ?? 0) - (a.set.pinLevel ?? 0));
  return { sessions, workingSets, estimate, bestSets, improvements: improvements.reverse() };
}
