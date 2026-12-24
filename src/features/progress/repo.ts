import type { Db } from '@/db/types';
import { isMood, type Mood } from '@/features/mood/repo';
import { addDays, daysBetween, type LocalDate } from '@/lib/dates';

export interface Totals {
  actions: number;
  /** Distinct days across all the activities in this summary. */
  activeDays: number;
  practiceSessions: number;
  practiceMinutes: number;
  games: number;
  guidedDays: number;
  urgesRiddenOut: number;
  lessons: number;
}

export async function getTotals(db: Db, from: LocalDate, to: LocalDate): Promise<Totals> {
  const totals = await db.getFirstAsync<Totals>(
    `WITH activity(day, kind, practice_seconds) AS (
       SELECT local_date, 'action', 0 FROM action_logs WHERE deleted_at IS NULL AND status IN ('done', 'tiny')
       UNION ALL SELECT local_date, 'practice', duration_sec FROM practice_sessions WHERE deleted_at IS NULL
       UNION ALL SELECT local_date, 'game', 0 FROM game_sessions WHERE deleted_at IS NULL
       UNION ALL SELECT substr(key, 8), 'guided', 0 FROM local_settings WHERE key GLOB 'guided:*'
       UNION ALL SELECT local_date, 'urge', 0 FROM urge_logs WHERE deleted_at IS NULL AND outcome = 'rode_out'
       UNION ALL SELECT date(completed_at, 'localtime'), 'lesson', 0 FROM lesson_progress WHERE deleted_at IS NULL AND status = 'read'
     )
     SELECT count(DISTINCT day) AS activeDays,
            count(*) FILTER (WHERE kind = 'action') AS actions,
            count(*) FILTER (WHERE kind = 'practice') AS practiceSessions,
            round(total(practice_seconds) / 60) AS practiceMinutes,
            count(*) FILTER (WHERE kind = 'game') AS games,
            count(*) FILTER (WHERE kind = 'guided') AS guidedDays,
            count(*) FILTER (WHERE kind = 'urge') AS urgesRiddenOut,
            count(*) FILTER (WHERE kind = 'lesson') AS lessons
     FROM activity WHERE day BETWEEN ? AND ?`,
    [from, to],
  );
  if (!totals) throw new Error('Missing activity totals');
  return totals;
}

export interface MoodDay {
  date: LocalDate;
  mood: Mood | null;
}

/** One entry per day, including days without a check-in: a gap is shown as a gap, not as a low day. */
export async function getMoodDays(db: Db, from: LocalDate, to: LocalDate): Promise<MoodDay[]> {
  const rows = await db.getAllAsync<{ local_date: string; mood: number }>(
    'SELECT local_date, mood FROM mood_logs WHERE deleted_at IS NULL AND local_date BETWEEN ? AND ? ORDER BY logged_at',
    [from, to],
  );
  const byDate = new Map(rows.flatMap((row) => (isMood(row.mood) ? [[row.local_date, row.mood] as const] : [])));
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => {
    const date = addDays(from, i);
    return { date, mood: byDate.get(date) ?? null };
  });
}

/** Nothing is said about patterns before this many days with a mood. */
export const MIN_DAYS = 14;
const MIN_EACH = 5;
const MIN_GAP = 0.5;
const WINDOW = 90;

export type Pattern = { kind: 'action'; title: string } | { kind: 'practice' } | { kind: 'journal' };

/**
 * Looks for things that often go together with a better mood. It compares days
 * with and without something; it cannot know what caused what, and the screen says so.
 */
export async function findPatterns(db: Db, date: LocalDate): Promise<{ enoughDays: boolean; patterns: Pattern[] }> {
  const from = addDays(date, 1 - WINDOW);
  const moods = new Map((await getMoodDays(db, from, date)).flatMap((day) => (day.mood === null ? [] : [[day.date, day.mood] as const])));
  if (moods.size < MIN_DAYS) return { enoughDays: false, patterns: [] };

  const range = [from, date];
  const logs = await db.getAllAsync<{ title: string; local_date: string }>(
    `SELECT a.title, l.local_date FROM action_logs l JOIN actions a ON a.id = l.action_id
     WHERE l.deleted_at IS NULL AND a.deleted_at IS NULL AND l.status IN ('done', 'tiny') AND l.local_date BETWEEN ? AND ?`,
    range,
  );
  const candidates = new Map<string, { pattern: Pattern; days: Set<string> }>();
  const add = (key: string, pattern: Pattern, day: string) => {
    const item = candidates.get(key) ?? { pattern, days: new Set<string>() };
    item.days.add(day);
    candidates.set(key, item);
  };
  for (const log of logs) add(`action:${log.title}`, { kind: 'action', title: log.title }, log.local_date);
  for (const [kind, table] of [['practice', 'practice_sessions'], ['journal', 'journal_entries']] as const) {
    const days = await db.getAllAsync<{ local_date: string }>(`SELECT DISTINCT local_date FROM ${table} WHERE deleted_at IS NULL AND local_date BETWEEN ? AND ?`, range);
    for (const day of days) add(kind, { kind }, day.local_date);
  }

  const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const found: { pattern: Pattern; gap: number }[] = [];
  for (const { pattern, days } of candidates.values()) {
    const on: number[] = [];
    const off: number[] = [];
    for (const [day, mood] of moods) (days.has(day) ? on : off).push(mood);
    if (on.length < MIN_EACH || off.length < MIN_EACH) continue;
    const gap = average(on) - average(off);
    if (gap >= MIN_GAP) found.push({ pattern, gap });
  }
  return { enoughDays: true, patterns: found.sort((a, b) => b.gap - a.gap).slice(0, 2).map((item) => item.pattern) };
}
