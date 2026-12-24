import { nowIso, parseList, type Db } from '@/db/types';
import { isMood, type Mood } from '@/features/mood/repo';
import type { LocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';

export const PROMPTS = ['small', 'heavy', 'body', 'thanks', 'person', 'need', 'proud', 'letter'] as const;
export type PromptId = (typeof PROMPTS)[number];
export const TAGS = ['home', 'work', 'people', 'body', 'sleep', 'alone', 'hope', 'hard'] as const;
export type TagId = (typeof TAGS)[number];

export interface JournalEntry {
  id: string;
  date: LocalDate;
  body: string;
  promptId: PromptId | null;
  mood: Mood | null;
  tags: TagId[];
}

interface Row {
  id: string;
  local_date: string;
  body: string;
  prompt_id: string | null;
  mood: number | null;
  tags: string;
}

const toEntry = (row: Row): JournalEntry => ({
  id: row.id,
  date: row.local_date,
  body: row.body,
  promptId: PROMPTS.find((id) => id === row.prompt_id) ?? null,
  mood: row.mood !== null && isMood(row.mood) ? row.mood : null,
  tags: parseList(row.tags).filter((tag): tag is TagId => (TAGS as readonly string[]).includes(tag)),
});

export const PAGE_SIZE = 20;

/** Newest first. Asks for one more than needed so the screen knows whether there are older ones. */
export async function listEntries(db: Db, count: number): Promise<{ entries: JournalEntry[]; hasMore: boolean }> {
  const rows = await db.getAllAsync<Row>(
    'SELECT id, local_date, body, prompt_id, mood, tags FROM journal_entries WHERE deleted_at IS NULL ORDER BY local_date DESC, created_at DESC LIMIT ?',
    [count + 1],
  );
  return { entries: rows.slice(0, count).map(toEntry), hasMore: rows.length > count };
}

export async function getEntry(db: Db, id: string): Promise<JournalEntry | null> {
  const row = await db.getFirstAsync<Row>('SELECT id, local_date, body, prompt_id, mood, tags FROM journal_entries WHERE deleted_at IS NULL AND id = ?', [id]);
  return row ? toEntry(row) : null;
}

export async function saveEntry(db: Db, id: string | null, input: Omit<JournalEntry, 'id'>): Promise<string> {
  const now = nowIso();
  const values = [input.body.trim(), input.promptId, input.mood, JSON.stringify(input.tags), now];
  if (id) {
    await db.runAsync('UPDATE journal_entries SET body = ?, prompt_id = ?, mood = ?, tags = ?, updated_at = ? WHERE id = ?', [...values, id]);
    return id;
  }
  const created = newId();
  await db.runAsync('INSERT INTO journal_entries (body, prompt_id, mood, tags, updated_at, id, created_at, local_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    ...values,
    created,
    now,
    input.date,
  ]);
  return created;
}

/** The words are removed, not only hidden. An empty marker stays so other phones remove them too. */
export async function deleteEntry(db: Db, id: string): Promise<void> {
  const now = nowIso();
  await db.runAsync("UPDATE journal_entries SET body = '', tags = '[]', mood = NULL, deleted_at = ?, updated_at = ? WHERE id = ?", [now, now, id]);
}
