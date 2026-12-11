import { estimateStrength } from '../progression.ts';
import { sameWorkoutSets, type Workout, type WorkoutExercise, type WorkoutSet } from '../workout.ts';

const slotWeights = [1, 0.75, 0.5];
const daysPerLevel = 5;
const scoreTolerance = 1e-9;

export type RankHistory = {
  exerciseId: string;
  otherDays: number[];
  todayScore: number | null;
  bestScore: number | null;
  bestWeight: number | null;
  lastScore: number | null;
};

export type LiftResult = {
  exerciseId: string;
  workingSets: number;
  bestSet: WorkoutSet | null;
  score: number | null;
  ppGain: number;
  board: number[];
  firstScore: boolean;
  strengthPR: boolean;
  weightPR: WorkoutSet | null;
  lastSession: 'better' | 'matched' | null;
};

export type TrainingLevel = { level: number; days: number; daysToNext: number };
export type CareerRank = { pp: number; training: TrainingLevel };
export type SessionGrade = 'C' | 'B' | 'A' | 'A+' | 'S' | 'SS' | 'SS+';
export type RankedWorkout = {
  workout: Workout;
  lifts: LiftResult[];
  grade: SessionGrade;
  ppGain: number;
  workingSets: number;
  training: TrainingLevel;
  newTrainingDay: boolean;
};

export type FinishedRankedWorkout = RankedWorkout & { careerPpBefore: number };

export type RankedSummary = Pick<RankedWorkout, 'grade' | 'ppGain'> & { recordCount: number };
export type RankedDetail = Pick<RankedWorkout, 'lifts' | 'workingSets' | 'training' | 'newTrainingDay'> & RankedSummary;

export function rankedDetail({ grade, ppGain, lifts, workingSets, training, newTrainingDay }: RankedWorkout): RankedDetail {
  const recordCount = lifts.reduce((count, lift) => count + Number(lift.strengthPR) + Number(!!lift.weightPR), 0);
  return { grade, ppGain, recordCount, lifts, workingSets, training, newTrainingDay };
}

export function rankedSummary({ grade, ppGain, recordCount }: RankedDetail): RankedSummary {
  return { grade, ppGain, recordCount };
}

export function trainingLevel(totalDays: number): TrainingLevel {
  const days = totalDays % daysPerLevel;
  return { level: 1 + Math.floor(totalDays / daysPerLevel), days, daysToNext: daysPerLevel - days };
}

export function rankBoard(scores: number[]) {
  return scores.filter((score) => score > 0 && Number.isFinite(score))
    .sort((left, right) => right - left).slice(0, slotWeights.length);
}

function scoreBoard(scores: number[]) {
  return scores.reduce((total, score, index) => total + score * slotWeights[index], 0);
}

export function careerRank(history: RankHistory[], trainingDays: number): CareerRank {
  const pp = history.reduce((total, lift) => total + scoreBoard(rankBoard([...lift.otherDays, lift.todayScore ?? 0])), 0);
  return { pp, training: trainingLevel(trainingDays) };
}

function workingSetSummary(exercise: WorkoutExercise) {
  const working = exercise.sets.filter((set) => !set.isWarmup);
  let bestSet: WorkoutSet | null = null;
  let bestScore: number | null = null;
  let heaviest: WorkoutSet | null = null;
  for (const set of working) {
    const score = estimateStrength(set);
    if (heaviest === null || set.weightKg > heaviest.weightKg) heaviest = set;
    if (score !== null && Number.isFinite(score)) {
      if (bestScore === null || score > bestScore) {
        bestScore = score;
        bestSet = set;
      }
    } else if (bestScore === null && (
      bestSet === null || set.weightKg > bestSet.weightKg || (set.weightKg === bestSet.weightKg && set.reps > bestSet.reps)
    )) {
      bestSet = set;
    }
  }
  return { workingSets: working.length, bestSet, score: bestScore, heaviest };
}

