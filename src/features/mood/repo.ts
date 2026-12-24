import { nowIso, type Db } from '@/db/types';
import type { LocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';

export const MOODS = [1, 2, 3, 4, 5] as const;
export type Mood = (typeof MOODS)[number];
export const LOWEST_MOOD: Mood = 1;

export function isMood(value: number): value is Mood {
  return (MOODS as readonly number[]).includes(value);
}

export async function getMoodForDate(db: Db, date: LocalDate): Promise<Mood | null> {
  const row = await db.getFirstAsync<{ mood: number }>(
    'SELECT mood FROM mood_logs WHERE deleted_at IS NULL AND local_date = ? ORDER BY logged_at DESC LIMIT 1',
    [date],
  );
  return row && isMood(row.mood) ? row.mood : null;
}

/** The Today check-in keeps one entry per day; choosing again corrects it. */
export async function saveMoodForDate(db: Db, date: LocalDate, mood: Mood): Promise<void> {
  const now = nowIso();
  const existing = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM mood_logs WHERE deleted_at IS NULL AND local_date = ? ORDER BY logged_at DESC LIMIT 1',
    [date],
  );
  if (existing) {
    await db.runAsync('UPDATE mood_logs SET mood = ?, logged_at = ?, updated_at = ? WHERE id = ?', [mood, now, now, existing.id]);
    return;
  }
  await db.runAsync(
    'INSERT INTO mood_logs (id, created_at, updated_at, logged_at, local_date, mood) VALUES (?, ?, ?, ?, ?, ?)',
    [newId(), now, now, now, date, mood],
  );
}
