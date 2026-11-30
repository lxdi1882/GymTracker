import { dateForDay, trainingDay } from './history.ts';
import { weekBoundaries } from './progression.ts';

export const defaultWeeklyWorkoutGoal = 3;
export const maxWeeklyWorkoutGoal = 7;

export type WeeklyWorkoutGoals = Record<string, number>;
export type WeeklyWorkouts = {
  goal: number;
  nextGoal: number;
  thisWeek: number;
  streak: number;
  firstWeek?: string;
};

export function workoutWeek(date: Date) {
  return trainingDay(new Date(weekBoundaries(date).start));
}

export function shiftWorkoutWeek(week: string, offset: number) {
  const date = dateForDay(week);
  date.setDate(date.getDate() + 7 * offset);
  return trainingDay(date);
}

export function isWeeklyWorkoutGoal(goal: number) {
  return Number.isInteger(goal) && goal >= 1 && goal <= maxWeeklyWorkoutGoal;
}

export function scheduleWorkoutGoal(now: Date, goals: WeeklyWorkoutGoals, goal: number, initialGoal = defaultWeeklyWorkoutGoal) {
  if (!isWeeklyWorkoutGoal(goal)) throw new RangeError('Choose 1 to 7 training days.');
  const week = workoutWeek(now);
  const nextWeek = shiftWorkoutWeek(week, 1);
  const scheduled = { ...goals };
  if (goal === goalForWeek(week, goals, initialGoal)) delete scheduled[nextWeek];
  else scheduled[nextWeek] = goal;
  return scheduled;
}

function goalForWeek(week: string, goals: WeeklyWorkoutGoals, initialGoal: number) {
  const effectiveWeek = Object.keys(goals).filter((date) => date <= week).sort().at(-1);
  return effectiveWeek ? goals[effectiveWeek] : initialGoal;
}

export function countWorkoutWeeks(trainingDays: Iterable<string>) {
  const counts = new Map<string, number>();
  for (const day of new Set(trainingDays)) {
    const start = workoutWeek(dateForDay(day));
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }
  return counts;
}

export function summarizeWeeklyWorkouts(now: Date, counts: ReadonlyMap<string, number>, goals: WeeklyWorkoutGoals,
  initialGoal = defaultWeeklyWorkoutGoal): WeeklyWorkouts {
  const week = workoutWeek(now);
  let firstWeek: string | undefined;
  for (const start of counts.keys()) {
    if (!firstWeek || start < firstWeek) firstWeek = start;
  }
  const thisWeek = counts.get(week) ?? 0;
  const goal = goalForWeek(week, goals, initialGoal);
  let streak = thisWeek >= goal ? 1 : 0;
  for (let prior = shiftWorkoutWeek(week, -1);
    (counts.get(prior) ?? 0) >= goalForWeek(prior, goals, initialGoal);
    prior = shiftWorkoutWeek(prior, -1)) {
    streak += 1;
  }
  return { goal, nextGoal: goalForWeek(shiftWorkoutWeek(week, 1), goals, initialGoal), thisWeek, streak, firstWeek };
}

export function isRestDay(day: string, firstWeek: string | undefined, currentWeek: string, workouts: number) {
  return firstWeek !== undefined && day >= firstWeek && day < currentWeek && workouts === 0;
}
