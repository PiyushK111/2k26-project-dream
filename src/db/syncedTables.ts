export interface SyncedTable {
  name: string;
  /** Columns besides id, created_at, updated_at and deleted_at. */
  columns: readonly string[];
  /** JSON text here, jsonb on the server. */
  json?: readonly string[];
  /** 0 or 1 here, boolean on the server. */
  bool?: readonly string[];
  /** Instants, which the server returns in its own format. */
  time?: readonly string[];
  /** Two rows with the same values here are the same thing, even if made on two phones. Empty: one row per person. */
  natural?: readonly string[];
}

/** Parents come before the tables that point at them. The trusted contact and safety plan are not here. */
export const SYNCED_TABLES: readonly SyncedTable[] = [
  {
    name: 'profiles',
    columns: ['display_name', 'locale', 'timezone', 'country', 'energy_level', 'reasons', 'onboarding_done'],
    json: ['reasons'],
    bool: ['onboarding_done'],
    natural: [],
  },
  {
    name: 'preferences',
    columns: ['faith_practice', 'culture_packs', 'reminder_settings', 'theme', 'app_lock'],
    json: ['culture_packs', 'reminder_settings'],
    natural: [],
  },
  { name: 'visions', columns: ['statement', 'life_areas'], json: ['life_areas'] },
  { name: 'year_goals', columns: ['vision_id', 'year', 'title', 'why', 'success_criteria', 'life_area', 'status'] },
  { name: 'month_milestones', columns: ['year_goal_id', 'month', 'title', 'target_value', 'unit', 'status'] },
  {
    name: 'actions',
    columns: ['milestone_id', 'title', 'tiny_version', 'duration_min', 'time_of_day', 'repeat_rule', 'active'],
    bool: ['active'],
  },
  { name: 'action_logs', columns: ['action_id', 'local_date', 'status', 'note', 'moved_to'], natural: ['action_id', 'local_date'] },
  { name: 'reviews', columns: ['period_type', 'period_start', 'worked', 'hard', 'change'], natural: ['period_type', 'period_start'] },
  { name: 'mood_logs', columns: ['logged_at', 'local_date', 'mood', 'energy', 'tags'], json: ['tags'], time: ['logged_at'] },
  { name: 'journal_entries', columns: ['local_date', 'body', 'prompt_id', 'tags', 'mood'], json: ['tags'] },
  { name: 'gratitude_notes', columns: ['local_date', 'body'] },
  { name: 'intentions', columns: ['body'] },
  {
    name: 'recovery_goals',
    columns: ['type', 'name', 'mode', 'reasons', 'triggers', 'replacements', 'start_date', 'daily_minutes', 'daily_cost', 'active'],
    json: ['reasons', 'triggers', 'replacements'],
    bool: ['active'],
  },
  { name: 'urge_logs', columns: ['recovery_goal_id', 'local_date', 'intensity', 'trigger', 'helped_by', 'outcome'] },
  { name: 'usage_logs', columns: ['recovery_goal_id', 'local_date', 'minutes'], natural: ['recovery_goal_id', 'local_date'] },
  { name: 'practice_sessions', columns: ['type', 'duration_sec', 'local_date'] },
  { name: 'game_sessions', columns: ['game', 'duration_sec', 'local_date', 'result'], json: ['result'] },
  { name: 'lesson_progress', columns: ['lesson_id', 'status', 'completed_at'], time: ['completed_at'], natural: ['lesson_id'] },
];
