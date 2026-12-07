export type Exercise = {
  id: string;
  name: string;
  muscleGroup: string;
  subTarget: string;
  isDefault: boolean;
};

export type ExerciseInput = Pick<Exercise, 'name' | 'muscleGroup' | 'subTarget'>;

export type ExerciseLoad = 'per-hand' | 'bodyweight-plus-added' | 'reps-only';

const addedExerciseDefinitions: [id: string, name: string, muscleGroup: string, subTarget: string, load?: ExerciseLoad][] = [
  ["dumbbell-bench-press", "Dumbbell Bench Press", "Chest", "Mid", "per-hand"],
  ["machine-chest-press", "Machine Chest Press", "Chest", "Mid"],
  ["smith-machine-bench-press", "Smith Machine Bench Press", "Chest", "Mid"],
  ["push-up", "Push-Up", "Chest", "Mid", "reps-only"],
  ["cable-chest-fly", "Cable Chest Fly", "Chest", "Mid"],
  ["dumbbell-fly", "Dumbbell Fly", "Chest", "Mid", "per-hand"],
  ["incline-barbell-bench-press", "Incline Barbell Bench Press", "Chest", "Upper"],
  ["incline-machine-chest-press", "Incline Machine Chest Press", "Chest", "Upper"],
  ["incline-dumbbell-fly", "Incline Dumbbell Fly", "Chest", "Upper", "per-hand"],
  ["decline-barbell-bench-press", "Decline Barbell Bench Press", "Chest", "Lower"],
  ["high-to-low-cable-fly", "High-to-Low Cable Fly", "Chest", "Lower"],
  ["pull-up", "Pull-Up", "Back", "Lats", "bodyweight-plus-added"],
  ["chin-up", "Chin-Up", "Back", "Lats", "bodyweight-plus-added"],
  ["neutral-grip-pull-up", "Neutral-Grip Pull-Up", "Back", "Lats", "bodyweight-plus-added"],
  ["wide-grip-lat-pulldown", "Wide-Grip Lat Pulldown", "Back", "Lats"],
  ["neutral-grip-lat-pulldown", "Neutral-Grip Lat Pulldown", "Back", "Lats"],
  ["single-arm-cable-pulldown", "Single-Arm Cable Pulldown", "Back", "Lats"],
  ["straight-arm-cable-pulldown", "Straight-Arm Cable Pulldown", "Back", "Lats"],
  ["machine-pullover", "Machine Pullover", "Back", "Lats"],
  ["single-arm-dumbbell-row", "Single-Arm Dumbbell Row", "Back", "Lats", "per-hand"],
  ["barbell-row", "Barbell Row", "Back", "Upper Back"],
  ["pendlay-row", "Pendlay Row", "Back", "Upper Back"],
  ["seated-cable-row", "Seated Cable Row (Wide Grip)", "Back", "Upper Back"],
  ["close-grip-seated-cable-row", "Seated Cable Row (Close Grip)", "Back", "Lats"],
  ["chest-supported-dumbbell-row", "Chest-Supported Dumbbell Row", "Back", "Upper Back", "per-hand"],
  ["chest-supported-machine-row", "Chest-Supported Machine Row", "Back", "Upper Back"],
  ["barbell-shrug", "Barbell Shrug", "Back", "Upper Back"],
  ["dumbbell-shrug", "Dumbbell Shrug", "Back", "Upper Back", "per-hand"],
  ["back-extension", "Back Extension", "Back", "Lower Back"],
  ["front-squat", "Front Squat", "Legs", "Quads"],
  ["goblet-squat", "Goblet Squat", "Legs", "Quads"],
  ["hack-squat", "Hack Squat", "Legs", "Quads"],
  ["smith-machine-squat", "Smith Machine Squat", "Legs", "Quads"],
  ["dumbbell-bulgarian-split-squat", "Dumbbell Bulgarian Split Squat", "Legs", "Quads", "per-hand"],
  ["dumbbell-walking-lunge", "Dumbbell Walking Lunge", "Legs", "Quads", "per-hand"],
  ["dumbbell-step-up", "Dumbbell Step-Up", "Legs", "Quads", "per-hand"],
  ["belt-squat", "Belt Squat", "Legs", "Quads"],
  ["single-leg-leg-press", "Single-Leg Leg Press", "Legs", "Quads"],
  ["sumo-deadlift", "Sumo Deadlift", "Legs", "Posterior Chain"],
  ["trap-bar-deadlift", "Trap Bar Deadlift", "Legs", "Posterior Chain"],
  ["barbell-good-morning", "Barbell Good Morning", "Legs", "Posterior Chain"],
  ["dumbbell-romanian-deadlift", "Dumbbell Romanian Deadlift", "Legs", "Hamstrings", "per-hand"],
  ["seated-leg-curl", "Seated Leg Curl", "Legs", "Hamstrings"],
  ["lying-leg-curl", "Lying Leg Curl", "Legs", "Hamstrings"],
  ["nordic-hamstring-curl", "Nordic Hamstring Curl", "Legs", "Hamstrings", "reps-only"],
  ["barbell-hip-thrust", "Barbell Hip Thrust", "Legs", "Glutes"],
  ["machine-hip-thrust", "Machine Hip Thrust", "Legs", "Glutes"],
  ["cable-glute-kickback", "Cable Glute Kickback", "Legs", "Glutes"],
  ["machine-hip-abduction", "Machine Hip Abduction", "Legs", "Glutes"],
  ["machine-hip-adduction", "Machine Hip Adduction", "Legs", "Adductors"],
  ["seated-calf-raise", "Seated Calf Raise", "Legs", "Calves"],
  ["leg-press-calf-raise", "Leg Press Calf Raise", "Legs", "Calves"],
  ["barbell-overhead-press", "Barbell Overhead Press", "Shoulders", "Front Delts"],
  ["seated-dumbbell-shoulder-press", "Seated Dumbbell Shoulder Press", "Shoulders", "Front Delts", "per-hand"],
  ["arnold-press", "Arnold Press", "Shoulders", "Front Delts", "per-hand"],
  ["landmine-press", "Landmine Press", "Shoulders", "Front Delts"],
  ["dumbbell-front-raise", "Dumbbell Front Raise", "Shoulders", "Front Delts", "per-hand"],
  ["single-arm-cable-lateral-raise", "Single-Arm Cable Lateral Raise", "Shoulders", "Side Delts"],
  ["machine-lateral-raise", "Machine Lateral Raise", "Shoulders", "Side Delts"],
  ["dumbbell-reverse-fly", "Dumbbell Reverse Fly", "Shoulders", "Rear Delts", "per-hand"],
  ["cable-reverse-fly", "Cable Reverse Fly", "Shoulders", "Rear Delts"],
  ["cable-face-pull", "Cable Face Pull", "Shoulders", "Rear Delts"],
  ["barbell-curl", "Barbell Curl", "Arms", "Biceps"],
  ["ez-bar-curl", "EZ-Bar Curl", "Arms", "Biceps"],
  ["dumbbell-curl", "Dumbbell Curl", "Arms", "Biceps", "per-hand"],
  ["incline-dumbbell-curl", "Incline Dumbbell Curl", "Arms", "Biceps", "per-hand"],
  ["cable-curl", "Cable Curl", "Arms", "Biceps"],
  ["bayesian-cable-curl", "Bayesian Cable Curl", "Arms", "Biceps"],
  ["dumbbell-hammer-curl", "Dumbbell Hammer Curl", "Arms", "Biceps", "per-hand"],
  ["close-grip-barbell-bench-press", "Close-Grip Barbell Bench Press", "Arms", "Triceps"],
  ["rope-triceps-pushdown", "Rope Triceps Pushdown", "Arms", "Triceps"],
  ["straight-bar-triceps-pushdown", "Straight-Bar Triceps Pushdown", "Arms", "Triceps"],
  ["overhead-rope-triceps-extension", "Overhead Rope Triceps Extension", "Arms", "Triceps"],
  ["ez-bar-skull-crusher", "EZ-Bar Skull Crusher", "Arms", "Triceps"],
  ["dumbbell-wrist-curl", "Dumbbell Wrist Curl", "Arms", "Forearms", "per-hand"],
  ["dumbbell-reverse-wrist-curl", "Dumbbell Reverse Wrist Curl", "Arms", "Forearms", "per-hand"],
  ["hanging-leg-raise", "Hanging Leg Raise", "Core", "Abs", "reps-only"],
  ["captains-chair-knee-raise", "Captain's Chair Knee Raise", "Core", "Abs", "reps-only"],
  ["lying-leg-raise", "Lying Leg Raise", "Core", "Hip Flexors", "reps-only"],
  ["reverse-crunch", "Reverse Crunch", "Core", "Abs", "reps-only"],
  ["ab-wheel-rollout", "Ab Wheel Rollout", "Core", "Abs", "reps-only"],
];

