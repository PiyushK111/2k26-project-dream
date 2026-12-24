import { nowIso, type Db } from '@/db/types';
import { firstOfMonth, yearOf, type LocalDate } from '@/lib/dates';
import { newId } from '@/lib/id';

export const PERIODS = ['day', 'month', 'year'] as const;
export type Period = (typeof PERIODS)[number];

export interface Review {
  period: Period;
  start: LocalDate;
  worked: string;
  hard: string;
  change: string;
}

export function periodStart(period: Period, date: LocalDate): LocalDate {
  return period === 'day' ? date : period === 'month' ? firstOfMonth(date) : `${yearOf(date)}-01-01`;
}

interface Row {
  period_type: Period;
  period_start: string;
  worked: string | null;
  hard: string | null;
  change: string | null;
}

const toReview = (row: Row): Review => ({ period: row.period_type, start: row.period_start, worked: row.worked ?? '', hard: row.hard ?? '', change: row.change ?? '' });

export async function getReview(db: Db, period: Period, start: LocalDate): Promise<Review | null> {
  const row = await db.getFirstAsync<Row>(
    'SELECT period_type, period_start, worked, hard, change FROM reviews WHERE deleted_at IS NULL AND period_type = ? AND period_start = ? ORDER BY updated_at DESC LIMIT 1',
    [period, start],
  );
  return row ? toReview(row) : null;
}

export async function listReviews(db: Db, period: Period, before: LocalDate): Promise<Review[]> {
  const rows = await db.getAllAsync<Row>(
    'SELECT period_type, period_start, worked, hard, change FROM reviews WHERE deleted_at IS NULL AND period_type = ? AND period_start < ? ORDER BY period_start DESC LIMIT 6',
    [period, before],
  );
  return rows.map(toReview);
}

/** One review per day, month or year; saving again changes it. */
export async function saveReview(db: Db, review: Review): Promise<void> {
  const now = nowIso();
  const values = [review.worked.trim() || null, review.hard.trim() || null, review.change.trim() || null, now];
  const existing = await db.getFirstAsync<{ id: string }>('SELECT id FROM reviews WHERE period_type = ? AND period_start = ? LIMIT 1', [review.period, review.start]);
  if (existing) {
    await db.runAsync('UPDATE reviews SET worked = ?, hard = ?, change = ?, updated_at = ?, deleted_at = NULL WHERE id = ?', [...values, existing.id]);
    return;
  }
  await db.runAsync('INSERT INTO reviews (worked, hard, change, updated_at, id, created_at, period_type, period_start) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    ...values,
    newId(),
    now,
    review.period,
    review.start,
  ]);
}
