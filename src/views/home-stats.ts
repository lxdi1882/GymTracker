import type { HomeTrainingHistory } from '../history';
import type { WeeklyProgress } from '../progression';
import { formatWeight, type WeightUnit } from '../weight-units.ts';
import { formatSessionMinutes } from '../workout.ts';

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });

export function homeStats({ training, progress }: { training: HomeTrainingHistory; progress: WeeklyProgress }, unit: WeightUnit) {
  const seconds = training.durationSeconds ?? 0;
  const time = seconds && seconds < 60 ? '<1 min' : formatSessionMinutes(seconds * 1000);
  return [
    { label: 'Gym time', value: time },
    { label: 'Volume', value: (training.estimatedVolume ? '≈' : '') + formatWeight(training.volumeKg, unit, compact),
      spoken: (training.estimatedVolume ? 'Estimated volume ' : 'Volume ') + formatWeight(training.volumeKg, unit) },
    { label: 'Sets', value: training.workingSets.toLocaleString() },
    { label: 'PRs', value: progress.recordCount.toLocaleString() },
  ];
}