export const addedExercises: Exercise[] = addedExerciseDefinitions.map(([id, name, muscleGroup, subTarget]) => ({
  id, name, muscleGroup, subTarget, isDefault: true,
}));

const loadOverrides = new Map<string, ExerciseLoad | undefined>([
  ...addedExerciseDefinitions.map(([id, , , , load]): [string, ExerciseLoad | undefined] => [id, load]),
  ['incline-dumbbell-press', 'per-hand'],
  ['lateral-raise', 'per-hand'],
  ['close-grip-pull-ups', 'bodyweight-plus-added'],
  ['dips', 'bodyweight-plus-added'],
  ['hanging-knee-raise', 'reps-only'],
]);

export function exerciseLoad(id: string) {
  return loadOverrides.get(id);
}

export const exercises: Exercise[] = [
  { id: "barbell-squat", name: "Barbell Squat", muscleGroup: "Legs", subTarget: "Quads", isDefault: true },
  { id: "peck-deck-machine", name: "Peck Deck Machine", muscleGroup: "Chest", subTarget: "Mid", isDefault: true },
  { id: "incline-dumbbell-press", name: "Incline Dumbbell Press", muscleGroup: "Chest", subTarget: "Upper", isDefault: true },
  { id: "close-grip-pull-ups", name: "Close Grip Pull-Ups", muscleGroup: "Back", subTarget: "Lats", isDefault: true },
  { id: "t-bar-rows-wide-grip", name: "T-Bar Rows (Wide Grip)", muscleGroup: "Back", subTarget: "Upper Back", isDefault: true },
  { id: "lat-pulldown-machine", name: "Lat Pulldown Machine", muscleGroup: "Back", subTarget: "Lats", isDefault: true },
  { id: "dips", name: "Dips", muscleGroup: "Arms", subTarget: "Triceps (Medial)", isDefault: true },
  { id: "single-arm-cable-extension", name: "Single-Arm Cable Triceps Extension", muscleGroup: "Arms", subTarget: "Triceps (Long Head)", isDefault: true },
  { id: "preacher-curls-machine", name: "Preacher Curls Machine", muscleGroup: "Arms", subTarget: "Biceps", isDefault: true },
  { id: "reverse-curls", name: "Reverse Curls", muscleGroup: "Arms", subTarget: "Forearms", isDefault: true },
  { id: "machine-shoulder-press", name: "Machine Shoulder Press", muscleGroup: "Shoulders", subTarget: "Front Delts", isDefault: true },
  { id: "lateral-raise", name: "Lateral Raise", muscleGroup: "Shoulders", subTarget: "Side Delts", isDefault: true },
  { id: "deadlift", name: "Deadlift", muscleGroup: "Legs", subTarget: "Posterior Chain", isDefault: true },
  { id: "romanian-deadlift", name: "Romanian Deadlift", muscleGroup: "Legs", subTarget: "Posterior Chain", isDefault: true },
  { id: "leg-press-machine", name: "Leg Press Machine", muscleGroup: "Legs", subTarget: "Quads", isDefault: true },
  { id: "leg-extension", name: "Leg Extension", muscleGroup: "Legs", subTarget: "Quads", isDefault: true },
  { id: "hamstring-curls", name: "Hamstring Curls", muscleGroup: "Legs", subTarget: "Hamstrings", isDefault: true },
  { id: "barbell-bench-press", name: "Barbell Bench Press", muscleGroup: "Chest", subTarget: "Mid", isDefault: true },
  { id: "cable-crunch", name: "Cable Crunch", muscleGroup: "Core", subTarget: "Abs", isDefault: true },
  { id: "hanging-knee-raise", name: "Hanging Knee Raise", muscleGroup: "Core", subTarget: "Abs", isDefault: true },
  { id: "standing-calf-raise", name: "Standing Calf Raise", muscleGroup: "Legs", subTarget: "Calves", isDefault: true },
  { id: "reverse-pec-deck", name: "Reverse Pec Deck", muscleGroup: "Shoulders", subTarget: "Rear Delts", isDefault: true },
  ...addedExercises,
];

