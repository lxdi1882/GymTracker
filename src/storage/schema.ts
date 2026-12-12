import { addedExercises, exerciseName, exercises } from '../exercises.ts';
import { inTransaction, type Sqlite } from './sqlite.ts';

const plannerLiftIds = new Set(['barbell-bench-press', 'cable-crunch', 'hanging-knee-raise', 'standing-calf-raise', 'reverse-pec-deck', 'romanian-deadlift']);

const schema = `
  CREATE TABLE exercises (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    muscle_group TEXT NOT NULL,
    sub_target TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1))
  );

  CREATE TABLE workout_sessions (
    id TEXT PRIMARY KEY NOT NULL,
    completed_at TEXT NOT NULL,
    training_day TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds >= 0),
    program_id INTEGER NOT NULL DEFAULT 0,
    training_day_id INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX workout_history_idx ON workout_sessions (completed_at DESC, id DESC);
  CREATE INDEX workout_training_day_idx ON workout_sessions (training_day);

  CREATE TABLE exercise_logs (
    session_id TEXT NOT NULL REFERENCES workout_sessions (id) ON DELETE CASCADE,
    exercise_id TEXT NOT NULL REFERENCES exercises (id) ON DELETE RESTRICT,
    position INTEGER NOT NULL CHECK (position >= 0),
    PRIMARY KEY (session_id, exercise_id)
  ) WITHOUT ROWID;

  CREATE INDEX exercise_usage_idx ON exercise_logs (exercise_id, session_id);

  CREATE TABLE set_entries (
    session_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL CHECK (position >= 0),
    reps INTEGER NOT NULL CHECK (reps BETWEEN 1 AND 9007199254740991),
    weight_kg REAL NOT NULL CHECK (weight_kg BETWEEN 0 AND 1.7976931348623157e308),
    PRIMARY KEY (session_id, exercise_id, position),
    FOREIGN KEY (session_id, exercise_id)
      REFERENCES exercise_logs (session_id, exercise_id) ON DELETE CASCADE
  ) WITHOUT ROWID;

  CREATE TABLE draft_workout (
    slot INTEGER PRIMARY KEY CHECK (slot = 1),
    id TEXT NOT NULL DEFAULT (lower(hex(randomblob(16)))),
    exercises TEXT NOT NULL CHECK (json_valid(exercises)),
    elapsed_before_ms INTEGER NOT NULL DEFAULT 0 CHECK (elapsed_before_ms >= 0),
    running_since_ms INTEGER
  );

  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
`;

export const insertExerciseLogs = `
  INSERT INTO exercise_logs (session_id, exercise_id, position)
  SELECT ?, json_extract(value, '$.exerciseId'), key FROM json_each(?)
`;

export const insertSetEntries = `
  INSERT INTO set_entries (session_id, exercise_id, position, reps, weight_kg, is_warmup, logged_at_ms, bodyweight_kg, routine_slot, pin_level)
  SELECT ?, json_extract(exercise.value, '$.exerciseId'), sets.key,
         json_extract(sets.value, '$.reps'), json_extract(sets.value, '$.weightKg'),
         COALESCE(json_extract(sets.value, '$.isWarmup'), 0), json_extract(sets.value, '$.loggedAtMs'), json_extract(sets.value, '$.bodyweightKg'), json_extract(sets.value, '$.routineSlot'), json_extract(sets.value, '$.pinLevel')
  FROM json_each(?) AS exercise, json_each(exercise.value, '$.sets') AS sets
`;

