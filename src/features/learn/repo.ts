import { nowIso, type Db } from '@/db/types';
import { newId } from '@/lib/id';

export async function getReadLessonIds(db: Db): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ lesson_id: string }>(
    "SELECT lesson_id FROM lesson_progress WHERE deleted_at IS NULL AND status = 'read'",
    [],
  );
  return new Set(rows.map((row) => row.lesson_id));
}

export async function markLessonRead(db: Db, lessonId: string): Promise<void> {
  if ((await getReadLessonIds(db)).has(lessonId)) return;
  const now = nowIso();
  await db.runAsync(
    "INSERT INTO lesson_progress (id, created_at, updated_at, lesson_id, status, completed_at) VALUES (?, ?, ?, ?, 'read', ?)",
    [newId(), now, now, lessonId, now],
  );
}
