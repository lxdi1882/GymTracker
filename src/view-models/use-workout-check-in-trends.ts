import { useEffect, useState } from 'react';

import { checkInHistoryStart, workoutCheckInTrends } from '../workout-check-in';
import { loadCheckInWorkouts } from '../workout-storage';

export function useWorkoutCheckInTrends(revision: number) {
  const [trends, setTrends] = useState<ReturnType<typeof workoutCheckInTrends>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const now = new Date();
    setFailed(false);
    void loadCheckInWorkouts(checkInHistoryStart(now), now).then((workouts) => {
      if (active) setTrends(workoutCheckInTrends(workouts, now));
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [attempt, revision]);

  return { trends, failed, retry: () => setAttempt((value) => value + 1) };
}
