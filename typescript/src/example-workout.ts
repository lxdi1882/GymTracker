import type { Workout } from './workout.ts';

export const exampleWorkout: Workout = {
  id: 'workout-1',
  completedAt: '2026-11-22T08:00:00.000Z',
  durationSeconds: 0,
  programId: 0,
  trainingDayId: 0,
  exercises: [
    {
      exerciseId: 'barbell-squat',
      sets: [
        { reps: 5, weightKg: 60 },
        { reps: 5, weightKg: 60 },
      ],
    },
  ],
};
