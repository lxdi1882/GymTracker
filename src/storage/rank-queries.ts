import { trainingDay } from '../history.ts';
import { bodyweightLiftIds, type ExerciseDayStrength } from '../ranking/strength-rank.ts';
import type { RankHistory } from '../ranking/ranking.ts';
import type { Sqlite } from './sqlite.ts';

const strengthScore = `CASE WHEN e.reps = 1 THEN e.weight_kg
  WHEN e.reps BETWEEN 2 AND 10 THEN e.weight_kg * (1.0 + e.reps / 30.0) END`;

type RankCutoff = Date | { completedAt: string; id: string; day: string };

function cutoff(value: RankCutoff) {
  return value instanceof Date
    ? { day: trainingDay(value), condition: 'completed_at <= ?', params: [value.toISOString()] }
    : { day: value.day, condition: '(completed_at, id) < (?, ?)', params: [value.completedAt, value.id] };
}

export async function readRankHistory(db: Sqlite, before: RankCutoff, exerciseIds?: string[]): Promise<RankHistory[]> {
  const { day: today, condition, params } = cutoff(before);
  const rows = await db.all<Omit<RankHistory, 'otherDays'> & { otherDays: string }>(`
    WITH sessions AS MATERIALIZED (
      SELECT l.exercise_id AS exerciseId, s.training_day AS day, s.completed_at AS completedAt,
        s.id, MAX(CASE WHEN e.weight_kg > 0 THEN ${strengthScore} END) AS score,
        MAX(NULLIF(e.weight_kg, 0)) AS weight
      FROM exercise_logs l
      JOIN workout_sessions s ON s.id = l.session_id
      JOIN set_entries e ON e.session_id = l.session_id AND e.exercise_id = l.exercise_id
      WHERE ${condition} AND e.is_warmup = 0
        ${exerciseIds ? 'AND l.exercise_id IN (SELECT value FROM json_each(?))' : ''}
      GROUP BY l.exercise_id, s.id
    ), daily AS (
      SELECT exerciseId, day, MAX(score) AS score FROM sessions
      WHERE day <> ? AND score > 0 AND score <= 1.7976931348623157e308
      GROUP BY exerciseId, day
    ), board AS (
      SELECT exerciseId, score,
        ROW_NUMBER() OVER (PARTITION BY exerciseId ORDER BY score DESC, day DESC) AS slot
      FROM daily
    ), topDays AS (
      SELECT exerciseId, json_group_array(score) AS otherDays FROM board
      WHERE slot <= 3 GROUP BY exerciseId
    ), recent AS (
      SELECT *,
        ROW_NUMBER() OVER (PARTITION BY exerciseId ORDER BY completedAt DESC, id DESC) AS latest
      FROM sessions
    )
    SELECT r.exerciseId, COALESCE(b.otherDays, '[]') AS otherDays,
      MAX(CASE WHEN r.day = ? AND r.score <= 1.7976931348623157e308 THEN r.score END) AS todayScore,
      MAX(CASE WHEN r.score <= 1.7976931348623157e308 THEN r.score END) AS bestScore,
      MAX(r.weight) AS bestWeight,
      MAX(CASE WHEN r.latest = 1 AND r.score <= 1.7976931348623157e308 THEN r.score END) AS lastScore
    FROM recent r LEFT JOIN topDays b ON b.exerciseId = r.exerciseId
    GROUP BY r.exerciseId, b.otherDays
  `, ...params, ...(exerciseIds ? [JSON.stringify(exerciseIds)] : []), today, today);
  return rows.map((row) => ({ ...row, otherDays: JSON.parse(row.otherDays) as number[] }));
}

export async function readTrainingDays(db: Sqlite, before: RankCutoff) {
  const { day: today, condition, params } = cutoff(before);
  const row = await db.first<{ count: number; today: number }>(`
    SELECT COUNT(DISTINCT training_day) AS count,
      COALESCE(MAX(training_day = ?), 0) AS today
    FROM workout_sessions WHERE training_day <= ? AND ${condition}
  `, today, today, ...params);
  return { count: row?.count ?? 0, hasToday: row?.today === 1 };
}

export async function readExerciseDayStrength(db: Sqlite, through: RankCutoff) {
  const { condition, params } = cutoff(through);
  return db.all<ExerciseDayStrength>(`
    WITH loads AS (
      SELECT s.training_day AS day, e.exercise_id AS exerciseId, e.reps,
        CASE WHEN e.exercise_id IN (SELECT value FROM json_each(?))
          THEN e.weight_kg + e.bodyweight_kg ELSE e.weight_kg END AS loadKg
      FROM workout_sessions s JOIN set_entries e ON e.session_id = s.id
      WHERE ${condition} AND e.is_warmup = 0 AND e.pin_level IS NULL AND e.reps BETWEEN 1 AND 10
    )
    SELECT day, exerciseId, MAX(CASE WHEN reps = 1 THEN loadKg ELSE loadKg * (1.0 + reps / 30.0) END) AS estimateKg
    FROM loads WHERE loadKg > 0 GROUP BY day, exerciseId
  `, JSON.stringify(bodyweightLiftIds), ...params);
}