const migratePhoneLog = `
  INSERT OR IGNORE INTO exercises (id, name, muscle_group, sub_target)
  SELECT DISTINCT json_extract(exercise.value, '$.exerciseId'),
         json_extract(exercise.value, '$.exerciseId'), '', ''
  FROM workouts, json_each(workouts.exercises) AS exercise;

  INSERT INTO workout_sessions (id, completed_at, training_day, duration_seconds)
  SELECT id, completedAt, date(completedAt, 'localtime'), 0
  FROM workouts WHERE completedAt IS NOT NULL;

  INSERT INTO exercise_logs (session_id, exercise_id, position)
  SELECT workouts.id, json_extract(exercise.value, '$.exerciseId'), exercise.key
  FROM workouts, json_each(workouts.exercises) AS exercise WHERE completedAt IS NOT NULL;

  INSERT INTO set_entries (session_id, exercise_id, position, reps, weight_kg)
  SELECT workouts.id, json_extract(exercise.value, '$.exerciseId'), sets.key,
         json_extract(sets.value, '$.reps'), json_extract(sets.value, '$.weightKg')
  FROM workouts, json_each(workouts.exercises) AS exercise,
       json_each(exercise.value, '$.sets') AS sets WHERE completedAt IS NOT NULL;

  INSERT INTO draft_workout (slot, id, exercises)
  SELECT 1, id, exercises FROM workouts WHERE draftSlot = 1 AND json_array_length(exercises) > 0;
`;

async function addWorkoutCheckInColumns(db: Sqlite) {
  const columns = await db.all<{ name: string }>('PRAGMA table_info(workout_sessions)');
  for (const column of ['sleep_rating', 'energy_rating']) {
    if (!columns.some(({ name }) => name === column)) {
      await db.exec(`ALTER TABLE workout_sessions ADD COLUMN ${column} INTEGER
        CHECK (${column} IS NULL OR (typeof(${column}) = 'integer' AND ${column} BETWEEN 1 AND 5));`);
    }
  }
  if (!columns.some(({ name }) => name === 'light_day')) {
    await db.exec('ALTER TABLE workout_sessions ADD COLUMN light_day INTEGER NOT NULL DEFAULT 0 CHECK (light_day IN (0, 1));');
  }
  await db.exec('PRAGMA user_version = 14;');
}

