import type { ImageSourcePropType } from 'react-native';

export const repDbCredit = {
  label: 'Exercise data by RepDB (repdb.co)',
  url: 'https://repdb.co',
};

type RepDbArtwork = {
  kind: 'repdb';
  frames: readonly [ImageSourcePropType, ImageSourcePropType?];
};

type CreditedArtwork = {
  kind: 'workout-guide' | 'other';
  frames: readonly ImageSourcePropType[];
  credit: string;
  source: string;
  license?: 'CC0 1.0';
};

export type ExerciseArtwork = RepDbArtwork | CreditedArtwork;

// Literal asset paths let Metro bundle the artwork for offline use.
export const exerciseArtwork: Readonly<Partial<Record<string, ExerciseArtwork>>> = {
  'ab-wheel-rollout': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/ab-wheel-rollout-1.png'), require('../assets/exercises/artwork/ab-wheel-rollout-2.png'), require('../assets/exercises/artwork/ab-wheel-rollout-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/ab-wheel/",
  },
  'arnold-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/arnold-press-1.png'), require('../assets/exercises/artwork/arnold-press-2.png'), require('../assets/exercises/artwork/arnold-press-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/arnold-press/",
  },
  'back-extension': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/back-extension-1.png'), require('../assets/exercises/artwork/back-extension-2.png'), require('../assets/exercises/artwork/back-extension-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/back-extension/",
  },
  'barbell-bench-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/barbell-bench-press-1.png'), require('../assets/exercises/artwork/barbell-bench-press-2.png'), require('../assets/exercises/artwork/barbell-bench-press-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/bench-press/",
  },
  'barbell-curl': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/barbell-curl-start-outline.png'), require('../assets/exercises/repdb/barbell-curl-peak-outline.png')],
  },
  'barbell-good-morning': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/barbell-good-morning-1.png'), require('../assets/exercises/artwork/barbell-good-morning-2.png'), require('../assets/exercises/artwork/barbell-good-morning-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/good-morning/",
  },
  'barbell-hip-thrust': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/barbell-hip-thrust-1.png'), require('../assets/exercises/artwork/barbell-hip-thrust-2.png'), require('../assets/exercises/artwork/barbell-hip-thrust-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/hip-thrust/",
  },
  'barbell-overhead-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/barbell-overhead-press-1.png'), require('../assets/exercises/artwork/barbell-overhead-press-2.png'), require('../assets/exercises/artwork/barbell-overhead-press-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/overhead-press/",
  },
  'barbell-row': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/barbell-row-1.png'), require('../assets/exercises/artwork/barbell-row-2.png'), require('../assets/exercises/artwork/barbell-row-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/barbell-row/",
  },
  'barbell-shrug': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/barbell-shrug-1.png'), require('../assets/exercises/artwork/barbell-shrug-2.png'), require('../assets/exercises/artwork/barbell-shrug-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/shrug/",
  },
  'barbell-squat': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/barbell-squat-1.png'), require('../assets/exercises/artwork/barbell-squat-2.png'), require('../assets/exercises/artwork/barbell-squat-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/squat/",
  },
  'bayesian-cable-curl': {
    kind: 'other',
    frames: [require('../assets/exercises/artwork/bayesian-cable-curl-1.png'), require('../assets/exercises/artwork/bayesian-cable-curl-2.png'), require('../assets/exercises/artwork/bayesian-cable-curl-3.png')],
    credit: "Alex Mollard and GymMane",
    source: "https://github.com/InlitX/GymMane/blob/363ff5e5a56169bdf5335bb75b16c151aa69258f/assets/art/bayesian-cable-curl.txt",
  },
  'belt-squat': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/belt-squat-1.png'), require('../assets/exercises/artwork/belt-squat-2.png'), require('../assets/exercises/artwork/belt-squat-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/belt-squat/",
  },
  'cable-chest-fly': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/cable-chest-fly-1.png'), require('../assets/exercises/artwork/cable-chest-fly-2.png'), require('../assets/exercises/artwork/cable-chest-fly-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/cable-fly/",
  },
  'cable-crunch': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/cable-crunch-1.png'), require('../assets/exercises/artwork/cable-crunch-2.png'), require('../assets/exercises/artwork/cable-crunch-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/cable-crunch/",
  },
  'cable-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/cable-curl-1.png'), require('../assets/exercises/artwork/cable-curl-2.png'), require('../assets/exercises/artwork/cable-curl-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/cable-curl/",
  },
  'cable-face-pull': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/cable-face-pull-1.png'), require('../assets/exercises/artwork/cable-face-pull-2.png'), require('../assets/exercises/artwork/cable-face-pull-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/face-pull/",
  },
  'cable-glute-kickback': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/cable-glute-kickback-1.png'), require('../assets/exercises/artwork/cable-glute-kickback-2.png'), require('../assets/exercises/artwork/cable-glute-kickback-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/cable-kickback/",
  },
  'cable-reverse-fly': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/cable-reverse-fly-start-outline.png'), require('../assets/exercises/repdb/cable-reverse-fly-peak-outline.png')],
  },
  'captains-chair-knee-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/captains-chair-knee-raise-1.png'), require('../assets/exercises/artwork/captains-chair-knee-raise-2.png'), require('../assets/exercises/artwork/captains-chair-knee-raise-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/captains-chair-knee-raise/",
  },
  'chest-supported-dumbbell-row': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/chest-supported-db-row-start-outline.png'), require('../assets/exercises/repdb/chest-supported-db-row-peak-outline.png')],
  },
  'chest-supported-machine-row': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/chest-supported-machine-row-1.png'), require('../assets/exercises/artwork/chest-supported-machine-row-2.png'), require('../assets/exercises/artwork/chest-supported-machine-row-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/chest-supported-row/",
  },
  'chin-up': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/chin-up-1.png'), require('../assets/exercises/artwork/chin-up-2.png'), require('../assets/exercises/artwork/chin-up-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/chin-up/",
  },
  'close-grip-barbell-bench-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/close-grip-barbell-bench-press-1.png'), require('../assets/exercises/artwork/close-grip-barbell-bench-press-2.png'), require('../assets/exercises/artwork/close-grip-barbell-bench-press-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/close-grip-bench-press/",
  },
  'close-grip-pull-ups': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/close-grip-pull-ups-start-outline.png'), require('../assets/exercises/repdb/close-grip-pull-ups-peak-outline.png')],
  },
  'deadlift': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/deadlift-1.png'), require('../assets/exercises/artwork/deadlift-2.png'), require('../assets/exercises/artwork/deadlift-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/deadlift/",
  },
  'decline-barbell-bench-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/decline-barbell-bench-press-1.png'), require('../assets/exercises/artwork/decline-barbell-bench-press-2.png'), require('../assets/exercises/artwork/decline-barbell-bench-press-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/decline-bench-press/",
  },
  'dips': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dips-1.png'), require('../assets/exercises/artwork/dips-2.png'), require('../assets/exercises/artwork/dips-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/dip/",
  },
  'dumbbell-bench-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-bench-press-1.png'), require('../assets/exercises/artwork/dumbbell-bench-press-2.png'), require('../assets/exercises/artwork/dumbbell-bench-press-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/dumbbell-bench-press/",
  },
  'dumbbell-bulgarian-split-squat': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-bulgarian-split-squat-1.png'), require('../assets/exercises/artwork/dumbbell-bulgarian-split-squat-2.png'), require('../assets/exercises/artwork/dumbbell-bulgarian-split-squat-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/bulgarian-split-squat/",
  },
  'dumbbell-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-curl-1.png'), require('../assets/exercises/artwork/dumbbell-curl-2.png'), require('../assets/exercises/artwork/dumbbell-curl-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/bicep-curl/",
  },
  'dumbbell-fly': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-fly-1.png'), require('../assets/exercises/artwork/dumbbell-fly-2.png'), require('../assets/exercises/artwork/dumbbell-fly-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/dumbbell-fly/",
  },
  'dumbbell-front-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-front-raise-1.png'), require('../assets/exercises/artwork/dumbbell-front-raise-2.png'), require('../assets/exercises/artwork/dumbbell-front-raise-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/front-raise/",
  },
  'dumbbell-hammer-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-hammer-curl-1.png'), require('../assets/exercises/artwork/dumbbell-hammer-curl-2.png'), require('../assets/exercises/artwork/dumbbell-hammer-curl-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/hammer-curl/",
  },
  'dumbbell-reverse-fly': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-reverse-fly-1.png'), require('../assets/exercises/artwork/dumbbell-reverse-fly-2.png'), require('../assets/exercises/artwork/dumbbell-reverse-fly-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/rear-delt-fly/",
  },
  'dumbbell-reverse-wrist-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-reverse-wrist-curl-1.png'), require('../assets/exercises/artwork/dumbbell-reverse-wrist-curl-2.png'), require('../assets/exercises/artwork/dumbbell-reverse-wrist-curl-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/wrist-extension/",
  },
  'dumbbell-romanian-deadlift': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-romanian-deadlift-1.png'), require('../assets/exercises/artwork/dumbbell-romanian-deadlift-2.png'), require('../assets/exercises/artwork/dumbbell-romanian-deadlift-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/dumbbell-romanian-deadlift/",
  },
  'dumbbell-shrug': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-shrug-1.png'), require('../assets/exercises/artwork/dumbbell-shrug-2.png'), require('../assets/exercises/artwork/dumbbell-shrug-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/dumbbell-shrug/",
  },
  'dumbbell-step-up': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-step-up-1.png'), require('../assets/exercises/artwork/dumbbell-step-up-2.png'), require('../assets/exercises/artwork/dumbbell-step-up-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/step-up/",
  },
  'dumbbell-walking-lunge': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/dumbbell-walking-lunge-1.png'), require('../assets/exercises/artwork/dumbbell-walking-lunge-2.png'), require('../assets/exercises/artwork/dumbbell-walking-lunge-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/walking-lunge/",
  },
  'dumbbell-wrist-curl': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/dumbbell-wrist-curl-start-outline.png'), require('../assets/exercises/repdb/dumbbell-wrist-curl-peak-outline.png')],
  },
  'ez-bar-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/ez-bar-curl-1.png'), require('../assets/exercises/artwork/ez-bar-curl-2.png'), require('../assets/exercises/artwork/ez-bar-curl-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/ez-bar-curl/",
  },
  'ez-bar-skull-crusher': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/ez-bar-lying-tricep-extension-start-outline.png'), require('../assets/exercises/repdb/ez-bar-lying-tricep-extension-peak-outline.png')],
  },
  'front-squat': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/front-squat-1.png'), require('../assets/exercises/artwork/front-squat-2.png'), require('../assets/exercises/artwork/front-squat-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/front-squat/",
  },
  'goblet-squat': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/goblet-squat-1.png'), require('../assets/exercises/artwork/goblet-squat-2.png'), require('../assets/exercises/artwork/goblet-squat-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/goblet-squat/",
  },
  'hack-squat': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/hack-squat-1.png'), require('../assets/exercises/artwork/hack-squat-2.png'), require('../assets/exercises/artwork/hack-squat-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/hack-squat/",
  },
  'hamstring-curls': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/hamstring-curls-1.png'), require('../assets/exercises/artwork/hamstring-curls-2.png'), require('../assets/exercises/artwork/hamstring-curls-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/lying-leg-curl/",
  },
  'hanging-knee-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/hanging-knee-raise-1.png'), require('../assets/exercises/artwork/hanging-knee-raise-2.png'), require('../assets/exercises/artwork/hanging-knee-raise-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/hanging-knee-raise/",
  },
  'hanging-leg-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/hanging-leg-raise-1.png'), require('../assets/exercises/artwork/hanging-leg-raise-2.png'), require('../assets/exercises/artwork/hanging-leg-raise-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/hanging-leg-raise/",
  },
  'high-to-low-cable-fly': {
    kind: 'other',
    frames: [require('../assets/exercises/artwork/high-to-low-cable-fly-1.png'), require('../assets/exercises/artwork/high-to-low-cable-fly-2.png')],
    credit: "Open Exercise Illustrations",
    source: "https://github.com/hitmanrepo/open-exercise-illustrations/tree/main/images/cable-fly-high-to-low",
    license: 'CC0 1.0',
  },
  'incline-barbell-bench-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/incline-barbell-bench-press-1.png'), require('../assets/exercises/artwork/incline-barbell-bench-press-2.png'), require('../assets/exercises/artwork/incline-barbell-bench-press-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/incline-bench-press/",
  },
  'incline-dumbbell-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/incline-dumbbell-curl-1.png'), require('../assets/exercises/artwork/incline-dumbbell-curl-2.png'), require('../assets/exercises/artwork/incline-dumbbell-curl-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/incline-dumbbell-curl/",
  },
  'incline-dumbbell-fly': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/incline-dumbbell-fly-start-outline.png'), require('../assets/exercises/repdb/incline-dumbbell-fly-peak-outline.png')],
  },
  'incline-dumbbell-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/incline-dumbbell-press-1.png'), require('../assets/exercises/artwork/incline-dumbbell-press-2.png'), require('../assets/exercises/artwork/incline-dumbbell-press-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/incline-dumbbell-press/",
  },
  'incline-machine-chest-press': {
    kind: 'other',
    frames: [require('../assets/exercises/artwork/incline-machine-chest-press-1.png'), require('../assets/exercises/artwork/incline-machine-chest-press-2.png')],
    credit: "Everkinetic and GymMane",
    source: "https://github.com/InlitX/GymMane/blob/363ff5e5a56169bdf5335bb75b16c151aa69258f/assets/art/incline-chest-press-machine.txt",
  },
  'landmine-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/landmine-press-1.png'), require('../assets/exercises/artwork/landmine-press-2.png'), require('../assets/exercises/artwork/landmine-press-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/landmine-press/",
  },
  'lat-pulldown-machine': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/lat-pulldown-machine-1.png'), require('../assets/exercises/artwork/lat-pulldown-machine-2.png'), require('../assets/exercises/artwork/lat-pulldown-machine-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/lat-pulldown/",
  },
  'lateral-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/lateral-raise-1.png'), require('../assets/exercises/artwork/lateral-raise-2.png'), require('../assets/exercises/artwork/lateral-raise-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/lateral-raise/",
  },
  'leg-extension': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/leg-extension-1.png'), require('../assets/exercises/artwork/leg-extension-2.png'), require('../assets/exercises/artwork/leg-extension-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/leg-extension/",
  },
  'leg-press-calf-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/leg-press-calf-raise-1.png'), require('../assets/exercises/artwork/leg-press-calf-raise-2.png'), require('../assets/exercises/artwork/leg-press-calf-raise-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/leg-press-calf-raise/",
  },
  'leg-press-machine': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/leg-press-machine-1.png'), require('../assets/exercises/artwork/leg-press-machine-2.png'), require('../assets/exercises/artwork/leg-press-machine-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/leg-press/",
  },
  'lying-leg-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/lying-leg-curl-1.png'), require('../assets/exercises/artwork/lying-leg-curl-2.png'), require('../assets/exercises/artwork/lying-leg-curl-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/lying-leg-curl/",
  },
  'lying-leg-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/lying-leg-raise-1.png'), require('../assets/exercises/artwork/lying-leg-raise-2.png'), require('../assets/exercises/artwork/lying-leg-raise-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/lying-leg-raise/",
  },
  'machine-chest-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/machine-chest-press-1.png'), require('../assets/exercises/artwork/machine-chest-press-2.png'), require('../assets/exercises/artwork/machine-chest-press-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/machine-chest-press/",
  },
  'machine-hip-abduction': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/machine-hip-abduction-1.png'), require('../assets/exercises/artwork/machine-hip-abduction-2.png'), require('../assets/exercises/artwork/machine-hip-abduction-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/hip-abduction-machine/",
  },
  'machine-hip-adduction': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/machine-hip-adduction-1.png'), require('../assets/exercises/artwork/machine-hip-adduction-2.png'), require('../assets/exercises/artwork/machine-hip-adduction-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/hip-adduction-machine/",
  },
  'machine-hip-thrust': {
    kind: 'other',
    frames: [require('../assets/exercises/artwork/machine-hip-thrust-1.png'), require('../assets/exercises/artwork/machine-hip-thrust-2.png')],
    credit: "Open Exercise Illustrations",
    source: "https://github.com/hitmanrepo/open-exercise-illustrations/tree/main/images/hip-thrust-machine",
    license: 'CC0 1.0',
  },
  'machine-lateral-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/machine-lateral-raise-1.png'), require('../assets/exercises/artwork/machine-lateral-raise-2.png'), require('../assets/exercises/artwork/machine-lateral-raise-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/machine-lateral-raise/",
  },
  'machine-pullover': {
    kind: 'other',
    frames: [require('../assets/exercises/artwork/machine-pullover-1.png'), require('../assets/exercises/artwork/machine-pullover-2.png')],
    credit: "Open Exercise Illustrations",
    source: "https://github.com/hitmanrepo/open-exercise-illustrations/tree/main/images/machine-pullover",
    license: 'CC0 1.0',
  },
  'machine-shoulder-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/machine-shoulder-press-1.png'), require('../assets/exercises/artwork/machine-shoulder-press-2.png'), require('../assets/exercises/artwork/machine-shoulder-press-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/machine-shoulder-press/",
  },
  'neutral-grip-lat-pulldown': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/neutral-grip-lat-pulldown-1.png'), require('../assets/exercises/artwork/neutral-grip-lat-pulldown-2.png'), require('../assets/exercises/artwork/neutral-grip-lat-pulldown-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/close-grip-lat-pulldown/",
  },
  'neutral-grip-pull-up': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/neutral-grip-pull-up-1.png'), require('../assets/exercises/artwork/neutral-grip-pull-up-2.png'), require('../assets/exercises/artwork/neutral-grip-pull-up-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/neutral-grip-pull-up/",
  },
  'nordic-hamstring-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/nordic-hamstring-curl-1.png'), require('../assets/exercises/artwork/nordic-hamstring-curl-2.png'), require('../assets/exercises/artwork/nordic-hamstring-curl-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/nordic-hamstring-curl/",
  },
  'overhead-rope-triceps-extension': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/overhead-rope-triceps-extension-1.png'), require('../assets/exercises/artwork/overhead-rope-triceps-extension-2.png'), require('../assets/exercises/artwork/overhead-rope-triceps-extension-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/overhead-tricep-extension/",
  },
  'peck-deck-machine': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/peck-deck-machine-1.png'), require('../assets/exercises/artwork/peck-deck-machine-2.png'), require('../assets/exercises/artwork/peck-deck-machine-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/pec-deck/",
  },
  'pendlay-row': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/pendlay-row-1.png'), require('../assets/exercises/artwork/pendlay-row-2.png'), require('../assets/exercises/artwork/pendlay-row-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/pendlay-row/",
  },
  'preacher-curls-machine': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/preacher-curls-machine-1.png'), require('../assets/exercises/artwork/preacher-curls-machine-2.png'), require('../assets/exercises/artwork/preacher-curls-machine-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/preacher-curl/",
  },
  'pull-up': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/pull-up-1.png'), require('../assets/exercises/artwork/pull-up-2.png'), require('../assets/exercises/artwork/pull-up-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/pull-up/",
  },
  'push-up': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/push-up-1.png'), require('../assets/exercises/artwork/push-up-2.png'), require('../assets/exercises/artwork/push-up-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/push-up/",
  },
  'reverse-crunch': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/reverse-crunch-1.png'), require('../assets/exercises/artwork/reverse-crunch-2.png'), require('../assets/exercises/artwork/reverse-crunch-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/reverse-crunch/",
  },
  'reverse-curls': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/reverse-curls-1.png'), require('../assets/exercises/artwork/reverse-curls-2.png'), require('../assets/exercises/artwork/reverse-curls-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/reverse-curl/",
  },
  'reverse-pec-deck': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/reverse-pec-deck-1.png'), require('../assets/exercises/artwork/reverse-pec-deck-2.png'), require('../assets/exercises/artwork/reverse-pec-deck-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/reverse-pec-deck/",
  },
  'romanian-deadlift': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/romanian-deadlift-1.png'), require('../assets/exercises/artwork/romanian-deadlift-2.png'), require('../assets/exercises/artwork/romanian-deadlift-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/romanian-deadlift/",
  },
  'rope-triceps-pushdown': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/rope-triceps-pushdown-1.png'), require('../assets/exercises/artwork/rope-triceps-pushdown-2.png'), require('../assets/exercises/artwork/rope-triceps-pushdown-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/rope-tricep-pushdown/",
  },
  'close-grip-seated-cable-row': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/seated-cable-row-1.png'), require('../assets/exercises/artwork/seated-cable-row-2.png'), require('../assets/exercises/artwork/seated-cable-row-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/seated-row/",
  },
  'seated-cable-row': {
    kind: 'workout-guide',
    frames: [
      require('../assets/exercises/artwork/wide-grip-seated-cable-row-1.png'),
      require('../assets/exercises/artwork/wide-grip-seated-cable-row-2.png'),
      require('../assets/exercises/artwork/wide-grip-seated-cable-row-3.png'),
    ],
    credit: 'GymTracker wide-grip adaptation of artwork by Bryl Lim and Everkinetic',
    source: 'https://bryllim.github.io/workout-guide/exercises/seated-row/',
  },
  'seated-calf-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/seated-calf-raise-1.png'), require('../assets/exercises/artwork/seated-calf-raise-2.png'), require('../assets/exercises/artwork/seated-calf-raise-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/seated-calf-raise/",
  },
  'seated-dumbbell-shoulder-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/seated-dumbbell-shoulder-press-1.png'), require('../assets/exercises/artwork/seated-dumbbell-shoulder-press-2.png'), require('../assets/exercises/artwork/seated-dumbbell-shoulder-press-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/seated-dumbbell-press/",
  },
  'seated-leg-curl': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/seated-leg-curl-1.png'), require('../assets/exercises/artwork/seated-leg-curl-2.png'), require('../assets/exercises/artwork/seated-leg-curl-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/seated-leg-curl/",
  },
  'single-arm-cable-extension': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/single-arm-tricep-pushdown-start-outline.png'), require('../assets/exercises/repdb/single-arm-tricep-pushdown-peak-outline.png')],
  },
  'single-arm-cable-lateral-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/single-arm-cable-lateral-raise-1.png'), require('../assets/exercises/artwork/single-arm-cable-lateral-raise-2.png'), require('../assets/exercises/artwork/single-arm-cable-lateral-raise-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/cable-lateral-raise/",
  },
  'single-arm-cable-pulldown': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/one-arm-lat-pulldown-start-outline.png'), require('../assets/exercises/repdb/one-arm-lat-pulldown-peak-outline.png')],
  },
  'single-arm-dumbbell-row': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/single-arm-dumbbell-row-1.png'), require('../assets/exercises/artwork/single-arm-dumbbell-row-2.png'), require('../assets/exercises/artwork/single-arm-dumbbell-row-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/one-arm-dumbbell-row/",
  },
  'single-leg-leg-press': {
    kind: 'repdb',
    frames: [require('../assets/exercises/repdb/single-leg-press-start-outline.png'), require('../assets/exercises/repdb/single-leg-press-peak-outline.png')],
  },
  'smith-machine-bench-press': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/smith-machine-bench-press-1.png'), require('../assets/exercises/artwork/smith-machine-bench-press-2.png'), require('../assets/exercises/artwork/smith-machine-bench-press-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/smith-machine-bench-press/",
  },
  'smith-machine-squat': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/smith-machine-squat-1.png'), require('../assets/exercises/artwork/smith-machine-squat-2.png'), require('../assets/exercises/artwork/smith-machine-squat-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/smith-machine-squat/",
  },
  'standing-calf-raise': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/standing-calf-raise-1.png'), require('../assets/exercises/artwork/standing-calf-raise-2.png'), require('../assets/exercises/artwork/standing-calf-raise-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/standing-calf-raise/",
  },
  'straight-arm-cable-pulldown': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/straight-arm-cable-pulldown-1.png'), require('../assets/exercises/artwork/straight-arm-cable-pulldown-2.png'), require('../assets/exercises/artwork/straight-arm-cable-pulldown-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/straight-arm-pulldown/",
  },
  'straight-bar-triceps-pushdown': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/straight-bar-triceps-pushdown-1.png'), require('../assets/exercises/artwork/straight-bar-triceps-pushdown-2.png'), require('../assets/exercises/artwork/straight-bar-triceps-pushdown-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/tricep-pushdown/",
  },
  'sumo-deadlift': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/sumo-deadlift-1.png'), require('../assets/exercises/artwork/sumo-deadlift-2.png'), require('../assets/exercises/artwork/sumo-deadlift-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/sumo-deadlift/",
  },
  't-bar-rows-wide-grip': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/t-bar-rows-wide-grip-1.png'), require('../assets/exercises/artwork/t-bar-rows-wide-grip-2.png'), require('../assets/exercises/artwork/t-bar-rows-wide-grip-3.png')],
    credit: "Bryl Lim and Everkinetic",
    source: "https://bryllim.github.io/workout-guide/exercises/t-bar-row/",
  },
  'trap-bar-deadlift': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/trap-bar-deadlift-1.png'), require('../assets/exercises/artwork/trap-bar-deadlift-2.png'), require('../assets/exercises/artwork/trap-bar-deadlift-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/trap-bar-deadlift/",
  },
  'wide-grip-lat-pulldown': {
    kind: 'workout-guide',
    frames: [require('../assets/exercises/artwork/wide-grip-lat-pulldown-1.png'), require('../assets/exercises/artwork/wide-grip-lat-pulldown-2.png'), require('../assets/exercises/artwork/wide-grip-lat-pulldown-3.png')],
    credit: "Bryl Lim",
    source: "https://bryllim.github.io/workout-guide/exercises/wide-grip-lat-pulldown/",
  },
};
