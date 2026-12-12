import { useEffect, useState } from 'react';

import { checkInYearStart, monthlyCheckIns, type CheckInMonth } from '../workout-check-in';
import { loadRatedWorkouts } from '../workout-storage';

export function useMonthlyWorkoutCheckIns(revision: number) {
  const [months, setMonths] = useState<CheckInMonth[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const now = new Date();
    setFailed(false);
    void loadRatedWorkouts(checkInYearStart(now), now).then((workouts) => {
      if (active) setMonths(monthlyCheckIns(workouts, now));
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [attempt, revision]);

  return { months, failed, retry: () => setAttempt((count) => count + 1) };
}
