import { useHistoryResource } from './use-history-view-model';
import { loadExerciseRecords } from '../workout-storage';

export function useExerciseRecords(exerciseId: string, revision: number) {
  return useHistoryResource(exerciseId, loadExerciseRecords, 3, revision);
}
