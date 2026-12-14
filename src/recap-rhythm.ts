import { setVolume, type WorkoutExercise } from './workout.ts';

// D major pentatonic. A rising phrase returns to a higher root every eight hits.
const phrase = [0, 2, 4, 7, 9, 7, 9, 12];
export function hitPitch(index: number) {
  return 2 ** (phrase[index % phrase.length] / 12);
}

export function replayInterval(total: number) {
  return Math.max(74, Math.min(185, Math.round(3800 / Math.max(1, total - 1))));
}

// Subtotal by lift just like totalVolume. Even fractional loads must end on
// the exact saved value for the last accent to land with the count.
export function replayVolumes(exercises: WorkoutExercise[], pinKgPerLevel: number) {
  const volumes = [0];
  for (const { exerciseId, sets } of exercises) {
    const previous = volumes[volumes.length - 1];
    let subtotal = 0;
    for (const set of sets) {
      subtotal += setVolume(exerciseId, set, pinKgPerLevel);
      volumes.push(previous + subtotal);
    }
  }
  return volumes;
}