export async function initialize(db: Sqlite) {
  await db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');

  // Keep the previous table intact. The schema version makes the backfill one-time.
  await inTransaction(db, async () => {
    const version = await db.first<{ user_version: number }>('PRAGMA user_version');
    if (version?.user_version === 14) return;
    if (version?.user_version === 13) {
      await addWorkoutCheckInColumns(db);
      return;
    }
    if (!version || ![0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(version.user_version)) {
      throw new Error('Unsupported gym tracker database version.');
    }

    if (version.user_version === 0) {
      await db.exec(schema);
      await db.run(`
        INSERT INTO exercises (id, name, muscle_group, sub_target, is_default)
        SELECT json_extract(value, '$.id'), json_extract(value, '$.name'),
          json_extract(value, '$.muscleGroup'), json_extract(value, '$.subTarget'), 1
        FROM json_each(?)
      `, JSON.stringify(exercises));

      const previous = await db.first("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'workouts'");
      if (previous) await db.exec(migratePhoneLog);

    }
    if (version.user_version < 2) {
      await db.exec(`
        ALTER TABLE set_entries ADD COLUMN is_warmup INTEGER NOT NULL DEFAULT 0 CHECK (is_warmup IN (0, 1));
      `);
    }

    if (version.user_version === 3) {
      await db.exec('ALTER TABLE workout_rank_results RENAME TO previous_rank_results;');
    }

    await db.exec(`
      CREATE TABLE IF NOT EXISTS workout_rank_results (
        session_id TEXT PRIMARY KEY NOT NULL REFERENCES workout_sessions (id) ON DELETE CASCADE,
        grade TEXT NOT NULL CHECK (grade IN ('C', 'B', 'A', 'A+', 'S', 'SS', 'SS+')),
        pp_gain REAL NOT NULL CHECK (pp_gain >= 0),
        record_count INTEGER NOT NULL CHECK (record_count >= 0),
        detail TEXT NOT NULL CHECK (json_valid(detail))
      ) WITHOUT ROWID;
    `);
    if (version.user_version === 3) {
      await db.exec(`
        INSERT INTO workout_rank_results (session_id, grade, pp_gain, record_count, detail)
        SELECT session_id, grade, pp_gain, record_count, detail FROM previous_rank_results;
        DROP TABLE previous_rank_results;
      `);
    }
    await db.exec(`
      CREATE TABLE IF NOT EXISTS workout_split_labels (
        session_id TEXT PRIMARY KEY NOT NULL REFERENCES workout_sessions (id) ON DELETE CASCADE,
        split TEXT NOT NULL CHECK (split IN ('upper', 'push', 'pull', 'torso', 'arms', 'legs', 'full-body'))
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS workout_split_idx ON workout_split_labels (split, session_id);
    `);
    if (version.user_version > 0 && version.user_version < 8) {
      await db.run(`
        INSERT OR IGNORE INTO exercises (id, name, muscle_group, sub_target, is_default)
        SELECT json_extract(value, '$.id'), json_extract(value, '$.name'),
          json_extract(value, '$.muscleGroup'), json_extract(value, '$.subTarget'), 1
        FROM json_each(?)
      `, JSON.stringify(exercises.filter(({ id }) => plannerLiftIds.has(id))));
    }
    const columns = await db.all<{ name: string }>('PRAGMA table_info(set_entries)');
    if (!columns.some(({ name }) => name === 'logged_at_ms')) {
      await db.exec('ALTER TABLE set_entries ADD COLUMN logged_at_ms INTEGER CHECK (logged_at_ms >= 0);');
    }
    if (!columns.some(({ name }) => name === 'bodyweight_kg')) {
      await db.exec('ALTER TABLE set_entries ADD COLUMN bodyweight_kg REAL CHECK (bodyweight_kg > 0);');
    }
    await db.exec(`
      CREATE TABLE IF NOT EXISTS workout_routine_details (
        session_id TEXT PRIMARY KEY REFERENCES workout_sessions (id) ON DELETE CASCADE,
        routine_id TEXT, routine_name TEXT, note TEXT
      ) WITHOUT ROWID;
    `);
    if (version.user_version > 0) {
      await db.run(`
        INSERT OR IGNORE INTO exercises (id, name, muscle_group, sub_target, is_default)
        SELECT json_extract(value, '$.id'), json_extract(value, '$.name'),
          json_extract(value, '$.muscleGroup'), json_extract(value, '$.subTarget'), 1
        FROM json_each(?)
      `, JSON.stringify(addedExercises));

      const wideRowName = exerciseName('seated-cable-row');
      await db.run(`
        UPDATE OR IGNORE exercises SET name = ? WHERE id = 'seated-cable-row' AND is_default = 1
      `, wideRowName);
      await db.run(`
        UPDATE OR IGNORE exercises SET name = ? || substr(name, instr(name, ' · '))
        WHERE id GLOB 'machine-variant/seated-cable-row/*' AND name GLOB 'Seated Cable Row · *'
      `, wideRowName);
    }
    if (!columns.some(({ name }) => name === 'routine_slot')) {
      await db.exec('ALTER TABLE set_entries ADD COLUMN routine_slot INTEGER CHECK (routine_slot >= 0);');
    }
    if (!columns.some(({ name }) => name === 'pin_level')) {
      await db.exec("ALTER TABLE set_entries ADD COLUMN pin_level INTEGER CHECK (pin_level IS NULL OR (typeof(pin_level) = 'integer' AND pin_level BETWEEN 1 AND 9007199254740991 AND weight_kg = 0));");
    }
    await db.exec(`
      CREATE TABLE IF NOT EXISTS workout_assessments (
        session_id TEXT PRIMARY KEY REFERENCES workout_sessions (id) ON DELETE CASCADE,
        detail TEXT NOT NULL CHECK (json_valid(detail))
      ) WITHOUT ROWID;
    `);
    await addWorkoutCheckInColumns(db);
  });
}
