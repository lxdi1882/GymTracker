import { useEffect, useState } from 'react';

import type { LiftMetric, LiftPerformance, LiftRange, LiftRecords } from '../progression';
import { loadLiftPerformance, loadLiftRecords } from '../workout-storage';

export function useLiftTrend(exerciseId: string, metric: LiftMetric, range: LiftRange, focusId: string | undefined, revision: number) {
  const key = `${metric}:${range}`;
  const [plot, setPlot] = useState<{ key: string; metric: LiftMetric; range: LiftRange; data: LiftPerformance | null }>();
  const [records, setRecords] = useState<LiftRecords | null>();
  const [selection, setSelection] = useState<{ key: string; id: string }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void loadLiftPerformance(exerciseId, metric, range, focusId).then((data) => {
      if (active) setPlot({ key, metric, range, data });
    }).catch(() => {
      if (active) setPlot({ key, metric, range, data: null });
    });
    return () => { active = false; };
  }, [exerciseId, metric, range, focusId, key, attempt, revision]);

  useEffect(() => {
    let active = true;
    void loadLiftRecords(exerciseId).then((data) => {
      if (active) setRecords(data);
    }).catch(() => {
      if (active) setRecords(null);
    });
    return () => { active = false; };
  }, [exerciseId, attempt, revision]);

  const data = plot?.data;
  const points = data?.points;
  const selected = (selection && selection.key === plot?.key ? points?.find(({ id }) => id === selection.id) : undefined) ?? points?.find(({ id }) => id === focusId) ?? points?.at(-1);

  return {
    points, records, selected, sessionCount: data?.sessionCount,
    failed: plot?.key === key && data === null,
    pending: plot?.key !== key,
    displayMetric: plot?.metric ?? metric,
    displayRange: plot?.range ?? range,
    select: (id: string) => { if (plot) setSelection({ key: plot.key, id }); },
    retry: () => {
      setPlot(undefined);
      if (records === null) setRecords(undefined);
      setAttempt((value) => value + 1);
    },
  };
}
