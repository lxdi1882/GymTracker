export type Exercise = {
  id: string;
  name: string;
  muscleGroup: string;
  subTarget: string;
  isDefault: boolean;
};

export type ExerciseInput = Pick<Exercise, 'name' | 'muscleGroup' | 'subTarget'>;

export const exercises: Exercise[] = [
  { id: "barbell-squat", name: "Barbell Squat", muscleGroup: "Legs", subTarget: "Quads", isDefault: true },
  { id: "peck-deck-machine", name: "Peck Deck Machine", muscleGroup: "Chest", subTarget: "Mid", isDefault: true },
  { id: "incline-dumbbell-press", name: "Incline Dumbbell Press", muscleGroup: "Chest", subTarget: "Upper", isDefault: true },
  { id: "close-grip-pull-ups", name: "Close Grip Pull-Ups", muscleGroup: "Back", subTarget: "Lats", isDefault: true },
  { id: "t-bar-rows-wide-grip", name: "T-Bar Rows (Wide Grip)", muscleGroup: "Back", subTarget: "Upper Back", isDefault: true },
  { id: "lat-pulldown-machine", name: "Lat Pulldown Machine", muscleGroup: "Back", subTarget: "Lats", isDefault: true },
  { id: "dips", name: "Dips", muscleGroup: "Arms", subTarget: "Triceps (Medial)", isDefault: true },
  { id: "single-arm-cable-extension", name: "Single Arm Cable Extension", muscleGroup: "Arms", subTarget: "Triceps (Long Head)", isDefault: true },
  { id: "preacher-curls-machine", name: "Preacher Curls Machine", muscleGroup: "Arms", subTarget: "Biceps", isDefault: true },
  { id: "reverse-curls", name: "Reverse Curls", muscleGroup: "Arms", subTarget: "Forearms", isDefault: true },
  { id: "machine-shoulder-press", name: "Machine Shoulder Press", muscleGroup: "Shoulders", subTarget: "Front Delts", isDefault: true },
  { id: "lateral-raise", name: "Lateral Raise", muscleGroup: "Shoulders", subTarget: "Side Delts", isDefault: true },
  { id: "deadlift", name: "Deadlift", muscleGroup: "Legs", subTarget: "Posterior Chain", isDefault: true },
  { id: "leg-press-machine", name: "Leg Press Machine", muscleGroup: "Legs", subTarget: "Quads", isDefault: true },
  { id: "leg-extension", name: "Leg Extension", muscleGroup: "Legs", subTarget: "Quads", isDefault: true },
  { id: "hamstring-curls", name: "Hamstring Curls", muscleGroup: "Legs", subTarget: "Hamstrings", isDefault: true },
  { id: "barbell-bench-press", name: "Barbell Bench Press", muscleGroup: "Chest", subTarget: "Mid", isDefault: true },
  { id: "cable-crunch", name: "Cable Crunch", muscleGroup: "Core", subTarget: "Abs", isDefault: true },
  { id: "hanging-knee-raise", name: "Hanging Knee Raise", muscleGroup: "Core", subTarget: "Abs", isDefault: true },
  { id: "standing-calf-raise", name: "Standing Calf Raise", muscleGroup: "Legs", subTarget: "Calves", isDefault: true },
  { id: "reverse-pec-deck", name: "Reverse Pec Deck", muscleGroup: "Shoulders", subTarget: "Rear Delts", isDefault: true },
];

export function exerciseName(id: string, catalog: Exercise[] = exercises) {
  return catalog.find((exercise) => exercise.id === id)?.name ?? id;
}
