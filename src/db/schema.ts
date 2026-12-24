import type { Migration } from './migrate';
import { SYNCED_TABLES } from './syncedTables';

/**
 * Local mirror of the personal tables in section 5 of the build prompt.
 *
 * Conventions:
 * - ids are UUID text made on the device; user_id is NULL while the user is a guest
 * - timestamps are ISO 8601 UTC text; local_date is 'YYYY-MM-DD' in the user's zone
 * - list fields are JSON text; deleted_at marks a soft delete
 * - Circles tables are server-only and are deliberately absent here
 * - the trusted contact and safety plan are device-only and will not be synced
 */
const COMMON = `
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT`;

const V1: Migration = `
CREATE TABLE local_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE profiles (${COMMON},
  display_name TEXT,
  locale TEXT,
  timezone TEXT,
  country TEXT,
  energy_level TEXT CHECK (energy_level IN ('low', 'medium', 'high')),
  reasons TEXT NOT NULL DEFAULT '[]',
  onboarding_done INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE preferences (${COMMON},
  faith_practice TEXT,
  culture_packs TEXT NOT NULL DEFAULT '[]',
  reminder_settings TEXT NOT NULL DEFAULT '{}',
  theme TEXT,
  app_lock TEXT
);

CREATE TABLE visions (${COMMON},
  statement TEXT NOT NULL,
  life_areas TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE year_goals (${COMMON},
  vision_id TEXT REFERENCES visions(id),
  year INTEGER NOT NULL,
  title TEXT NOT NULL,
  why TEXT,
  success_criteria TEXT,
  life_area TEXT,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE month_milestones (${COMMON},
  year_goal_id TEXT NOT NULL REFERENCES year_goals(id),
  month TEXT NOT NULL,
  title TEXT NOT NULL,
  target_value REAL,
  unit TEXT,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE actions (${COMMON},
  milestone_id TEXT REFERENCES month_milestones(id),
  title TEXT NOT NULL,
  tiny_version TEXT,
  duration_min INTEGER,
  time_of_day TEXT,
  repeat_rule TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE action_logs (${COMMON},
  action_id TEXT NOT NULL REFERENCES actions(id),
  local_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('done', 'tiny', 'moved', 'let_go')),
  note TEXT,
  UNIQUE (action_id, local_date)
);
CREATE INDEX action_logs_user_date ON action_logs (user_id, local_date);

CREATE TABLE reviews (${COMMON},
  period_type TEXT NOT NULL CHECK (period_type IN ('day', 'month', 'year')),
  period_start TEXT NOT NULL,
  worked TEXT,
  hard TEXT,
  change TEXT
);

CREATE TABLE mood_logs (${COMMON},
  logged_at TEXT NOT NULL,
  local_date TEXT NOT NULL,
  mood INTEGER NOT NULL CHECK (mood BETWEEN 1 AND 5),
  energy INTEGER CHECK (energy BETWEEN 1 AND 5),
  tags TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX mood_logs_user_date ON mood_logs (user_id, local_date);

CREATE TABLE journal_entries (${COMMON},
  local_date TEXT NOT NULL,
  body TEXT NOT NULL,
  prompt_id TEXT,
  tags TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX journal_entries_user_date ON journal_entries (user_id, local_date);

CREATE TABLE gratitude_notes (${COMMON},
  local_date TEXT NOT NULL,
  body TEXT NOT NULL
);
CREATE INDEX gratitude_notes_user_date ON gratitude_notes (user_id, local_date);

CREATE TABLE recovery_goals (${COMMON},
  type TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('reduce', 'quit')),
  reasons TEXT NOT NULL DEFAULT '[]',
  triggers TEXT NOT NULL DEFAULT '[]',
  replacements TEXT NOT NULL DEFAULT '[]',
  start_date TEXT NOT NULL
);

CREATE TABLE urge_logs (${COMMON},
  recovery_goal_id TEXT NOT NULL REFERENCES recovery_goals(id),
  local_date TEXT NOT NULL,
  intensity INTEGER NOT NULL CHECK (intensity BETWEEN 1 AND 10),
  trigger TEXT,
  helped_by TEXT,
  outcome TEXT
);
CREATE INDEX urge_logs_user_date ON urge_logs (user_id, local_date);

CREATE TABLE practice_sessions (${COMMON},
  type TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  local_date TEXT NOT NULL
);
CREATE INDEX practice_sessions_user_date ON practice_sessions (user_id, local_date);

CREATE TABLE game_sessions (${COMMON},
  game TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  local_date TEXT NOT NULL,
  result TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX game_sessions_user_date ON game_sessions (user_id, local_date);

CREATE TABLE lesson_progress (${COMMON},
  lesson_id TEXT NOT NULL,
  status TEXT NOT NULL,
  completed_at TEXT
);
`;

