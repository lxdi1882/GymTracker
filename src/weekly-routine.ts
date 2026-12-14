import type { Routine } from './routines.ts';

// Monday first, using stable routine IDs so edits apply to every scheduled day.
export type WeeklyRoutine = (string | null)[];

export function weekSchedule(value: unknown, routines: readonly Routine[]): WeeklyRoutine {
  const ids = new Set(routines.map(routine => routine.id));
  return Array.from({ length: 7 }, (_, i) => {
    const id: unknown = Array.isArray(value) ? value[i] : null;
    return typeof id === 'string' && ids.has(id) ? id : null;
  });
}

export function validateWeek(week: WeeklyRoutine, routines: readonly Routine[]) {
  const normalized = weekSchedule(week, routines);
  if (week.length !== 7 || normalized.some((id, i) => id !== week[i])) {
    throw new Error('Choose a saved routine or rest for each day.');
  }
  return normalized;
}

export function weekdayIndex(date: Date) {
  return (date.getDay() + 6) % 7;
}
