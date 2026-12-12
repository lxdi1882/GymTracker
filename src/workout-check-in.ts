import { personalEstimate, type SessionResult } from './ranking/workout-results.ts';
import { shiftMonth, trainingDay } from './history.ts';
import type { Workout, WorkoutCheckInSummary } from './workout.ts';

const dayMs = 24 * 60 * 60 * 1000;
const windowMs = 90 * dayMs;
const trendStepMs = 7 * dayMs;
const trendSteps = 12;
export const checkInMinimum = 5;

export function checkInHistoryStart(now: Date) {
  return new Date(now.getTime() - 2 * windowMs - trendSteps * trendStepMs);
}

type RatedPerformance = { workout: Workout; score: number; time: number };
export type CheckInTrendPoint = { through: number; sleep: number | null; energy: number | null };
export type CheckInMetric = 'sleepRating' | 'energyRating';

const monthsShown = 12;

export function checkInYearStart(now: Date) {
  return `${shiftMonth(trainingDay(now).slice(0, 7), 1 - monthsShown)}-01`;
}

export const checkInGroups = ['low', 'average', 'high'] as const;
export type CheckInGroup = typeof checkInGroups[number];
export type MonthlyCheckIn = { total: number } & Record<CheckInGroup, WorkoutCheckInSummary[]>;
export type CheckInMonth = { month: string } & Record<CheckInMetric, MonthlyCheckIn>;

export function monthlyCheckIns(workouts: readonly WorkoutCheckInSummary[], now: Date): CheckInMonth[] {
  const start = checkInYearStart(now).slice(0, 7);
  const months = Array.from({ length: monthsShown }, (_, index): CheckInMonth => ({
    month: shiftMonth(start, index),
    sleepRating: { total: 0, low: [], average: [], high: [] },
    energyRating: { total: 0, low: [], average: [], high: [] },
  }));
  const byMonth = new Map(months.map((month) => [month.month, month]));
  const ordered = [...workouts].sort((a, b) => b.completedAt.localeCompare(a.completedAt) || b.id.localeCompare(a.id));
  const today = trainingDay(now);
  for (const workout of ordered) {
    if (Date.parse(workout.completedAt) > now.getTime()) continue;
    const day = workout.localTrainingDay ?? trainingDay(new Date(workout.completedAt));
    if (day > today) continue;
    const month = byMonth.get(day.slice(0, 7));
    if (!month) continue;
    for (const metric of ['sleepRating', 'energyRating'] as const) {
      const rating = workout[metric];
      if (rating === undefined) continue;
      month[metric].total++;
      const group = rating <= 2 ? 'low' : rating === 3 ? 'average' : 'high';
      month[metric][group].push(workout);
    }
  }
  return months;
}

function comparison(sessions: RatedPerformance[], metric: CheckInMetric) {
  const low: RatedPerformance[] = [];
  const high: RatedPerformance[] = [];
  for (const session of sessions) {
    const rating = session.workout[metric];
    if (rating === undefined) continue;
    if (rating <= 2) low.push(session);
    if (rating >= 4) high.push(session);
  }
  const mean = (group: RatedPerformance[]) => group.reduce((total, { score }) => total + score, 0) / group.length;
  const averages = { low: low.length ? mean(low) * 100 : 0, high: high.length ? mean(high) * 100 : 0 };
  const percent = low.length >= checkInMinimum && high.length >= checkInMinimum
    ? Math.round((averages.low / averages.high - 1) * 100)
    : null;
  return { low, high, percent, averages };
}

export function workoutCheckInTrends(workouts: readonly Workout[], now: Date) {
  const through = now.getTime();
  const earliestPoint = through - trendSteps * trendStepMs;
  const earliestRated = earliestPoint - windowMs;
  const bests = new Map<string, { time: number; estimate: number }[]>();
  const ordered = workouts.filter(({ lightDay }) => !lightDay)
    .map((workout) => ({ workout, time: Date.parse(workout.completedAt) }))
    .filter(({ time }) => time >= earliestRated - windowMs && time <= through)
    .sort((a, b) => a.time - b.time);
  const sessions: RatedPerformance[] = [];

  for (const { workout, time } of ordered) {
    const scores: number[] = [];
    const rated = time >= earliestRated && (workout.sleepRating !== undefined || workout.energyRating !== undefined);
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
    if (scores.length) sessions.push({ workout, time, score: scores.reduce((sum, score) => sum + score, 0) / scores.length });
  }

  sessions.reverse();
  const endingAt = (end: number) => {
    const inWindow = sessions.filter(({ time }) => time >= end - windowMs && time <= end);
    return { sleep: comparison(inWindow, 'sleepRating'), energy: comparison(inWindow, 'energyRating') };
  };
  const current = endingAt(through);
  const history = Array.from({ length: trendSteps + 1 }, (_, index): CheckInTrendPoint => {
    const end = earliestPoint + index * trendStepMs;
    const { sleep, energy } = end === through ? current : endingAt(end);
    return { through: end, sleep: sleep.percent, energy: energy.percent };
  });
  return { ...current, history };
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