export function rankLift(exercise: WorkoutExercise, history?: RankHistory): LiftResult {
  const { workingSets, bestSet, score, heaviest } = workingSetSummary(exercise);
  const otherDays = history?.otherDays ?? [];
  const todayScore = history?.todayScore ?? 0;
  const before = rankBoard([...otherDays, todayScore]);
  const board = rankBoard([...otherDays, Math.max(todayScore, score ?? 0)]);
  const gain = board.reduce((total, value, index) => total + (value - (before[index] ?? 0)) * slotWeights[index], 0);
  const previous = history?.lastScore;
  const difference = score !== null && previous != null ? score - previous : null;
  const lastSession = difference === null ? null : difference > scoreTolerance ? 'better'
    : Math.abs(difference) <= scoreTolerance ? 'matched' : null;
  return {
    exerciseId: exercise.exerciseId,
    workingSets, bestSet, score, board, lastSession,
    ppGain: gain > scoreTolerance ? gain : 0,
    firstScore: score !== null && history?.bestScore == null,
    strengthPR: score !== null && history?.bestScore != null && score - history.bestScore > scoreTolerance,
    weightPR: heaviest && history?.bestWeight != null && history.bestWeight > 0 && heaviest.weightKg > history.bestWeight ? heaviest : null,
  };
}

function gradeSession(lifts: LiftResult[], previous: Map<string, RankHistory>): SessionGrade {
  let recordGrade: 'S' | 'SS' | 'SS+' | null = null;
  const comparisons: number[] = [];
  for (const lift of lifts) {
    const history = previous.get(lift.exerciseId);
    if (lift.score !== null && history?.lastScore && history.lastScore > 0) {
      comparisons.push((lift.score - history.lastScore) / history.lastScore);
    }
    if (!lift.strengthPR && !lift.weightPR) continue;
    recordGrade ??= 'S';
    if (!lift.strengthPR || lift.score === null || !history?.bestScore || history.otherDays.length < 3) continue;
    const gain = (lift.score - history.bestScore) / history.bestScore;
    if (gain >= 0.05 - scoreTolerance) return 'SS+';
    if (gain >= 0.025 - scoreTolerance) recordGrade = 'SS';
  }
  if (recordGrade) return recordGrade;
  if (!comparisons.length) return 'C';

  // Only compare lifts actually trained. A median resists one outlier in a freestyle session.
  comparisons.sort((a, b) => a - b);
  const middle = Math.floor(comparisons.length / 2);
  const median = comparisons.length % 2 ? comparisons[middle] : (comparisons[middle - 1] + comparisons[middle]) / 2;
  if (median >= 0.02 - scoreTolerance) return 'A';
  return median >= -0.02 - scoreTolerance ? 'B' : 'C';
}

export function rankWorkout(workout: Workout, history: RankHistory[], totalDays: number, newTrainingDay: boolean): RankedWorkout {
  const past = new Map(history.map((lift) => [lift.exerciseId, lift]));
  const lifts = workout.exercises.map((exercise) => rankLift(exercise, past.get(exercise.exerciseId)));
  const workingSets = lifts.reduce((total, lift) => total + lift.workingSets, 0);
  const ppGain = lifts.reduce((total, lift) => total + lift.ppGain, 0);
  return { workout, lifts, grade: gradeSession(lifts, past), ppGain, workingSets,
    training: trainingLevel(totalDays), newTrainingDay };
}

export function rankHistoryFromWorkouts(
  workouts: Workout[], today: string, dayForWorkout: (workout: Workout) => string, exerciseIds?: string[],
): RankHistory[] {
  const summaries = new Map<string, { history: RankHistory; days: Map<string, number>; latest: Workout }>();
  const allowed = exerciseIds ? new Set(exerciseIds) : null;
  for (const workout of workouts) {
    const day = dayForWorkout(workout);
    for (const exercise of workout.exercises) {
      const { exerciseId } = exercise;
      if (allowed && !allowed.has(exerciseId)) continue;
      const { score, heaviest, workingSets } = workingSetSummary(exercise);
      if (!workingSets) continue;
      let item = summaries.get(exerciseId);
      if (!item) {
        item = {
          history: { exerciseId, otherDays: [], todayScore: null, bestScore: null, bestWeight: null, lastScore: score },
          days: new Map(), latest: workout,
        };
        summaries.set(exerciseId, item);
      }
      const { history, days, latest } = item;
      if (workout.completedAt > latest.completedAt || (workout.completedAt === latest.completedAt && workout.id > latest.id)) {
        item.latest = workout;
        history.lastScore = score;
      }
      if (heaviest && heaviest.weightKg > (history.bestWeight ?? 0)) history.bestWeight = heaviest.weightKg;
      if (score === null) continue;
      if (score > (history.bestScore ?? 0)) history.bestScore = score;
      if (day === today) {
        history.todayScore = Math.max(history.todayScore ?? 0, score);
      } else {
        days.set(day, Math.max(days.get(day) ?? 0, score));
      }
    }
  }
  return [...summaries.values()].map(({ history, days }) => ({ ...history, otherDays: rankBoard([...days.values()]) }));
}

const pointsFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export function formatPoints(value: number) {
  return value > 0 && value < 0.05 ? '<0.1' : pointsFormat.format(value);
}

export function gainLabel(gain: number) {
  return gain < 0.05 ? 'Less than 0.1 PP' : `+${formatPoints(gain)} PP`;
}

export function recordsLabel({ strengthPR, weightPR }: LiftResult) {
  if (strengthPR && weightPR) return 'Strength + weight PR';
  if (strengthPR) return 'Strength PR';
  if (weightPR) return 'Weight PR';
  return null;
}

type ReplayLift = {
  daily: Map<string, number>;
  leaders: { day: string; score: number }[];
  lastScore: number | null;
  bestWeight: number | null;
};

export function createRankReplay() {
  const seenDays = new Set<string>();
  const lifts = new Map<string, ReplayLift>();

  return function replay(workout: Workout, day: string, scoreWorkout: boolean) {
    const newTrainingDay = !seenDays.has(day);
    seenDays.add(day);
    const history: RankHistory[] = [];
    for (const exercise of workout.exercises) {
      const { exerciseId } = exercise;
      let entry = lifts.get(exerciseId);
      if (entry && scoreWorkout) history.push({
        exerciseId,
        todayScore: entry.daily.get(day) ?? null,
        otherDays: entry.leaders.filter((point) => point.day !== day).slice(0, slotWeights.length).map(({ score }) => score),
        bestScore: entry.leaders[0]?.score ?? null,
        lastScore: entry.lastScore,
        bestWeight: entry.bestWeight,
      });

      const { heaviest, workingSets, score } = workingSetSummary(exercise);
      if (!workingSets) continue;
      if (!entry) {
        entry = { daily: new Map(), leaders: [], bestWeight: null, lastScore: null };
        lifts.set(exerciseId, entry);
      }
      entry.lastScore = score;
      if (heaviest && heaviest.weightKg > (entry.bestWeight ?? 0)) entry.bestWeight = heaviest.weightKg;
      if (score !== null && score > (entry.daily.get(day) ?? 0)) {
        entry.daily.set(day, score);
        // Keep one extra leader so excluding the current day still leaves three slots.
        entry.leaders = [...entry.leaders.filter((point) => point.day !== day), { day, score }]
          .sort((left, right) => right.score - left.score).slice(0, slotWeights.length + 1);
      }
    }
    return {
      newTrainingDay,
      training: trainingLevel(seenDays.size),
      ranked: scoreWorkout ? rankedDetail(rankWorkout(workout, history, seenDays.size, newTrainingDay)) : undefined,
    };
  };
}

export function compareWorkoutOrder(left: Pick<Workout, 'completedAt' | 'id'>, right: Pick<Workout, 'completedAt' | 'id'>) {
  if (left.completedAt !== right.completedAt) return left.completedAt < right.completedAt ? -1 : 1;
  return left.id === right.id ? 0 : left.id < right.id ? -1 : 1;
}

export function correctedLiftIds(before: WorkoutExercise[], after: WorkoutExercise[]) {
  const lifts = new Map<string, WorkoutSet[]>(after.map(({ exerciseId, sets }) => [exerciseId, sets]));
  const changed = new Set<string>();
  for (const { exerciseId, sets } of before) {
    const replacement = lifts.get(exerciseId);
    if (!replacement || !sameWorkoutSets(sets, replacement)) changed.add(exerciseId);
    lifts.delete(exerciseId);
  }
  for (const exerciseId of lifts.keys()) changed.add(exerciseId);
  return changed;
}
