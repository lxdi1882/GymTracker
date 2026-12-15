import { useEffect, useMemo, useState } from 'react';

import { calendarDays, muscleRangeStart, previousMusclePeriod, shiftMonth, trainingDay, type MuscleDateRange, type MuscleRange } from '../history';
import { weekBoundaries } from '../progression';
import { loadHistoryDay, loadHistoryMonthOverview, loadHistoryWorkout, loadWorkingSetCounts } from '../workout-storage';

type RequestResult<T> = { key: string; revision: number } & (
  | { status: 'ready'; data: T }
  | { status: 'loading' | 'error' }
);

export function useHistoryResource<T>(key: string | null, load: (key: string) => Promise<T>, limit: number, revision: number) {
  const cache = useMemo(() => new Map<string, T>(), [revision]);
  const [result, setResult] = useState<RequestResult<T> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key || cache.has(key)) return;
    let active = true;
    setResult({ key, revision, status: 'loading' });
    void load(key).then((data) => {
      if (!active) return;
      const entries = cache;
      entries.set(key, data);
      for (const oldest of entries.keys()) {
        if (entries.size <= limit) break;
        entries.delete(oldest);
      }
      setResult({ key, revision, status: 'ready', data });
    }).catch(() => {
      if (active) setResult({ key, revision, status: 'error' });
    });
    return () => { active = false; };
  }, [key, load, limit, attempt, cache, revision]);

  const current = result?.key === key && result.revision === revision ? result : null;
  const cached = key !== null && cache.has(key) ? cache.get(key) : undefined;
  return {
    data: cached !== undefined ? cached : current?.status === 'ready' ? current.data : undefined,
    error: current?.status === 'error',
    retry: () => setAttempt((value) => value + 1),
  };
}

function loadMuscleCounts(key: string) {
  const [start, end] = key.split('/');
  return loadWorkingSetCounts(start, end);
}

export function useHomeMuscleHeatmap(revision: number) {
  const [range, setRange] = useState<'week' | 'today'>('week');
  const now = new Date();
  const today = trainingDay(now);
  const start = range === 'today' ? today : trainingDay(new Date(weekBoundaries(now).start));
  const result = useHistoryResource(`${start}/${today}`, loadMuscleCounts, 2, revision);
  return { range, setRange, result };
}

export function useHistoryViewModel(initialDay?: string, initialWorkoutId?: string, revision = 0) {
  const today = trainingDay(new Date());
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState((initialDay ?? today).slice(0, 7));
  const [chosenDay, setChosenDay] = useState(initialDay ?? null);
  const [openedWorkout, setOpenedWorkout] = useState<string | null>(initialWorkoutId ?? null);
  const monthResult = useHistoryResource(month, loadHistoryMonthOverview, 6, revision);
  const markedDays = monthResult.data?.days;
  const selectedDay = chosenDay && chosenDay.startsWith(month + '-')
    ? chosenDay
    : markedDays?.some(({ day }) => day === today) ? today
      : markedDays?.at(-1)?.day ?? (month === currentMonth ? today : `${month}-01`);
  const hasWorkouts = markedDays?.some(({ day }) => day === selectedDay);
  const loadedDay = useHistoryResource(hasWorkouts ? selectedDay : null, loadHistoryDay, 12, revision);
  const dayResult = hasWorkouts === false ? { ...loadedDay, data: [] } : loadedDay;
  const workoutResult = useHistoryResource(openedWorkout, loadHistoryWorkout, 8, revision);

  function selectMonth(next: string) {
    setMonth(next);
    setChosenDay(null);
    setOpenedWorkout(null);
  }

  return {
    month, today, currentMonth, selectedDay, days: calendarDays(month), markedDays, monthResult,
    dayResult, openedWorkout, workoutResult,
    shiftMonth: (offset: number) => selectMonth(shiftMonth(month, offset)),
    goToToday: () => {
      selectMonth(currentMonth);
      setChosenDay(today);
    },
    selectDay: (next: string) => {
      setChosenDay(next);
      setOpenedWorkout(null);
    },
    preserveDayAfterChange: (deleted: boolean, id: string) => {
      setChosenDay(selectedDay);
      if (deleted) setOpenedWorkout((current) => current === id ? null : current);
    },
    toggleWorkout: (id: string) => setOpenedWorkout((current) => current === id ? null : id),
  };
}

export function useMuscleSplitViewModel(revision: number) {
  const today = trainingDay(new Date());
  const [selection, onRange] = useState<MuscleRange | MuscleDateRange>('today');
  const range: MuscleRange | 'custom' = typeof selection === 'string' ? selection : 'custom';
  const { start, end } = typeof selection === 'string'
    ? { start: muscleRangeStart(today, selection), end: today }
    : selection;
  const result = useHistoryResource(`${start}/${end}`, loadMuscleCounts, 4, revision);
  const previous = previousMusclePeriod(start, end);
  const comparisonKey = range !== 'today' && result.data?.length ? `${previous.start}/${previous.end}` : null;
  const comparison = useHistoryResource(comparisonKey, loadMuscleCounts, 4, revision);
  return { range, onRange, start, end, today, result, comparison };
}
