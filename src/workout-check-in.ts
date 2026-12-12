import { personalEstimate, type SessionResult } from './ranking/workout-results.ts';
import type { Workout } from './workout.ts';

const dayMs = 24 * 60 * 60 * 1000;
const windowMs = 90 * dayMs;
export const checkInMinimum = 5;

export function checkInHistoryStart(now: Date) {
  return new Date(now.getTime() - 2 * windowMs);
}

type RatedPerformance = { workout: Workout; score: number };
type Metric = 'sleepRating' | 'energyRating';

function comparison(sessions: RatedPerformance[], metric: Metric) {
  const low: RatedPerformance[] = [];
  const high: RatedPerformance[] = [];
  for (const session of sessions) {
    const rating = session.workout[metric];
    if (rating === undefined) continue;
    if (rating <= 2) low.push(session);
    if (rating >= 4) high.push(session);
  }
  const mean = (group: RatedPerformance[]) => group.reduce((total, { score }) => total + score, 0) / group.length;
  const percent = low.length >= checkInMinimum && high.length >= checkInMinimum
    ? Math.round((mean(low) / mean(high) - 1) * 100)
    : null;
  return { low, high, percent };
}

export function workoutCheckInTrends(workouts: readonly Workout[], now: Date) {
  const through = now.getTime();
  const recent = through - windowMs;
  const bests = new Map<string, { time: number; estimate: number }[]>();
  const ordered = workouts.filter(({ lightDay }) => !lightDay)
    .map((workout) => ({ workout, time: Date.parse(workout.completedAt) }))
    .filter(({ time }) => time >= recent - windowMs && time <= through)
    .sort((a, b) => a.time - b.time);
  const sessions: RatedPerformance[] = [];

  for (const { workout, time } of ordered) {
    const scores: number[] = [];
    const rated = time >= recent && (workout.sleepRating !== undefined || workout.energyRating !== undefined);
    for (const { exerciseId, sets } of workout.exercises) {
      const estimate = sets.reduce((best, set) => set.isWarmup || set.pinLevel !== undefined
        ? best : Math.max(best, personalEstimate(exerciseId, set) ?? 0), 0);
      if (!(estimate > 0)) continue;

      const past = (bests.get(exerciseId) ?? []).filter((sample) => sample.time >= time - windowMs);
      if (rated) {
        const baseline = past.reduce((best, sample) => sample.time < time ? Math.max(best, sample.estimate) : best, 0);
        if (baseline > 0) scores.push(estimate / baseline);
      }
      past.push({ time, estimate });
      bests.set(exerciseId, past);
    }
    if (scores.length) sessions.push({ workout, score: scores.reduce((sum, score) => sum + score, 0) / scores.length });
  }

  sessions.reverse();
  return { sleep: comparison(sessions, 'sleepRating'), energy: comparison(sessions, 'energyRating') };
}

export function workoutCheckInRecap(result: SessionResult, exerciseName: (id: string) => string) {
  const { sleepRating = 3, energyRating = 3 } = result.workout;
  let context: string;
  if (sleepRating <= 2 && energyRating <= 2) context = 'You showed up after a rough night and started low on energy';
  else if (sleepRating <= 2) context = 'You showed up after a rough night';
  else if (energyRating <= 2) context = 'You started low on energy';
  else if (energyRating >= 4) context = 'You came in feeling energized';
  else if (sleepRating >= 4) context = 'You came in well rested';
  else return undefined;

  const did = sleepRating <= 2 || energyRating <= 2 ? 'and still' : 'and';
  const record = result.highlights[0];
  if (record) return `${context} ${did} set a PR on ${exerciseName(record.exerciseId)}.`;
  if (result.hits > 0) {
    if (result.targets === 1) return `${context} ${did} hit your working-set target.`;
    return `${context} ${did} hit ${result.hits} of ${result.targets} working-set targets.`;
  }
  if (result.workingSets === 0) return `${context} ${did} logged your workout.`;
  return `${context} ${did} logged ${result.workingSets} working ${result.workingSets === 1 ? 'set' : 'sets'}.`;
}
