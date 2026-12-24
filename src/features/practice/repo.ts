import { nowIso, type Db } from '@/db/types';
import { today, type LocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';

export async function recordPractice(db: Db, type: string, durationSec: number): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    'INSERT INTO practice_sessions (id, created_at, updated_at, type, duration_sec, local_date) VALUES (?, ?, ?, ?, ?, ?)',
    [newId(), now, now, type, Math.round(durationSec), today()],
  );
}

export async function recordGame(db: Db, game: string, durationSec: number, result: Record<string, number>): Promise<void> {
  const now = nowIso();
  await db.runAsync(
    'INSERT INTO game_sessions (id, created_at, updated_at, game, duration_sec, local_date, result) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [newId(), now, now, game, Math.round(durationSec), today(), JSON.stringify(result)],
  );
}

export interface Note {
  id: string;
  date: LocalDate;
  body: string;
}

export async function listGratitude(db: Db): Promise<Note[]> {
  return db.getAllAsync<Note>(
    'SELECT id, local_date AS date, body FROM gratitude_notes WHERE deleted_at IS NULL ORDER BY created_at DESC',
    [],
  );
}

export async function addGratitude(db: Db, body: string): Promise<void> {
  const now = nowIso();
  await db.runAsync('INSERT INTO gratitude_notes (id, created_at, updated_at, local_date, body) VALUES (?, ?, ?, ?, ?)', [
    newId(),
    now,
    now,
    today(),
    body.trim(),
  ]);
}

export async function removeGratitude(db: Db, id: string): Promise<void> {
  const now = nowIso();
  await db.runAsync("UPDATE gratitude_notes SET body = '', deleted_at = ?, updated_at = ? WHERE id = ?", [now, now, id]);
}

export async function listIntentions(db: Db): Promise<{ id: string; body: string }[]> {
  return db.getAllAsync('SELECT id, body FROM intentions WHERE deleted_at IS NULL ORDER BY created_at', []);
}

export async function addIntention(db: Db, body: string): Promise<void> {
  const now = nowIso();
  await db.runAsync('INSERT INTO intentions (id, created_at, updated_at, body) VALUES (?, ?, ?, ?)', [newId(), now, now, body.trim()]);
}

export async function removeIntention(db: Db, id: string): Promise<void> {
  const now = nowIso();
  await db.runAsync("UPDATE intentions SET body = '', deleted_at = ?, updated_at = ? WHERE id = ?", [now, now, id]);
}