const stackExerciseIds = new Set([
  'peck-deck-machine', 'lat-pulldown-machine', 'reverse-pec-deck', 'preacher-curls-machine',
  'machine-shoulder-press', 'leg-press-machine', 'leg-extension', 'hamstring-curls',
  'machine-chest-press', 'incline-machine-chest-press', 'wide-grip-lat-pulldown',
  'neutral-grip-lat-pulldown', 'machine-pullover', 'chest-supported-machine-row',
  'single-leg-leg-press', 'seated-leg-curl', 'lying-leg-curl', 'machine-hip-thrust',
  'machine-hip-abduction', 'machine-hip-adduction', 'seated-calf-raise', 'standing-calf-raise',
  'leg-press-calf-raise', 'machine-lateral-raise', 'rope-triceps-pushdown',
  'straight-bar-triceps-pushdown', 'overhead-rope-triceps-extension',
  ...exercises.filter(({ id }) => id.split('-').includes('cable')).map(({ id }) => id),
]);

export function baseExerciseId(id: string) {
  const match = /^machine-variant\/([^/]+)\//.exec(id);
  return match?.[1] ?? id;
}

export function machineLabel(exercise: Exercise) {
  if (baseExerciseId(exercise.id) === exercise.id) return 'Default machine';
  return exercise.name.slice(exercise.name.indexOf(' · ') + 3);
}

