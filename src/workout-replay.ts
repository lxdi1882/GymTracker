import type { HistoryWorkout } from './history.ts';
import { trainingLevel, type RankedDetail } from './ranking/ranking.ts';
import type { SessionResult } from './ranking/workout-results.ts';
import { inCompletionOrder } from './workout.ts';

export type Recap = SessionResult & { historical?: true; legacyGrade?: RankedDetail['grade']; missingAssessment?: true };

// Older logs can still play their sets and volume. Don't grade them using today's profile.
export function replayWorkout({ workout, assessment, rank }: HistoryWorkout): Recap {
  if (assessment) return { ...assessment, workout, historical: true, muscleGoalGains: assessment.muscleGoalGains ?? [] };
  return {
    workout, historical: true, missingAssessment: true, legacyGrade: rank?.grade,
    version: 1, benchmarkVersion: '', plan: [], grade: null,
    workingSets: workout.exercises.reduce((n, lift) => n + lift.sets.filter(set => !set.isWarmup).length, 0),
    plannedSets: 0, completedSets: 0, targets: 0, hits: 0, baselines: [], highlights: [], badgeChanges: [],
    recordCount: rank?.lifts.filter(lift => lift.weightPR || lift.strengthPR).length ?? 0,
    training: rank?.training ?? trainingLevel(0), newTrainingDay: rank?.newTrainingDay ?? false, muscleGoalGains: [],
  };
}

export function orderRecap(result: Recap): Recap {
  const exercises = inCompletionOrder(result.workout.exercises);
  const position = new Map(exercises.map(({ exerciseId }, i) => [exerciseId, i]));
  const byLift = (a: { exerciseId: string }, b: { exerciseId: string }) =>
    (position.get(a.exerciseId) ?? Infinity) - (position.get(b.exerciseId) ?? Infinity);
  return { ...result, workout: { ...result.workout, exercises },
    baselines: [...result.baselines].sort((a, b) => byLift({ exerciseId: a }, { exerciseId: b })),
    badgeChanges: [...result.badgeChanges].sort(byLift), highlights: [...result.highlights].sort(byLift) };
}
