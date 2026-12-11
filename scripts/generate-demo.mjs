import { parseArgs } from 'node:util';

import { trainingDay } from '../src/history.ts';
import { rankHistoryFromWorkouts, rankedDetail, rankWorkout } from '../src/ranking/ranking.ts';

// Keep this prefix compatible with the initial phone demo, so a refresh can replace only demo rows.
const demoPrefix = 'demo-4mo-20261123:';

const lifts = {
  'barbell-squat': [89, 2.5, 5, 0.055],
  'deadlift': [121, 2.5, 4, 0.045],
  'leg-press-machine': [170, 5, 8, 0.04],
  'hamstring-curls': [42, 2.5, 9, 0.03],
  'leg-extension': [47, 2.5, 9, 0.028],
  'incline-dumbbell-press': [27, 2, 7, 0.065],
  'peck-deck-machine': [46, 2.5, 9, 0.035],
  'machine-shoulder-press': [43, 2.5, 7, 0.025],
  'lateral-raise': [11, 1, 12, 0.02],
  'lat-pulldown-machine': [61, 2.5, 7, 0.047],
  't-bar-rows-wide-grip': [63, 2.5, 7, 0.04],
  'preacher-curls-machine': [34, 2.5, 9, 0.035],
  'close-grip-pull-ups': [0, 2.5, 7, 0],
  'dips': [0, 2.5, 9, 0],
};

const groups = [
  ['barbell-squat', 'leg-press-machine', 'hamstring-curls', 'leg-extension', 'dips'],
  ['incline-dumbbell-press', 'machine-shoulder-press', 'peck-deck-machine', 'lateral-raise', 'dips'],
  ['deadlift', 'lat-pulldown-machine', 't-bar-rows-wide-grip', 'preacher-curls-machine', 'close-grip-pull-ups'],
  ['lat-pulldown-machine', 'incline-dumbbell-press', 'machine-shoulder-press', 'preacher-curls-machine', 'close-grip-pull-ups'],
];

function randomFromSeed(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function shiftDay(date, offset) {
  const result = new Date(date);
  result.setDate(result.getDate() + offset);
  return result;
}

function generate(today, seed, months) {
  const random = randomFromSeed(seed);
  const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  const choose = (items) => items[int(0, items.length - 1)];
  function shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
      const other = int(0, index);
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }

  function setsFor(id, week, readiness, primary, short) {
    const [base, increment, preferredReps, improvement] = lifts[id];
    // Gains come in blocks. Small day-to-day swings, lighter weeks, and accumulated fatigue sit on top.
    const offset = Object.keys(lifts).indexOf(id) % 4;
    const block = Math.min(4, Math.floor((week + offset) / 5));
    const target = base * (1 + improvement * block / 4) * (readiness + (random() - 0.5) * 0.022);
    const repsGoal = preferredReps + (short ? 0 : choose([0, 0, 0, -1, 1]));
    const nearerWeight = target / (1 + repsGoal / 30);
    const weight = Math.round(nearerWeight / increment) * increment;
    const estimatedReps = weight > 0 ? Math.round(30 * (target / weight - 1)) : Math.round(repsGoal * readiness);
    const reps = Math.max(3, Math.min(14, estimatedReps));
    const count = short ? int(1, 2) : primary ? int(2, 4) : int(2, 3);
    const sets = [];

    if (weight >= increment * 3 && (primary || random() < 0.25)) {
      sets.push({ weightKg: Math.round(weight * 0.48 / increment) * increment, reps: 7, isWarmup: true });
      if (primary && weight >= 55 && !short) {
        sets.push({ weightKg: Math.round(weight * 0.72 / increment) * increment, reps: 3, isWarmup: true });
      }
    }

    for (let index = 0; index < count; index++) {
      const fatigue = index === 0 ? 0 : index + int(-1, 0);
      const backOff = index === count - 1 && index > 0 && weight > 0 && random() < 0.22;
      const workingWeight = backOff ? Math.max(increment, weight - increment) : weight;
      sets.push({ weightKg: workingWeight, reps: Math.max(2, reps - fatigue + Number(backOff)) });
    }
    return sets;
  }

  const start = months === undefined ? shiftDay(today, -122) : new Date(today);
  if (months !== undefined) {
    start.setDate(1);
    start.setMonth(start.getMonth() - months);
    const lastDay = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    start.setDate(Math.min(today.getDate(), lastDay));
  }
  const workouts = [];
  const trainingDays = new Set();
  let rotation = 0;
  for (let week = 0; shiftDay(start, week * 7) < today; week++) {
    const count = week === 6 ? 0 : week === 12 || week === 16 ? 2 : int(2, 4);
    const offsets = shuffle([0, 1, 2, 3, 4, 5, 6]).slice(0, count).sort((a, b) => a - b);
    for (const offset of offsets) {
      const when = shiftDay(start, week * 7 + offset);
      if (trainingDay(when) >= trainingDay(today)) continue;
      when.setHours(choose([7, 12, 17, 18, 19, 20]), int(0, 59), 0, 0);

      const group = groups[rotation++ % groups.length];
      const light = week === 5 || week === 11 || week === 15 || random() < 0.14;
      const short = random() < 0.15;
      const readiness = light ? 0.88 + random() * 0.09
        : random() < 0.09 ? 1.028 + random() * 0.024 : 0.987 + random() * 0.025;
      const extras = shuffle(group.slice(1)).slice(0, short ? 1 : int(2, 4));
      const ids = [group[0], ...extras];
      if (!short && random() < 0.23) ids.reverse();
      const exercises = ids.map((exerciseId) => ({
        exerciseId,
        sets: setsFor(exerciseId, week, readiness, exerciseId === group[0], short),
      }));
      const setCount = exercises.reduce((total, lift) => total + lift.sets.length, 0);
      const durationSeconds = Math.round(60 * (int(4, 9) + 2.6 * setCount + 1.5 * exercises.length));
      const day = trainingDay(when);
      const workout = {
        id: demoPrefix + day, completedAt: when.toISOString(), trainingDay: day,
        durationSeconds, trainingDayId: 0, programId: 0, exercises,
      };
      const before = rankHistoryFromWorkouts(workouts, day, (item) => item.trainingDay,
        exercises.map(({ exerciseId }) => exerciseId));
      trainingDays.add(day);
      workouts.push({ ...workout, rank: rankedDetail(rankWorkout(workout, before, trainingDays.size, true)) });
    }
  }
  return workouts;
}

const { values } = parseArgs({ options: { today: { type: 'string' }, seed: { type: 'string', default: '73' }, months: { type: 'string' } } });
const date = values.today ? new Date(values.today + 'T12:00:00') : new Date();
const seed = Number(values.seed);
const months = values.months === undefined ? undefined : Number(values.months);
if (!Number.isFinite(date.getTime()) || !Number.isSafeInteger(seed)) throw new Error('Use a valid --today YYYY-MM-DD and integer --seed.');
if (months !== undefined && (!Number.isInteger(months) || months < 1 || months > 12)) throw new Error('Use --months with an integer from 1 to 12.');
console.log(JSON.stringify(generate(date, seed, months)));