export function groupExerciseMachines(catalog: Exercise[]) {
  const variants = new Map<string, Exercise[]>();
  for (const exercise of catalog) {
    const base = baseExerciseId(exercise.id);
    if (base === exercise.id) continue;
    const machines = variants.get(base) ?? [];
    machines.push(exercise);
    variants.set(base, machines);
  }
  return catalog.filter(({ id }) => baseExerciseId(id) === id).map((exercise) => ({
    exercise,
    machines: [exercise, ...(variants.get(exercise.id) ?? []).sort((a, b) => a.name.localeCompare(b.name))],
  }));
}

export function namedMachine(id: string, designation: string): Exercise {
  const base = exercises.find((exercise) => exercise.id === baseExerciseId(id));
  const label = designation.trim().replace(/\s+/g, ' ');
  if (!base || !supportsPinLevel(base.id) || !label || label.length > 40) {
    throw new Error('Enter a machine name of up to 40 characters.');
  }
  return { ...base, id: `machine-variant/${base.id}/${encodeURIComponent(label.toLowerCase())}`,
    name: `${base.name} · ${label}`, isDefault: false };
}

export function supportsPinLevel(id: string, exercise?: Exercise) {
  return stackExerciseIds.has(baseExerciseId(id)) || (!!exercise && !exercise.isDefault
    && /\b(machine|cable|pulldown|pec deck|leg press|leg curl|leg extension|pin stack)\b/i.test(exercise.name)
    && !/\b(smith|barbell|dumbbell)\b/i.test(exercise.name));
}

export function matchesExerciseSearch(name: string, query: string) {
  const words = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const searchableName = name.toLowerCase();
  return words.every((word) => searchableName.includes(word));
}

export function exerciseName(id: string, catalog: Exercise[] = exercises) {
  return catalog.find((exercise) => exercise.id === id)?.name ?? id;
}