/** A 'moved' log says which day the action was moved to, so it shows up there once. */
const V2: Migration = `
ALTER TABLE action_logs ADD COLUMN moved_to TEXT;
CREATE INDEX action_logs_moved_to ON action_logs (moved_to);
`;

/**
 * Phases 4 and 5: personal words for a practice, what a habit used to cost in
 * time and money, and hand-entered screen time.
 */
const V3: Migration = `
CREATE TABLE intentions (${COMMON},
  body TEXT NOT NULL
);

ALTER TABLE recovery_goals ADD COLUMN name TEXT;
ALTER TABLE recovery_goals ADD COLUMN daily_minutes INTEGER;
ALTER TABLE recovery_goals ADD COLUMN daily_cost REAL;
ALTER TABLE recovery_goals ADD COLUMN active INTEGER NOT NULL DEFAULT 1;

CREATE TABLE usage_logs (${COMMON},
  recovery_goal_id TEXT NOT NULL REFERENCES recovery_goals(id),
  local_date TEXT NOT NULL,
  minutes INTEGER NOT NULL CHECK (minutes BETWEEN 0 AND 1440),
  UNIQUE (recovery_goal_id, local_date)
);
CREATE INDEX usage_logs_user_date ON usage_logs (user_id, local_date);

-- Every detail of an urge is optional, so intensity may be empty.
CREATE TABLE urge_logs_new (${COMMON},
  recovery_goal_id TEXT NOT NULL REFERENCES recovery_goals(id),
  local_date TEXT NOT NULL,
  intensity INTEGER CHECK (intensity BETWEEN 1 AND 10),
  trigger TEXT,
  helped_by TEXT,
  outcome TEXT
);
INSERT INTO urge_logs_new (id, user_id, created_at, updated_at, deleted_at, recovery_goal_id, local_date, intensity, trigger, helped_by, outcome)
  SELECT id, user_id, created_at, updated_at, deleted_at, recovery_goal_id, local_date, intensity, trigger, helped_by, outcome FROM urge_logs;
DROP TABLE urge_logs;
ALTER TABLE urge_logs_new RENAME TO urge_logs;
CREATE INDEX urge_logs_user_date ON urge_logs (user_id, local_date);
`;

/**
 * Backup. Every change to a synced table puts the row in sync_queue; the queue
 * fills up for guests too, so signing in later backs up everything.
 * (OR IGNORE would not work in these triggers: an upsert that fires them overrides it.)
 * sync_base remembers the version of a journal entry both sides last agreed on.
 */
const V4: Migration = `
ALTER TABLE journal_entries ADD COLUMN mood INTEGER CHECK (mood BETWEEN 1 AND 5);

CREATE TABLE sync_queue (table_name TEXT NOT NULL, row_id TEXT NOT NULL, PRIMARY KEY (table_name, row_id));
CREATE TABLE sync_base (row_id TEXT PRIMARY KEY NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE sync_state (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
${SYNCED_TABLES.map(
  ({ name }) => `
CREATE TRIGGER ${name}_queue_insert AFTER INSERT ON ${name} BEGIN
  INSERT INTO sync_queue (table_name, row_id) SELECT '${name}', NEW.id
    WHERE NOT EXISTS (SELECT 1 FROM sync_queue WHERE table_name = '${name}' AND row_id = NEW.id);
END;
CREATE TRIGGER ${name}_queue_update AFTER UPDATE ON ${name} BEGIN
  INSERT INTO sync_queue (table_name, row_id) SELECT '${name}', NEW.id
    WHERE NOT EXISTS (SELECT 1 FROM sync_queue WHERE table_name = '${name}' AND row_id = NEW.id);
END;
INSERT INTO sync_queue (table_name, row_id) SELECT '${name}', id FROM ${name};`,
).join('\n')}
`;

/** Append new migrations; never edit one that has shipped. */
export const migrations: readonly Migration[] = [V1, V2, V3, V4];
